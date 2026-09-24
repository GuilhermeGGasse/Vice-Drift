import type { SourceTier } from "./epistemic-types.js";

export interface RssSource {
    sourceTier: SourceTier;
    id: string;
    name: string;
    feedUrl: string;
    language: string;
    defaultStatus: "verified" | "rumor";
}

export const rssSources: RssSource[] = [
    {
        id: "gamespot",
        sourceTier: "high",
        name: "GameSpot",
        feedUrl: "https://www.gamespot.com/feeds/news/",
        language: "en-US",
        defaultStatus: "verified",
    },
];