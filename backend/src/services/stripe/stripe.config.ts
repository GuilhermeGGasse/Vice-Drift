
export const STRIPE_PRICE_IDS = {
  starter: "price_1UQq8HEysxc0wTjH8eDLRSLr",
  pro: "price_1UQq9AEysxc0wTjH1Ee9cbCD",
} as const;

export type StripePlan = keyof typeof STRIPE_PRICE_IDS;
