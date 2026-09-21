import {
  findRecentResearch,
  findRecentIdea,
  findRecentScreenplay,
} from "./activity.repository.js";

export async function getRecentActivity(
  userId: string
) {
  const [
    research,
    idea,
    screenplay,
  ] = await Promise.all([
    findRecentResearch(userId),
    findRecentIdea(userId),
    findRecentScreenplay(userId),
  ]);

  return {
    research,
    idea,
    screenplay,
  };
}