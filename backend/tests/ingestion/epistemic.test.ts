import { describe, expect, it } from "vitest";
import { classifyEvidenceType } from "../../services/ingestion/epistemic-classification.js";
import { isSourceTier, type SourceTier } from "../../services/ingestion/epistemic-types.js";

describe("chunk evidence (independent of legacy status)", () => {
  it.each([
    ["We are pleased to announce GTA VI.", "primary", "direct"],
    ["We confirm the release date.", "primary", "direct"],
    ["We confirm the release date.", "high", "unknown"],
    ["Rockstar Games has confirmed the release date.", "high", "reported"],
    ["Rockstar officially confirmed a May 26 release.", "high", "reported"],
    ["Rockstar says the trailer is available.", "high", "reported"],
    ["If we confirm the date, we will publish it here.", "primary", "speculative"],
    ["According to Rockstar, GTA VI launches next year.", "medium", "reported"],
    ["The official trailer shows Vice City.", "high", "reported"],
    ["According to the publisher, we confirm the date.", "primary", "reported"],
    ['“We confirm the date,” the director said.', "primary", "unknown"],
    ["GTA VI could include fishing.", "high", "speculative"],
    ["We predict a larger map.", "primary", "speculative"],
    ["Rockstar has not confirmed this feature.", "high", "speculative"],
    ["A rumor suggests new missions.", "high", "rumor"],
    ["Leaked footage allegedly shows a mission.", "primary", "rumor"],
    ["Rockstar confirmed the date. Rumors suggest a PC port.", "high", "rumor"],
    ["We confirm the date. Multiplayer might arrive later.", "primary", "speculative"],
    ["The map includes several locations.", "primary", "unknown"],
    ["Official confirmed news!", "high", "unknown"],
    ["", "low", "unknown"],
    ["   ", "primary", "unknown"],
  ] as const)("%s [%s] -> %s", (text, tier, expected) => {
    expect(classifyEvidenceType(text, tier)).toBe(expected);
  });

  it.each<SourceTier>(["primary", "high", "medium", "low"])("accepts tier %s without promoting unsupported text", (tier) => {
    expect(isSourceTier(tier)).toBe(true);
    expect(classifyEvidenceType("New information about the city.", tier)).toBe("unknown");
  });

  it.each([undefined, null, "verified", "rumor", "", "HIGH"])("rejects invalid tier %s", (tier) => {
    expect(isSourceTier(tier)).toBe(false);
  });
});
