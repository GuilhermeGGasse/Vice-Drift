import { apiRequest } from "./api";

import type {
  RecentActivityResponse,
} from "@/types/activity";

export async function getRecentActivity():
  Promise<RecentActivityResponse> {
  return apiRequest<RecentActivityResponse>(
    "/activity/recent"
  );
}