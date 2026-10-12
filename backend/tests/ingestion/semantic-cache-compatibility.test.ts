
import { describe, expect, it } from "vitest";

import {
    checkSemanticCacheCompatibility,
} from "../../services/ingestion/semantic-cache-compatibility.js";

describe("semantic cache compatibility", () => {
    it("allows identical prompts after normalization", () => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt: "What regions are confirmed in GTA 6?",
            cachedPrompt: "WHAT REGIONS ARE CONFIRMED IN GTA 6",
        });

        expect(result.decision).toBe("allow");
        expect(result.reason).toBe("normalized-prompts-match");
    });

    it("requires review when compatibility cannot be proven", () => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt: "What regions are confirmed in GTA 6?",
            cachedPrompt: "How large is the GTA 6 map?",
        });

        expect(result.decision).toBe("review");
        expect(result.reason).toBe("compatibility-not-proven");
    });

    it("blocks questions about different GTA versions", () => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt: "What regions are confirmed in GTA 6?",
            cachedPrompt: "What regions are confirmed in GTA 5?",
        });

        expect(result.decision).toBe("block");
        expect(result.reason).toBe("game-scope-conflict");
    });

    it("blocks conflicts between confirmed facts and rumors", () => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt: "What regions are officially confirmed in GTA 6?",
            cachedPrompt: "What regions are rumored in GTA 6?",
        });

        expect(result.decision).toBe("block");
        expect(result.reason).toBe("official-vs-estimate-conflict");
    });

    it("requires review for empty prompts", () => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt: "",
            cachedPrompt: "What regions are confirmed in GTA 6?",
        });

        expect(result.decision).toBe("review");
        expect(result.reason).toBe("empty-or-invalid-prompt");
    });


    it.each([
        {
            name: "past versus future release intent",
            currentPrompt: "When will GTA 6 be released?",
            cachedPrompt: "When was GTA 6 released?",
            reason: "temporal-direction-conflict",
        },
        {
            name: "official confirmation versus explicit negation",
            currentPrompt: "Which regions are officially confirmed in GTA 6?",
            cachedPrompt: "Which regions are not officially confirmed in GTA 6?",
            reason: "confirmation-negation-conflict",
        },
        {
            name: "confirmed map size versus estimate",
            currentPrompt: "What is the officially confirmed map size in GTA 6?",
            cachedPrompt: "What is the estimated map size in GTA 6?",
            reason: "official-vs-estimate-conflict",
        },
        {
            name: "rumoured regions versus official regions",
            currentPrompt: "Which regions are officially confirmed in GTA 6?",
            cachedPrompt: "Which regions are rumoured in GTA 6?",
            reason: "official-vs-estimate-conflict",
        },
    ])("blocks $name", ({ currentPrompt, cachedPrompt, reason }) => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt,
            cachedPrompt,
        });

        expect(result.decision).toBe("block");
        expect(result.reason).toBe(reason);
    });

    it.each([
        {
            name: "unconfirmed information",
            currentPrompt: "Which regions are officially confirmed in GTA 6?",
            cachedPrompt: "Which regions are unconfirmed in GTA 6?",
        },
        {
            name: "estimated information",
            currentPrompt: "What is the officially confirmed map size in GTA 6?",
            cachedPrompt: "What is the estimated map size in GTA 6?",
        },
    ])("does not allow reuse for $name", ({ currentPrompt, cachedPrompt }) => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt,
            cachedPrompt,
        });

        expect(result.decision).not.toBe("allow");
    });

    it("allows punctuation and capitalization differences after normalization", () => {
        const result = checkSemanticCacheCompatibility({
            currentPrompt: "What regions are confirmed in GTA 6?",
            cachedPrompt: "WHAT REGIONS ARE CONFIRMED IN GTA 6!",
        });

        expect(result.decision).toBe("allow");
        expect(result.reason).toBe("normalized-prompts-match");
    });
});
