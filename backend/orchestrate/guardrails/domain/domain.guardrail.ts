
import OpenAI from "openai";

import { env } from "../../../src/config/env.js";

import type {
  DomainGuardrailRequest,
  DomainGuardrailResult,
  DomainDecision,
} from "./domain.types.js";

import { getDomainPolicy } from "./domain.policy.js";

import {
  reserveOpenAiUsage,
  settleOpenAiUsage,
  releaseOpenAiUsage,
} from "../../../services/plans/usage.runtime.js";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

const MODEL = "gpt-4.1-mini";
const MAX_OUTPUT_TOKENS = 100;

const ALLOWED_DECISIONS: DomainDecision[] = [
  "in_domain",
  "out_of_domain",
  "ambiguous",
];

export async function validateDomain(
  input: DomainGuardrailRequest
): Promise<DomainGuardrailResult> {
  const taskPolicy = getDomainPolicy(input.taskType);

  const contextualInput =
    input.contextualInput?.trim() ||
    "NO ADDITIONAL CONTEXT.";

  const instructions = `
You classify whether a user request belongs to the ViceDrift product domain.

ViceDrift is specialized in GTA 6 and GTA 6 content creation.

Return one decision:
- in_domain
- out_of_domain
- ambiguous

GLOBAL RULES:

- Accept when the user's ultimate goal is related to GTA 6 or GTA 6 content creation.
- The request does not need to explicitly mention GTA 6 when supplied context clearly establishes that connection.
- General knowledge is allowed when it is being applied to a GTA 6 content-creation goal.
- Reject requests whose goal is clearly unrelated to GTA 6 or GTA 6 content creation.
- Do not reject merely because the request is short.
- If neither the user input nor the supplied context is sufficient to determine the domain, return ambiguous.

- When contextual input explicitly establishes a GTA 6 or GTA 6 content-creation subject, short follow-up requests that modify, refine, reframe, shorten, expand, or otherwise operate on that subject are in_domain.
- For idea_generation and screenplay_generation, selected research or selected idea context is sufficient to establish the GTA 6 domain. The user's follow-up does not need to restate GTA 6.
- Do not classify a request as ambiguous merely because the user input is short or refers implicitly to supplied context.
- If supplied context establishes the domain and the user's request does not introduce a clearly unrelated new subject, classify it as in_domain.

- The task type itself may establish GTA 6 domain context.
- For factual_qa and research, interpret factual or research requests
  about gameplay, characters, systems, mechanics, world features,
  story elements, or similar game subjects as referring to GTA 6
  unless the user explicitly introduces a different subject.
- The user does not need to repeat "GTA 6" in every request when the
  selected task already establishes the GTA 6 domain.
- Do not use the task type to accept a clearly unrelated request.
  A request about programming, recipes, politics, unrelated mathematics,
  or another clearly external subject remains out_of_domain.

Do not answer the user's request.
Only classify it.
`.trim();

  const requestInput = `
TASK POLICY:
${taskPolicy}

CONTEXT:
${contextualInput}

USER INPUT:
${input.userInput}

Return exactly:

DECISION:
<in_domain | out_of_domain | ambiguous>

REASON:
<short explanation>
`.trim();

  const reservation = await reserveOpenAiUsage({
    userId: input.userId,
    inputText: `${instructions}\n${requestInput}`,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    operationType: "domain_validation",
    metadata: {
      taskType: input.taskType,
    },
    model: MODEL
  });

  let response: Awaited<
    ReturnType<typeof openai.responses.create>
  >;

  try {
    response = await openai.responses.create({
      model: MODEL,
      instructions,
      input: requestInput,
      max_output_tokens: MAX_OUTPUT_TOKENS,
    });
  } catch (error) {
    try {
      await releaseOpenAiUsage(reservation);
    } catch (releaseError) {
      console.error(
        "Failed to release domain validation usage reservation:",
        releaseError
      );
    }

    throw error;
  }

    if (!response.usage) {
    console.error(
      "OpenAI response did not include usage data for domain validation; reservation left pending for the reaper.",
      { reservationId: reservation?.reservationId },
    );
  } else {
    try {
      await settleOpenAiUsage(
        reservation,
        {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          cachedInputTokens:
            response.usage.input_tokens_details?.cached_tokens ?? 0,
        },
        {
          modelName: response.model,
          countAsUserRequest: input.countAsUserRequest ?? true,
          metadata: {
            taskType: input.taskType,
          },
        },
      );
    } catch (settleError) {
      console.error(
        "Failed to settle domain validation usage; reservation left pending for the reaper:",
        { reservationId: reservation?.reservationId, settleError },
      );
    }
  }

  const output = response.output_text.trim();

  const decisionMatch = output.match(
    /DECISION:\s*(in_domain|out_of_domain|ambiguous)/i
  );

  const reasonMatch = output.match(
    /REASON:\s*([\s\S]+)/i
  );

  const decision =
    decisionMatch?.[1]?.toLowerCase() as
      | DomainDecision
      | undefined;

  if (
    !decision ||
    !ALLOWED_DECISIONS.includes(decision)
  ) {
    throw new Error(
      "Domain classifier returned an invalid decision."
    );
  }

  const reason =
    reasonMatch?.[1]?.trim() ||
    "No reason provided.";

  return {
    decision,
    reason,
  };
}
