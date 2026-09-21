export interface RssSource {
    id: string;
    name: string;
    feedUrl: string;
    language: string;
    defaultStatus: "verified" | "rumor";
}

export const rssSources: RssSource[] = [
    {
        id: "gamespot",
        name: "GameSpot",
        feedUrl: "https://www.gamespot.com/feeds/news/",
        language: "en-US",
        defaultStatus: "verified",
    },
];