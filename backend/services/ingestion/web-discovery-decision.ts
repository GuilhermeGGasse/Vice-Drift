import {
  filterWebDiscovery,
} from "./web-discovery-filter.js";

import {
  classifyWebDiscoveryReview,
} from "./web-discovery-classifier.js";

export interface WebDiscoveryCandidate {
  title: string;
  description: string;
  url: string;
}

export interface FinalDiscoveryDecision {
  approved: boolean;
  stage: "deterministic" | "llm";
  reason: string;
}

export async function decideWebDiscovery(
  candidate: WebDiscoveryCandidate
): Promise<FinalDiscoveryDecision> {
  const preFilter =
    filterWebDiscovery(candidate);

  if (preFilter.decision === "accept") {
    return {
      approved: true,
      stage: "deterministic",
      reason: preFilter.reason,
    };
  }

  if (preFilter.decision === "reject") {
    return {
      approved: false,
      stage: "deterministic",
      reason: preFilter.reason,
    };
  }

  const review =
    await classifyWebDiscoveryReview(candidate);

  if (review.decision === "in_domain") {
    return {
      approved: true,
      stage: "llm",
      reason: review.reason,
    };
  }

  return {
    approved: false,
    stage: "llm",
    reason: review.reason,
  };
}