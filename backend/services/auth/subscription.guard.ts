
import type {
  FastifyReply,
  FastifyRequest,
} from "fastify";

import { findUserSubscriptionOverview } from "../../src/services/stripe/stripe.repository.js";

export async function requireActiveSubscription(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    const subscription = await findUserSubscriptionOverview(
      request.user.userId
    );

    if (
      !subscription ||
      (subscription.status !== "active" &&
        subscription.status !== "trialing")
    ) {
      return reply.status(403).send({
        error: "An active subscription is required.",
        code: "SUBSCRIPTION_REQUIRED",
      });
    }
  } catch (error) {
    request.log.error(error, "Failed to verify subscription.");

    return reply.status(503).send({
      error: "Unable to verify subscription. Please try again later.",
      code: "SUBSCRIPTION_VERIFICATION_FAILED",
    });
  }
}
