
import type { FastifyInstance } from "fastify";
import { requireAuth } from "../../../services/auth/auth.guard.js";
import { stripe } from "./stripe.client.js";
import { STRIPE_PRICE_IDS } from "./stripe.config.js";
import { scheduleSubscriptionCancellation } from "./cancellation-scheduling.service.js";

import {
  findUserSubscriptionOverview,
} from "./stripe.repository.js";

interface CreateCheckoutBody {
  plan: "starter" | "pro";
}

export async function stripeRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.post<{ Body: CreateCheckoutBody }>(
    "/stripe/checkout",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { plan } = request.body ?? {};

      if (plan !== "starter" && plan !== "pro") {
        return reply.status(400).send({
          error: "Invalid plan. Use 'starter' or 'pro'.",
        });
      }

      try {
        const priceId = STRIPE_PRICE_IDS[plan];

        const session = await stripe.checkout.sessions.create({
          mode: "subscription",
          line_items: [
            {
              price: priceId,
              quantity: 1,
            },
          ],
          client_reference_id: request.user.userId,
          metadata: {
            userId: request.user.userId,
            plan,
          },
          subscription_data: {
            metadata: {
              userId: request.user.userId,
              plan,
            },
          },
          success_url:
            `${process.env.FRONTEND_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url:
            `${process.env.FRONTEND_URL}/checkout/cancel?plan=${plan}`,
        });

        if (!session.url) {
          request.log.error(
            { sessionId: session.id },
            "Stripe Checkout session has no URL"
          );

          return reply.status(502).send({
            error: "Unable to create Checkout session.",
          });
        }

        return reply.status(200).send({
          url: session.url,
        });
      } catch (error) {
        request.log.error(
          { err: error },
          "Failed to create Stripe Checkout session"
        );

        return reply.status(502).send({
          error: "Unable to create Checkout session.",
        });
      }
    }
  );

  fastify.get(
    "/stripe/subscription",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      try {
        const userId = request.user.userId;
        const overview = await findUserSubscriptionOverview(userId);

        if (!overview) {
          return reply.status(404).send({
            error: "User account not found.",
          });
        }

        return reply.status(200).send(overview);
      } catch (error) {
        request.log.error(
          { err: error },
          "Failed to retrieve subscription overview",
        );

        return reply.status(500).send({
          error: "Unable to retrieve subscription information.",
        });
      }
    },
  );


  fastify.post(
    "/stripe/cancel-subscription",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const result = await scheduleSubscriptionCancellation({
          userId: request.user.userId,
        });

        return reply.code(200).send({
          message: result.alreadyScheduled
            ? "Subscription cancellation is already scheduled."
            : "Subscription cancellation scheduled.",
          cancelAtPeriodEnd: result.cancelAtPeriodEnd,
        });
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === "User account not found.") {
            return reply.code(404).send({
              message: error.message,
            });
          }

          if (error.message === "No subscription found for this account.") {
            return reply.code(404).send({
              message: error.message,
            });
          }

          if (error.message === "This subscription cannot be canceled.") {
            return reply.code(409).send({
              message: error.message,
            });
          }

          if (
            error.message ===
            "Stripe did not confirm the cancellation schedule."
          ) {
            return reply.code(502).send({
              message: "Could not confirm the subscription cancellation.",
            });
          }
        }

        request.log.error(
          { err: error },
          "Failed to schedule subscription cancellation",
        );

        return reply.code(500).send({
          message: "Failed to schedule subscription cancellation.",
        });
      }
    },
  );
}
