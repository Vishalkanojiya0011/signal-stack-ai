import robotsParser from "robots-parser";

const USER_AGENT =
  process.env.CRAWLER_USER_AGENT ||
  "SignalStackAI-ResearchBot/1.0 (+https://github.com/Vishalkanojiya0011/signal-stack-ai)";

const MIN_DELAY_MS = Number(process.env.CRAWLER_MIN_DELAY_MS || 1200);
const TIMEOUT_MS = Number(process.env.CRAWLER_TIMEOUT_MS || 15000);

type RobotsInstance = ReturnType<typeof robotsParser>;

const robotsCache = new Map<string, { parser: RobotsInstance | null; fetchedAt: number }>();
const domainLastRequest = new Map<string, number>();

export function getCrawlerUserAgent(): string {
  return USER_AGENT;
}

export function getCrawlerTimeoutMs(): number {
  return TIMEOUT_MS;
}

export async function waitForDomainRateLimit(urlStr: string): Promise<void> {
  try {
    const { hostname } = new URL(urlStr);
    const now = Date.now();
    const last = domainLastRequest.get(hostname) || 0;
    const elapsed = now - last;
    if (elapsed < MIN_DELAY_MS) {
      await new Promise((r) => setTimeout(r, MIN_DELAY_MS - elapsed));
    }
    domainLastRequest.set(hostname, Date.now());
  } catch {
    // Ignore malformed URLs here; caller will validate
  }
}

export async function checkRobotsAllowed(urlStr: string): Promise<{
  allowed: boolean;
  crawlDelayMs: number;
  reason?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { allowed: false, crawlDelayMs: 0, reason: "Invalid URL format" };
  }

  const origin = parsed.origin;
  const cached = robotsCache.get(origin);
  const now = Date.now();

  let parser: RobotsInstance | null = cached?.parser ?? null;

  if (!cached || now - cached.fetchedAt > 30 * 60 * 1000) {
    const robotsUrl = `${origin}/robots.txt`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(robotsUrl, {
        headers: { "User-Agent": USER_AGENT },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const txt = await res.text();
        parser = robotsParser(robotsUrl, txt);
      } else {
        parser = null;
      }
    } catch {
      parser = null;
    }
    robotsCache.set(origin, { parser, fetchedAt: now });
  }

  if (!parser) {
    return { allowed: true, crawlDelayMs: MIN_DELAY_MS };
  }

  const allowed = parser.isAllowed(urlStr, USER_AGENT) ?? true;
  const crawlDelaySec = parser.getCrawlDelay(USER_AGENT) ?? 0;
  const crawlDelayMs = Math.max(MIN_DELAY_MS, crawlDelaySec * 1000);

  return {
    allowed,
    crawlDelayMs,
    reason: allowed ? undefined : `Blocked by ${origin}/robots.txt for ${USER_AGENT}`,
  };
}
