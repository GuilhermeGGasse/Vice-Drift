
import type { FastifyInstance } from "fastify";
import { requireAuth } from "../../../services/auth/auth.guard.js";
import { stripe } from "./stripe.client.js";
import { STRIPE_PRICE_IDS } from "./stripe.config.js";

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
}
