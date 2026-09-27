import * as cheerio from "cheerio";

const url =
  "https://www.pcgamer.com/games/grand-theft-auto/gta-6-gameplay-reveal-details-breakdown/";

const targets = [
  "Latest Videos From PC Gamer",
  "Watch full video here:",
  "Need to know",
  "GTA 6 guide: Everything we know",
  "GTA 6 cars: The garage lineup",
];

function normalize(
  value: string
): string {
  return value
    .replace(/\s+/g, " ")
    .trim();
}

function describe(
  $: cheerio.CheerioAPI,
  element: any
): string {
  const node =
    $(element);

  const tag =
    element.tagName ??
    element.name ??
    "?";

  const id =
    node.attr("id");

  const className =
    node.attr("class");

  return [
    tag,
    id
      ? `#${id}`
      : "",
    className
      ? `.${className
          .trim()
          .split(/\s+/)
          .join(".")}`
      : "",
  ].join("");
}

const response =
  await fetch(
    url,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0 Safari/537.36",

        Accept:
          "text/html,application/xhtml+xml",

        "Accept-Language":
          "en-US,en;q=0.9",
      },
    }
  );

if (!response.ok) {
  throw new Error(
    `HTTP ${response.status}`
  );
}

const html =
  await response.text();

console.log(
  `HTML: ${html.length} caracteres`
);

const $ =
  cheerio.load(html);

const articleBody =
  $("#article-body");

if (articleBody.length === 0) {
  throw new Error(
    "#article-body não encontrado."
  );
}

for (const target of targets) {
  const normalizedTarget =
    normalize(target);

  const matches =
    articleBody
      .find("*")
      .toArray()
      .map((element) => ({
        element,
        text: normalize(
          $(element).text()
        ),
      }))
      .filter(
        ({ text }) =>
          text ===
            normalizedTarget ||
          text.includes(
            normalizedTarget
          )
      )
      .sort(
        (a, b) =>
          a.text.length -
          b.text.length
      )
      .slice(0, 5);

  console.log(
    "\n================================"
  );

  console.log(
    `TARGET: ${target}`
  );

  if (
    matches.length === 0
  ) {
    console.log(
      "Nenhum match encontrado."
    );

    continue;
  }

  for (
    const {
      element,
      text,
    } of matches
  ) {
    console.log(
      "\nELEMENTO:"
    );

    console.log(
      describe(
        $,
        element
      )
    );

    console.log(
      "TEXTO:"
    );

    console.log(
      text.slice(
        0,
        300
      )
    );

    console.log(
      "ANCESTRAIS:"
    );

    let current =
      $(element).parent();

    for (
      let depth = 0;
      depth < 7 &&
      current.length > 0;
      depth++
    ) {
      const currentElement =
        current.get(0);

      if (!currentElement) {
        break;
      }

      console.log(
        `  ${depth + 1}.`,
        describe(
          $,
          currentElement
        )
      );

      if (
        currentElement ===
        articleBody.get(0)
      ) {
        break;
      }

      current =
        current.parent();
    }
  }
}