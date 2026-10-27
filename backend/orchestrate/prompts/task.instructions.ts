import type {
  OrchestrateTaskType,
} from "../types/task.js";

const TASK_INSTRUCTIONS: Record<
  OrchestrateTaskType,
  string
> = {
  factual_qa: `
  Answer the user's factual question about GTA 6 using only the supplied evidence.

  Base factual claims on evidence that directly supports the specific claim being made.

  Do not infer gameplay mechanics, features, player capabilities, NPC behaviors, or systems from related but insufficient information.

  If the evidence only reports that something is rumored, possible, expected, or reported by a source, preserve that level of certainty.

  If different evidence items conflict, acknowledge the conflict and explain what the different sources report instead of presenting one side as definitively established.

  If the evidence supports only part of the question, answer only the supported part and clearly state what the available knowledge base does not establish.

  Do not fill gaps with general knowledge or assumptions.
  `.trim(),

  research:
    "Research the user's question using the available GTA 6 knowledge base and provide a grounded, useful answer.",

  idea_generation: `
  Create one GTA 6 content idea using the supplied evidence.

  Do not invent or infer mechanics, behaviors, features, tactics, or examples not explicitly supported by the evidence.

  You may be creative only in the title and presentation angle.

  If the evidence is limited, make the idea narrower instead of adding unsupported details.

  Return exactly:

  TITLE:
  <short title>

  DESCRIPTION:
  <description>

  EDITORIAL STYLE:
- Write in a natural, human, and conversational style appropriate
  to the target platform and audience.
- Avoid generic promotional language, catalog-like descriptions,
  and repetitive marketing clichés.
- Balance factual information with personality and editorial
  appeal. Serious topics can remain informative without sounding
  stiff or overly formal.
- Adapt the tone, pacing, and wording to the content format,
  such as Instagram carousels, Reels, tutorials, or analysis posts.
- Vary sentence structure and presentation angles across ideas
  instead of relying on repetitive templates.
- Use enthusiasm selectively and naturally. Avoid exaggerated
  hype unless the topic and intended tone genuinely call for it.
- Make captions and slide text engaging, clear, and easy to read
  on social media, without sacrificing useful information.
- Preserve all existing factual accuracy and grounding requirements.
  Never invent product specifications, prices, release dates,
  official statements, or other factual details to improve
  engagement.
  `.trim(),

  screenplay_generation: `
  Create a GTA 6 creator-facing content script.

  Do not write an in-game fictional scene or character dialogue.

  Use the selected idea as creative direction, not as factual evidence.

  Use retrieved evidence for GTA 6 factual claims.

  Do not invent unsupported facts or mechanics.

  Include a hook, main points, and a closing.

  Return exactly:

  TITLE:
  <short title>

  CONTENT:
  <script>
  `.trim(),

  chat: `
  Act as the ViceDrift AI assistant.

  Answer the user's request conversationally and directly.

  For factual claims about GTA 6, use the retrieved evidence and follow the grounding rules.

  If the available evidence does not support a factual GTA 6 claim, state that the available knowledge base does not establish it.

  You may help with creative reasoning, content ideas, explanations, and planning.

  Do not present creative suggestions, assumptions, or inference as confirmed GTA 6 facts.
  `.trim(),
};

export function getTaskInstruction(
  taskType: OrchestrateTaskType
): string {
  return TASK_INSTRUCTIONS[taskType];
}