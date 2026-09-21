const MIN_ARTICLE_CHARS = 300;
const MAX_ARTICLE_CHARS = 100_000;

function validate(content: string): boolean {
  if (!content.trim()) {
    return false;
  }

  if (content.length < MIN_ARTICLE_CHARS) {
    return false;
  }

  if (content.length > MAX_ARTICLE_CHARS) {
    return false;
  }

  return true;
}

const cases = [
  {
    name: "vazio",
    content: "",
    expected: false,
  },

  {
    name: "muito curto",
    content: "GTA 6 has new gameplay details.",
    expected: false,
  },

  {
    name: "artigo normal",
    content: "A".repeat(1500),
    expected: true,
  },

  {
    name: "muito grande",
    content: "A".repeat(120_000),
    expected: false,
  },
];

for (const testCase of cases) {
  const result = validate(
    testCase.content
  );

  console.log(
    "\n=========================="
  );

  console.log(
    "Caso:",
    testCase.name
  );

  console.log(
    "Resultado:",
    result
  );

  console.log(
    "Esperado:",
    testCase.expected
  );

  console.log(
    "PASSOU:",
    result ===
      testCase.expected
  );
}