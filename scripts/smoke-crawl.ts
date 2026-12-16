import "dotenv/config";
import { crawlUrl } from "../src/lib/crawler/fetcher";
import { checkRobotsAllowed } from "../src/lib/crawler/robots";
import { searchGoogleNewsRss } from "../src/lib/crawler/search";

async function main() {
  const targets = [
    "https://www.meetuniversity.com",
    "https://linear.app",
    "https://stripe.com",
  ];

  for (const url of targets) {
    const robots = await checkRobotsAllowed(url);
    const crawl = await crawlUrl(url, { allowPlaywrightFallback: false });
    console.log(
      JSON.stringify({
        url,
        robotsAllowed: robots.allowed,
        httpStatus: crawl.httpStatus,
        title: crawl.title,
        textLength: crawl.textContent.length,
        internalLinksCount: crawl.internalLinks.length,
        discoveredFeeds: crawl.discoveredFeedUrls,
        error: crawl.error || null,
      })
    );
  }

  const news = await searchGoogleNewsRss("MeetUniversity OR study abroad India visa", 3);
  console.log("Google News RSS hits:", news.length, news.map((n) => n.title));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
