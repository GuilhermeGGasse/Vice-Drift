import { checkGta6Relevance } from "./relevance.js";
import { checkEditorialValue } from "./editorial-value.js";

/** Preserve the exact RSS policy. Callers must not substitute full HTML/body for its summary. */
export function evaluateArticle(title: string, summary: string) {
  const relevance = checkGta6Relevance(title, summary);
  const editorial = relevance.relevant ? checkEditorialValue(title, summary) : null;
  const accepted = relevance.relevant && editorial?.valuable === true;
  const reason = !relevance.relevant
    ? `relevance:${relevance.reason}`
    : !editorial?.valuable ? `editorial:${editorial?.reason}`
    : `relevance:${relevance.reason};editorial:${editorial.reason}`;
  return { relevance, editorial, accepted, reason };
}
