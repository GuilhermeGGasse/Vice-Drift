import { reapStaleOpenAiUsage } from "./usage.runtime.js";

const INTERVAL_MS = 5 * 60 * 1000;

export function startUsageReaper(): void {
  const run = async () => {
    try {
      const count = await reapStaleOpenAiUsage();
      if (count > 0) console.warn(`Reaped ${count} stale AI usage reservations.`);
    } catch (error) {
      console.error("AI usage reaper failed:", error);
    }
  };

  void run();
  setInterval(run, INTERVAL_MS).unref();
}