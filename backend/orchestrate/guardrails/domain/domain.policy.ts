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
The chat is flexible, but it does not automatically establish
a GTA 6 subject.

Use the user's message and available conversation context to determine
whether the goal relates to GTA 6 or GTA 6 content creation.

Do not assume that an ambiguous request is about GTA 6 merely because
it was sent to ViceDrift.
`.trim(),
};

export function getDomainPolicy(
  taskType: OrchestrateTaskType
): string {
  return DOMAIN_POLICIES[taskType];
}