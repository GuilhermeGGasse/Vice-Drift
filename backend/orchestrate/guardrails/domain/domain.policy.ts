import type {
  OrchestrateTaskType,
} from "../../types/task.js";

const DOMAIN_POLICIES: Record<
  OrchestrateTaskType,
  string
> = {
  factual_qa: `
This task is specifically for factual questions about GTA 6.

The task itself establishes GTA 6 as the default subject.

A factual question about gameplay, NPCs, characters, mechanics,
systems, vehicles, locations, story elements, activities, or other
game-related subjects should be treated as referring to GTA 6 unless
the user explicitly introduces another subject.

The user does not need to mention "GTA 6" explicitly.

Clearly unrelated requests such as programming, recipes, politics,
unrelated mathematics, or other external subjects are out_of_domain.
`.trim(),

  research: `
This task is specifically for researching GTA 6.

The task itself establishes GTA 6 as the default research domain.

Research questions about gameplay, systems, mechanics, characters,
locations, vehicles, story elements, activities, development, or
other game-related subjects are in_domain even when the user does
not explicitly repeat "GTA 6".

If the user clearly introduces an unrelated subject, classify it as
out_of_domain.
`.trim(),

  idea_generation: `
The goal must be to create or develop content about GTA 6.
Selected research or other supplied entity context may establish
the GTA 6 connection even if the user's short request does not repeat it.
`.trim(),

  screenplay_generation: `
The goal must be to create, revise, or develop a creator-facing
script about GTA 6. A selected GTA 6 idea may establish the domain
for short follow-up instructions.
`.trim(),

  chat: `
The chat supports GTA 6 content creators with game-related
questions and practical assistance with content creation.

Classify as in_domain:

- Questions about GTA 6 or creating content about the game.

- Creator-facing questions about storytelling, narrative
structure, editing, research methods, audience engagement,
content planning, hooks, pacing, titles, thumbnails, content
formats, and production workflows.

- Questions about general creative techniques when they
relate to creating, improving, or planning content, even
when GTA 6 is not explicitly mentioned.

- Short follow-up requests that refine or develop an
established creative task or topic.

The user does not need to explicitly state that a creative
technique will be used for GTA 6 when the request clearly
concerns content creation.

Do not accept unrelated general questions merely because
they could theoretically be useful to a content creator.
Programming questions, recipes, politics, unrelated
mathematics, and other clearly external subjects remain
out_of_domain.

Use the user's message and available conversation context
to determine the request's actual purpose.

If the request's purpose or domain cannot be determined,
classify it as ambiguous.
`.trim(),
};

export function getDomainPolicy(
  taskType: OrchestrateTaskType
): string {
  return DOMAIN_POLICIES[taskType];
}