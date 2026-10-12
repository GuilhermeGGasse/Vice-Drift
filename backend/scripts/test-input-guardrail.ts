
import { validateInput } from "../orchestrate/guardrails/input/input.guardrail.js";

function testValidInput() {
  const result = validateInput({
    userInput: "   What happens if an NPC sees a visible weapon?   ",
  });

  console.log("VALID INPUT:");
  console.log(result);
}

function testInvalidInput() {
  const result = validateInput({
    userInput: "",
  });

  console.log("\nINVALID INPUT:");
  console.log(result);
}

testValidInput();
testInvalidInput();
