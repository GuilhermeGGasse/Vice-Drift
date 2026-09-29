import * as cheerio from "cheerio";

import { normalizeText } from "../services/ingestion/normalize-text.js";

const url =
  "https://kotaku.com/gta-6-boss-seems-a-bit-grumpy-and-defensive-while-answering-an-investors-question-about-frequent-delays-2000735650";

const response = await fetch(url, {
  headers: {
    "User-Agent": "Mozilla/5.0",
    Accept: "text/html,application/xhtml+xml",
  },
});

const html = Buffer.from(
  await response.arrayBuffer()
).toString("utf8");

const $ = cheerio.load(html);

$("script, style, nav, footer, header, aside").remove();

const title = $("h1.entry-title")
  .first()
  .text();

const content = $("div.entry-content")
  .first()
  .text()
  .trim();

const normalizedTitle = normalizeText(title);

console.log("TITLE:", JSON.stringify(title));

console.log(
  "NORMALIZED TITLE:",
  JSON.stringify(normalizedTitle)
);

console.log(
  "TITLE HAS MOJIBAKE:",
  /ÔÇ|â€|├®|┬/.test(title)
);

console.log(
  "NORMALIZED TITLE HAS MOJIBAKE:",
  /ÔÇ|â€|├®|┬/.test(normalizedTitle)
);

console.log("CONTENT LENGTH:", content.length);

console.log(
  "CONTENT START:",
  JSON.stringify(content.slice(0, 1500))
);

console.log(
  "CONTENT HAS MOJIBAKE:",
  /ÔÇ|â€|├®|┬/.test(content)
);

console.log(
  "CONTENT HAS NORMAL APOSTROPHE:",
  /[’‘]/.test(content)
);

console.log(
  "CONTENT HAS NORMAL DASH:",
  /[—–]/.test(content)
);

