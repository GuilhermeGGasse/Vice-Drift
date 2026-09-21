import { validateOutput } from "../orchestrate/guardrails/output/output.guardrail.js";

function testValidOutput() {
  const result = validateOutput({
    text: "   This is a valid generated response.   ",
  });

  console.log("VALID OUTPUT:");
  console.log(result);
}

function testInvalidOutput() {
  const result = validateOutput({
    text: "   ",
  });

  console.log("\nINVALID OUTPUT:");
  console.log(result);
}

testValidOutput();
testInvalidOutput();