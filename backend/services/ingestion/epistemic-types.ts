/** Source proximity/reliability, never a guarantee that a claim is true. */
export type SourceTier = "primary" | "high" | "medium" | "low";

/** Nature of the evidence in an individual chunk. */
export type EvidenceType =
  | "direct"
  | "reported"
  | "speculative"
  | "rumor"
  | "unknown";

export function isSourceTier(value: unknown): value is SourceTier {
  return value === "primary" || value === "high" ||
    value === "medium" || value === "low";
}
