import { apiRequest } from "./api";

export type CheckoutPlan = "starter" | "pro";

export interface CreateCheckoutResponse {
  url: string;
}

export interface SubscriptionOverview {
  planType: "free" | "starter" | "pro";
  status: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface CancelSubscriptionResponse {
  message: string;
  cancelAtPeriodEnd: boolean;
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

export async function getCurrentSubscription(): Promise<SubscriptionOverview> {
  return apiRequest<SubscriptionOverview>("/stripe/subscription");
}

export async function cancelSubscription(): Promise<CancelSubscriptionResponse> {
  return apiRequest<CancelSubscriptionResponse>(
    "/stripe/cancel-subscription",
    {
      method: "POST",
    }
  );
}