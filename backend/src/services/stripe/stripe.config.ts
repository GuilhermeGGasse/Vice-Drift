
export const STRIPE_PRICE_IDS = {
  //starter: "price_1UQq8HEysxc0wTjH8eDLRSLr",
  starter: "price_1UTMGIIYLF5HsZ7bMC6EnSKm",
  //pro: "price_1UQq9AEysxc0wTjH1Ee9cbCD",
  pro:"price_1UTMINIYLF5HsZ7b8KySqA32",
} as const;

export type StripePlan = keyof typeof STRIPE_PRICE_IDS;
