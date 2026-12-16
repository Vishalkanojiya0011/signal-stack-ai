import crypto from "node:crypto";
import * as cheerio from "cheerio";
import { XMLParser } from "fast-xml-parser";
import { checkRobotsAllowed, getCrawlerTimeoutMs, getCrawlerUserAgent, waitForDomainRateLimit } from "./robots";

export interface ExtractedFeedItem {
  title: string;
  url: string;
  publishedAt: string;
  snippet: string;
}

export interface CrawlFetchResult {
  url: string;
  canonicalUrl: string;
  httpStatus: number | null;
  robotsAllowed: boolean;
  isFeed: boolean;
  title: string;
  description: string;
  publishedAt: string;
  textContent: string;
  contentHash: string;
  discoveredFeedUrls: string[];
  internalLinks: { label: string; url: string }[];
  feedItems: ExtractedFeedItem[];
  usedPlaywright: boolean;
  error?: string;
}

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = "";
    const trackingParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid", "gclid"];
    for (const p of trackingParams) {
      u.searchParams.delete(p);
    }
    let normalized = u.toString();
    if (normalized.endsWith("/") && u.pathname !== "/") {
      normalized = normalized.slice(0, -1);
    }
    return normalized;
  } catch {
    return rawUrl.trim();
  }
}

export function sha256(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function cleanText(raw: string, maxLength = 12000): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function parseRssOrAtom(xmlText: string, baseUrl: string): {
  feedTitle: string;
  items: ExtractedFeedItem[];
} {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
  });
  const doc = parser.parse(xmlText);

  const items: ExtractedFeedItem[] = [];
  let feedTitle = "";

  // RSS 2.0
  if (doc?.rss?.channel) {
    const ch = doc.rss.channel;
    feedTitle = String(ch.title || "");
    const rawItems = Array.isArray(ch.item) ? ch.item : ch.item ? [ch.item] : [];
    for (const item of rawItems.slice(0, 15)) {
      const link = typeof item.link === "string" ? item.link : item.link?.["#text"] || baseUrl;
      const descRaw = String(item.description || item["content:encoded"] || "");
      const $ = cheerio.load(descRaw);
      items.push({
        title: cleanText(String(item.title || "Untitled item"), 240),
        url: canonicalizeUrl(String(link)),
        publishedAt: String(item.pubDate || item.dcDate || ""),
        snippet: cleanText($.text() || descRaw, 600),
      });
    }
  }

  // Atom
  if (doc?.feed) {
    const feed = doc.feed;
    feedTitle = String(feed.title?.["#text"] || feed.title || "");
    const rawEntries = Array.isArray(feed.entry) ? feed.entry : feed.entry ? [feed.entry] : [];
    for (const entry of rawEntries.slice(0, 15)) {
      let linkHref = baseUrl;
      if (Array.isArray(entry.link)) {
        const alt = entry.link.find((l: Record<string, unknown>) => l["@_rel"] === "alternate") || entry.link[0];
        linkHref = String(alt?.["@_href"] || baseUrl);
      } else if (entry.link?.["@_href"]) {
        linkHref = String(entry.link["@_href"]);
      } else if (typeof entry.link === "string") {
        linkHref = entry.link;
      }
      const summaryRaw = String(entry.summary?.["#text"] || entry.summary || entry.content?.["#text"] || entry.content || "");
      const $ = cheerio.load(summaryRaw);
      items.push({
        title: cleanText(String(entry.title?.["#text"] || entry.title || "Untitled entry"), 240),
        url: canonicalizeUrl(linkHref),
        publishedAt: String(entry.updated || entry.published || ""),
        snippet: cleanText($.text() || summaryRaw, 600),
      });
    }
  }

  return { feedTitle: cleanText(feedTitle, 200), items };
}

async function fetchWithPlaywright(urlStr: string): Promise<{ status: number | null; html: string } | null> {
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({ userAgent: getCrawlerUserAgent() });
      const page = await context.newPage();
      const response = await page.goto(urlStr, {
        waitUntil: "domcontentloaded",
        timeout: getCrawlerTimeoutMs(),
      });
      await page.waitForTimeout(1200);
      const html = await page.content();
      return { status: response?.status() ?? 200, html };
    } finally {
      await browser.close();
    }
  } catch {
    return null;
  }
}

export async function crawlUrl(
  rawUrl: string,
  options: { allowPlaywrightFallback?: boolean } = {}
): Promise<CrawlFetchResult> {
  const canonicalUrl = canonicalizeUrl(rawUrl);
  const robots = await checkRobotsAllowed(canonicalUrl);

  if (!robots.allowed) {
    return {
      url: rawUrl,
      canonicalUrl,
      httpStatus: null,
      robotsAllowed: false,
      isFeed: false,
      title: "",
      description: "",
      publishedAt: "",
      textContent: "",
      contentHash: "",
      discoveredFeedUrls: [],
      internalLinks: [],
      feedItems: [],
      usedPlaywright: false,
      error: robots.reason || "Disallowed by robots.txt",
    };
  }

  await waitForDomainRateLimit(canonicalUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getCrawlerTimeoutMs());

  try {
    const res = await fetch(canonicalUrl, {
      headers: {
        "User-Agent": getCrawlerUserAgent(),
        Accept: "text/html,application/xhtml+xml,application/xml,application/rss+xml,application/atom+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    const rawBody = await res.text();

    if (!res.ok) {
      return {
        url: rawUrl,
        canonicalUrl,
        httpStatus: res.status,
        robotsAllowed: true,
        isFeed: false,
        title: "",
        description: "",
        publishedAt: "",
        textContent: "",
        contentHash: sha256(`${res.status}:${canonicalUrl}`),
        discoveredFeedUrls: [],
        internalLinks: [],
        feedItems: [],
        usedPlaywright: false,
        error: `HTTP ${res.status} ${res.statusText}`,
      };
    }

    const looksLikeXml =
      contentType.includes("xml") ||
      contentType.includes("rss") ||
      contentType.includes("atom") ||
      rawBody.trimStart().startsWith("<?xml") ||
      rawBody.trimStart().startsWith("<rss") ||
      rawBody.trimStart().startsWith("<feed");

    if (looksLikeXml) {
      const { feedTitle, items } = parseRssOrAtom(rawBody, canonicalUrl);
      const summaryText = items.map((i) => `${i.title} (${i.publishedAt}): ${i.snippet}`).join("\n");
      return {
        url: rawUrl,
        canonicalUrl,
        httpStatus: res.status,
        robotsAllowed: true,
        isFeed: true,
        title: feedTitle || canonicalUrl,
        description: `Feed with ${items.length} items`,
        publishedAt: items[0]?.publishedAt || "",
        textContent: cleanText(summaryText),
        contentHash: sha256(summaryText || rawBody.slice(0, 4000)),
        discoveredFeedUrls: [canonicalUrl],
        internalLinks: [],
        feedItems: items,
        usedPlaywright: false,
      };
    }

    let html = rawBody;
    let usedPlaywright = false;
    let status = res.status;
    let $ = cheerio.load(html);
    $("script, style, noscript, svg").remove();
    let bodyText = cleanText($("body").text());

    if (options.allowPlaywrightFallback && bodyText.length < 250) {
      const pw = await fetchWithPlaywright(canonicalUrl);
      if (pw && pw.html.length > html.length) {
        html = pw.html;
        status = pw.status ?? status;
        usedPlaywright = true;
        $ = cheerio.load(html);
        $("script, style, noscript, svg").remove();
        bodyText = cleanText($("body").text());
      }
    }

    const title = cleanText($("title").first().text() || $("h1").first().text(), 220);
    const description = cleanText(
      $('meta[name="description"]').attr("content") ||
        $('meta[property="og:description"]').attr("content") ||
        "",
      500
    );
    const publishedAt =
      $('meta[property="article:published_time"]').attr("content") ||
      $('meta[name="date"]').attr("content") ||
      $("time[datetime]").first().attr("datetime") ||
      "";

    const discoveredFeedUrls: string[] = [];
    $('link[rel="alternate"]').each((_, el) => {
      const type = ($(el).attr("type") || "").toLowerCase();
      const href = $(el).attr("href");
      if (href && (type.includes("rss") || type.includes("atom") || type.includes("xml"))) {
        try {
          discoveredFeedUrls.push(canonicalizeUrl(new URL(href, canonicalUrl).toString()));
        } catch {
          // ignore invalid href
        }
      }
    });

    const internalLinks: { label: string; url: string }[] = [];
    const baseHost = new URL(canonicalUrl).hostname.replace(/^www\./, "");
    const seenLinks = new Set<string>();
    $("a[href]").each((_, el) => {
      if (internalLinks.length >= 40) return;
      const href = $(el).attr("href");
      const label = cleanText($(el).text(), 80);
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      try {
        const resolved = new URL(href, canonicalUrl);
        const linkHost = resolved.hostname.replace(/^www\./, "");
        if (linkHost === baseHost && !seenLinks.has(resolved.toString())) {
          seenLinks.add(resolved.toString());
          internalLinks.push({ label: label || resolved.pathname, url: canonicalizeUrl(resolved.toString()) });
        }
      } catch {
        // ignore
      }
    });

    const structuredExcerpt = [
      title ? `Title: ${title}` : "",
      description ? `Description: ${description}` : "",
      bodyText ? `Content: ${bodyText}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    return {
      url: rawUrl,
      canonicalUrl,
      httpStatus: status,
      robotsAllowed: true,
      isFeed: false,
      title: title || canonicalUrl,
      description,
      publishedAt,
      textContent: cleanText(structuredExcerpt),
      contentHash: sha256(bodyText || title || canonicalUrl),
      discoveredFeedUrls: Array.from(new Set(discoveredFeedUrls)),
      internalLinks,
      feedItems: [],
      usedPlaywright,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      url: rawUrl,
      canonicalUrl,
      httpStatus: null,
      robotsAllowed: true,
      isFeed: false,
      title: "",
      description: "",
      publishedAt: "",
      textContent: "",
      contentHash: "",
      discoveredFeedUrls: [],
      internalLinks: [],
      feedItems: [],
      usedPlaywright: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function checkUrlHeadOrGet(rawUrl: string): Promise<{
  ok: boolean;
  status: number | null;
  error?: string;
}> {
  const canonical = canonicalizeUrl(rawUrl);
  const robots = await checkRobotsAllowed(canonical);
  if (!robots.allowed) {
    return { ok: false, status: null, error: robots.reason };
  }
  await waitForDomainRateLimit(canonical);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    let res = await fetch(canonical, {
      method: "HEAD",
      headers: { "User-Agent": getCrawlerUserAgent() },
      redirect: "follow",
      signal: controller.signal,
    });
    if (res.status === 405 || res.status === 403) {
      res = await fetch(canonical, {
        method: "GET",
        headers: { "User-Agent": getCrawlerUserAgent() },
        redirect: "follow",
        signal: controller.signal,
      });
    }
    clearTimeout(timer);
    return { ok: res.ok, status: res.status, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, status: null, error: err instanceof Error ? err.message : String(err) };
  }
}
