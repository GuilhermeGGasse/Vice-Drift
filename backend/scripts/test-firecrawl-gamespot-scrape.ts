import {
  scrapeArticleWithFirecrawl,
} from "../services/ingestion/firecrawl.service.js";

import {
  prepareFirecrawlArticle,
} from "../services/ingestion/firecrawl-article.js";

async function main() {
  const url =
    //"https://www.gamespot.com/articles/gta-6-still-on-track-for-november-release/1100-6537831";
    //"https://www.gamespot.com/articles/gta-6-soundtrack-all-confirmed-songs-so-far";
  "https://www.gamespot.com/articles/gta-6-is-taking-over-miami-one-airlifted-letter-at-a-time";

  const scraped =
    await scrapeArticleWithFirecrawl(
      url
    );

  const prepared =
    prepareFirecrawlArticle(
      scraped,
      "gamespot"
    );

  console.log({
    title:
      prepared.title,
    description:
      prepared.description,
    contentLength:
      prepared.content.length,
    content:
      prepared.content,
    url:
      prepared.url,
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});