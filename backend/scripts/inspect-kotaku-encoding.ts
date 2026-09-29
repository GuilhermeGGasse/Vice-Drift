const url = "https://kotaku.com/gta-6-boss-seems-a-bit-grumpy-and-defensive-while-answering-an-investors-question-about-frequent-delays-2000735650";

const response = await fetch(url, {
  headers: {
    "User-Agent": "Mozilla/5.0",
    "Accept": "text/html,application/xhtml+xml",
  },
});

console.log("status:", response.status);
console.log("content-type:", response.headers.get("content-type"));

const buffer = Buffer.from(await response.arrayBuffer());

console.log("bytes:", buffer.length);

console.log(
  "UTF-8:",
  buffer.toString("utf8").match(/<meta[^>]+charset[^>]*>/i)?.[0]
);

console.log(
  "HTML lang:",
  buffer.toString("utf8").match(/<html[^>]+>/i)?.[0]
);

console.log(
  "sample:",
  buffer.toString("utf8").match(/.{0,80}Doesn.{0,80}/i)?.[0]
);