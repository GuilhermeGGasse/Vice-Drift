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

 /* research: `
This task is specifically for researching GTA 6.

The task itself establishes GTA 6 as the default research domain.

Research questions about gameplay, systems, mechanics, characters,
locations, vehicles, story elements, activities, development, or
other game-related subjects are in_domain even when the user does
not explicitly repeat "GTA 6".

If the user clearly introduces an unrelated subject, classify it as
out_of_domain.
`.trim(), */

  research: `
This task is specifically for researching GTA 6.

The task itself establishes GTA 6 as the default research domain,
even when the user does not explicitly mention "GTA 6".

Default GTA 6 context:

- Treat GTA 6 as the default subject when the user asks about
  game news, updates, recent developments, gameplay, mechanics,
  characters, locations, vehicles, story elements, activities,
  or other game-related topics.

- Apply this rule to natural requests in any language,
  including Portuguese and English.

- Examples of requests that should be classified as in_domain:
  "novidades do jogo"
  "novidades do game"
  "o que há de novo no jogo?"
  "atualizações do jogo"
  "game updates"
  "gameplay updates"
  "gameplay mechanics"

- The user does not need to explicitly mention "GTA 6".
  Words and expressions such as "jogo", "game", "gameplay",
  "novidades", and "updates" may refer to GTA 6 when
  interpreted in the context of this research task.

Explicitly different domains:

- If the user explicitly requests research about another game,
  such as Dark Souls, Minecraft, or Terraria, classify it
  as out_of_domain.

- Clearly unrelated requests, such as recipes, politics,
  unrelated academic assignments, or programming tasks,
  remain out_of_domain.

- Do not accept unrelated requests merely because the
  information could theoretically be useful to a content creator.

Use the user's actual request and available conversation context
to distinguish an implicit GTA 6 request from an explicitly
unrelated subject.

If the request is too vague to determine whether it concerns
game-related research, and the available context does not
clarify its purpose, classify it as ambiguous.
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

  /*
  chat: `
The chat supports GTA 6 players and content creators with
game-related questions and practical assistance with content creation.

Default GTA 6 context:

- Treat GTA 6 as the default game when the user asks about
  gameplay ideas, gameplay videos, Shorts, or other game-related
  content without explicitly naming a different game.

- The user does not need to mention GTA 6 in the first message
  of a new conversation when the request clearly concerns
  gameplay or game-related content creation.

- For general creator-facing questions about storytelling,
  narrative structure, editing, research methods, audience
  engagement, content planning, hooks, pacing, titles,
  thumbnails, formats, and production workflows, classify
  as in_domain when the request concerns creating or improving
  content.

- General creative techniques may be discussed even when the
  user does not explicitly mention GTA 6, provided the request
  clearly concerns content creation.

Explicitly different domains:

- If the user explicitly requests content about another game,
  such as Minecraft or Terraria, classify as out_of_domain.

- Do not silently replace an explicitly named game with GTA 6.

- Clearly unrelated requests, including recipes, unrelated
  academic assignments, programming questions, politics, and
  unrelated mathematics, remain out_of_domain.

- Do not accept an unrelated request merely because the answer
  could theoretically help a content creator.

Use the user's message and available conversation context
to determine the request's actual purpose.

Short follow-up requests that refine an established creative
task are in_domain when the conversation context supports it.

If the request is too vague to determine whether it concerns
gameplay or content creation, and the available context does
not clarify its purpose, classify it as ambiguous.
`.trim(),*/
  chat: `
The chat supports GTA 6 players and content creators with
game-related questions and practical assistance with content creation.

Default GTA 6 context:

- Treat GTA 6 as the default game when the user asks about
  gameplay, game ideas, gameplay videos, Shorts, or other
  game-related content without explicitly naming a different game.

- The user does not need to mention "GTA 6" explicitly.
  Natural requests in Portuguese, English, or other languages
  should be interpreted in the context of GTA 6 when appropriate.

- Accept practical content-creation requests even when the
  user does not explicitly mention GTA 6 or gaming in the
  current message, provided the request concerns a creator's
  workflow or production needs.

- This includes recommendations and assistance involving
  video-editing applications, recording tools, audio tools,
  editing techniques, montage, storytelling, narrative structure,
  scripts, research methods, audience engagement, content planning,
  hooks, pacing, titles, thumbnails, Shorts, and production workflows.

- Requests such as "Recommend video-editing applications",
  "How can I improve my Shorts?", and "Suggest a narrative
  structure" should be classified as in_domain when they fit
  the content-creation purpose of this chat.

- General knowledge may be used to help with these creative
  and production tasks, even when the request does not explicitly
  mention GTA 6 and the retrieved evidence does not cover the topic.

Explicitly different domains:

- If the user explicitly requests content about another game,
  such as Dark Souls, Minecraft, or Terraria, classify it
  as out_of_domain.

- Do not silently replace an explicitly named game with GTA 6.

- Clearly unrelated requests, including recipes, unrelated
  academic assignments, programming questions, politics, and
  unrelated mathematics, remain out_of_domain.

- Do not accept an unrelated request merely because its answer
  could theoretically help a content creator.

Use the user's message and available conversation context
to determine the request's actual purpose.

Short follow-up requests that refine an established creative
task are in_domain when the conversation context supports it.

If the request is too vague to determine whether it concerns
gameplay, content creation, or a relevant production workflow,
and the available context does not clarify its purpose,
classify it as ambiguous.
`.trim(),

};

export function getDomainPolicy(
  taskType: OrchestrateTaskType
): string {
  return DOMAIN_POLICIES[taskType];
}