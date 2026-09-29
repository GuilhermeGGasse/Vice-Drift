const url =
  "https://kotaku.com/gta-6-boss-seems-a-bit-grumpy-and-defensive-while-answering-an-investors-question-about-frequent-delays-2000735650";

const response = await fetch(url, {
  headers: {
    "User-Agent": "Mozilla/5.0",
    Accept: "text/html,application/xhtml+xml",
  },
});

const buffer = Buffer.from(await response.arrayBuffer());
const html = buffer.toString("utf8");

for (const needle of [
  "Collector",
  "collector",
  "Doesn",
  "doesn",
  "Ô",
  "â€",
  "©",
  "—",
  "’",
]) {
  const index = html.indexOf(needle);

  console.log(
    JSON.stringify(needle),
    index,
    index >= 0
      ? JSON.stringify(
          html.slice(
            Math.max(0, index - 100),
            index + 220
          )
        )
      : "not found"
  );
}