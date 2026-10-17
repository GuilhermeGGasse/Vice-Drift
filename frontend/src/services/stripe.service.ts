import { apiRequest } from "./api";

export type CheckoutPlan = "starter" | "pro";

export interface CreateCheckoutResponse {
  url: string;
}

export async function createCheckoutSession(
  plan: CheckoutPlan
): Promise<CreateCheckoutResponse> {
  return apiRequest<CreateCheckoutResponse>(
    "/stripe/checkout",
    {
      method: "POST",
      body: JSON.stringify({ plan }),
    }
  );
}