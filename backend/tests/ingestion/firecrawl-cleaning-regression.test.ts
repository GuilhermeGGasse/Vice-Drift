import { expect, it } from "vitest";
import { prepareFirecrawlArticle, InsufficientArticleContentError } from "../../services/ingestion/firecrawl-article.js";

const cases = {
  mixed: `Skip the Menu
![Leonida skyline](https://example.test/image.jpg)
GTA 6 factual paragraph about the trailer.
Twitter Embed
[Visit this post on X](https://x.com/a)
[Rockstar Games](https://x.com/rockstar)
The trailer shows two protagonists. [Show more](https://x.com/post)
[1:10 PM · Sep 22, 2026](https://x.com/post) from [Miami, FL](https://x.com/place)
[159](https://x.com/likes) [Reply](https://x.com/reply)
[Watch on](https://youtube.com/a)
Channel 12K subscribers
Tap to unmute
[Skip to content](https://example.test/main)
Advertisement
Useful ending.
## About the Authors
Author biography.
## Related Stories
Unrelated story.`,
  factual: `The advertisement depicts Vice City.\nA developer discussed Related Stories in an interview.\nAbout the Authors is mentioned in this sentence.\n![A vehicle shown in the trailer](https://example.test/car)\n[Watch the trailer](https://youtube.com/watch?v=1)`,
  headings: `Opening facts.\n## Related Stories\nRelated text.\n## About the Authors\nAuthor.`,
  social: `[Follow](https://x.com/a)\nActual post text.\n[View on X](https://x.com/a)\n[Read 2 replies](https://x.com/a)\nCopy link\n·\n[Image](https://x.com/a)`,
};
it.each(["gamespot", "rockstar", "new-source"])("freezes existing preparation for %s", (id) => {
  const results = Object.fromEntries(Object.entries(cases).map(([name, content]) => [name,
    prepareFirecrawlArticle({ url: "https://example.test/article", title: " GTA 6 trailer ", description: " Details ", content }, id)]));
  expect(results).toMatchSnapshot();
});
it("retains the distinction between missing title and empty cleaned content", () => {
  const article = { url: "https://example.test/a", title: "GTA 6", description: "", content: "Skip the Menu" };
  expect(() => prepareFirecrawlArticle(article)).toThrow(InsufficientArticleContentError);
  expect(() => prepareFirecrawlArticle({ ...article, title: " " })).toThrow("missing title");
});
