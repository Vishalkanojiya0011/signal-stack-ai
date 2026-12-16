import * as cheerio from "cheerio";
import { XMLParser } from "fast-xml-parser";
import { canonicalizeUrl, crawlUrl } from "./fetcher";
import { getCrawlerUserAgent } from "./robots";

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
  source: "duckduckgo" | "google_news_rss" | "reddit_rss" | "hn_algolia";
  publishedAt?: string;
}

export async function searchDuckDuckGoHtml(query: string, limit = 8): Promise<WebSearchHit[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, {
      headers: {
        "User-Agent": getCrawlerUserAgent(),
        Accept: "text/html",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const html = await res.text();
    const $ = cheerio.load(html);
    const hits: WebSearchHit[] = [];

    $(".result").each((_, el) => {
      if (hits.length >= limit) return;
      const anchor = $(el).find("a.result__a").first();
      const title = anchor.text().trim();
      let href = anchor.attr("href") || "";
      if (href.includes("uddg=")) {
        try {
          const parsed = new URL(href, "https://html.duckduckgo.com");
          href = parsed.searchParams.get("uddg") || href;
        } catch {
          // keep href
        }
      }
      const snippet = $(el).find(".result__snippet").text().trim();
      if (title && href.startsWith("http")) {
        hits.push({
          title,
          url: canonicalizeUrl(href),
          snippet,
          source: "duckduckgo",
        });
      }
    });

    return hits;
  } catch {
    return [];
  }
}

export async function searchGoogleNewsRss(query: string, limit = 8): Promise<WebSearchHit[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, {
      headers: { "User-Agent": getCrawlerUserAgent() },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const xml = await res.text();
    const parser = new XMLParser({ ignoreAttributes: false });
    const parsed = parser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item;
    const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    return items.slice(0, limit).map((item: Record<string, unknown>) => ({
      title: String(item.title || ""),
      url: canonicalizeUrl(String(item.link || "")),
      snippet: String(item.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 350),
      source: "google_news_rss" as const,
      publishedAt: String(item.pubDate || ""),
    }));
  } catch {
    return [];
  }
}

export async function searchHackerNews(query: string, limit = 5): Promise<WebSearchHit[]> {
  try {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&hitsPerPage=${limit}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as { hits?: Array<Record<string, unknown>> };
    return (data.hits || [])
      .filter((h) => Boolean(h.url || h.objectID))
      .map((h) => ({
        title: String(h.title || h.story_title || "HN Discussion"),
        url: canonicalizeUrl(String(h.url || `https://news.ycombinator.com/item?id=${h.objectID}`)),
        snippet: String(h.story_text || h.comment_text || `Points: ${h.points ?? 0}, Comments: ${h.num_comments ?? 0}`).slice(0, 300),
        source: "hn_algolia" as const,
        publishedAt: String(h.created_at || ""),
      }));
  } catch {
    return [];
  }
}

export async function gatherCompanyPublicContext(companyName: string, websiteUrl: string) {
  const homepage = await crawlUrl(websiteUrl, { allowPlaywrightFallback: true });

  // Pick up to 4 informative internal pages (about, pricing, features, blog/news, courses, solutions)
  const interestingKeywords = /(about|pricing|product|service|feature|solution|blog|news|university|course|career|contact|faq)/i;
  const candidateLinks = homepage.internalLinks
    .filter((l) => interestingKeywords.test(l.url) || interestingKeywords.test(l.label))
    .slice(0, 4);

  const subpages = await Promise.all(
    candidateLinks.map((link) => crawlUrl(link.url, { allowPlaywrightFallback: false }))
  );

  const domain = (() => {
    try {
      return new URL(websiteUrl).hostname.replace(/^www\./, "");
    } catch {
      return companyName;
    }
  })();

  const [ddgCompany, ddgReviews, newsHits] = await Promise.all([
    searchDuckDuckGoHtml(`"${companyName}" OR site:${domain}`, 6),
    searchDuckDuckGoHtml(`"${companyName}" reviews OR complaints OR alternatives`, 5),
    searchGoogleNewsRss(`"${companyName}"`, 5),
  ]);

  return {
    homepage,
    subpages: subpages.filter((s) => !s.error && s.textContent.length > 80),
    webSearchHits: [...ddgCompany, ...ddgReviews, ...newsHits],
  };
}
