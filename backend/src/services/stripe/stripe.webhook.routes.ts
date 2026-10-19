import type { FastifyInstance } from "fastify";
import Stripe from "stripe";
import { env } from "../../config/env.js";
import { stripe } from "./stripe.client.js";
import { STRIPE_PRICE_IDS } from "./stripe.config.js";
import {
    processStripeWebhookEvent,
    type PaidPlanType,
    type StripeSubscriptionSnapshot,
    type StripeSubscriptionStatus,
} from "./stripe.repository.js";

const VALID_SUBSCRIPTION_STATUSES: readonly string[] = [
    "incomplete",
    "incomplete_expired",
    "trialing",
    "active",
    "past_due",
    "canceled",
    "unpaid",
    "paused",
];

function isSubscriptionStatus(
    value: string,
): value is StripeSubscriptionStatus {
    return VALID_SUBSCRIPTION_STATUSES.includes(value);
}

function getPlanFromSubscription(
    subscription: Stripe.Subscription,
): PaidPlanType {
    const priceId = subscription.items.data[0]?.price.id;

    if (priceId === STRIPE_PRICE_IDS.starter) {
        return "starter";
    }

    if (priceId === STRIPE_PRICE_IDS.pro) {
        return "pro";
    }

    throw new Error("Stripe subscription has an unknown price ID.");
}

function getSubscriptionSnapshot(
    subscription: Stripe.Subscription,
): StripeSubscriptionSnapshot {
    const status = subscription.status;

    if (!isSubscriptionStatus(status)) {
        throw new Error("Stripe returned an unsupported subscription status.");
    }

    const planType = getPlanFromSubscription(subscription);
    const metadataPlan = subscription.metadata?.plan;

    if (metadataPlan && metadataPlan !== planType) {
        throw new Error("Stripe subscription plan metadata does not match its price.");
    }

    const firstItem = subscription.items.data[0];

    // Supports period fields on the subscription or its first item.
    // Stripe API versions may expose these fields in different locations.
    const subscriptionFields = subscription as unknown as {
        current_period_start?: number;
        current_period_end?: number;
    };

    const itemFields = firstItem as unknown as {
        current_period_start?: number;
        current_period_end?: number;
    } | undefined;

    const currentPeriodStart =
        subscriptionFields.current_period_start ??
        itemFields?.current_period_start ??
        null;

    const currentPeriodEnd =
        subscriptionFields.current_period_end ??
        itemFields?.current_period_end ??
        null;

    const customerId =
        typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer.id;

    return {
        userId: subscription.metadata?.userId || null,
        customerId,
        subscriptionId: subscription.id,
        planType,
        status,
        currentPeriodStart,
        currentPeriodEnd,
        billingCycleAnchor: subscription.billing_cycle_anchor ?? null, // novo (segundos Unix)
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        canceledAt: subscription.canceled_at ?? null,
    };
}

export async function stripeWebhookRoutes(
    fastify: FastifyInstance,
): Promise<void> {
    // Preserve the exact request bytes required for Stripe signature verification.
    fastify.addContentTypeParser(
        "application/json",
        { parseAs: "buffer" },
        (_request, body, done) => {
            done(null, body);
        },
    );

    fastify.post("/stripe/webhook", async (request, reply) => {
        const signature = request.headers["stripe-signature"];

        if (typeof signature !== "string") {
            return reply.code(400).send({
                error: "Missing Stripe signature.",
            });
        }

        if (!Buffer.isBuffer(request.body)) {
            return reply.code(400).send({
                error: "Invalid webhook request body.",
            });
        }

        let event: Stripe.Event;

        try {
            event = stripe.webhooks.constructEvent(
                request.body,
                signature,
                env.STRIPE_WEBHOOK_SECRET,
            );

        } catch (error) {
            request.log.warn(
                {
                    error: error instanceof Error
                        ? {
                            name: error.name,
                            message: error.message,
                            stack: error.stack,
                        }
                        : String(error),
                },
                "Stripe webhook signature verification failed.",
            );

            return reply.code(400).send({
                error: "Invalid webhook signature.",
            });
        }

        try {
            switch (event.type) {
                case "customer.subscription.created":
                case "customer.subscription.updated":
                case "customer.subscription.deleted": {
                    const subscription = event.data.object as Stripe.Subscription;
                    const snapshot = getSubscriptionSnapshot(subscription);

                    const result = await processStripeWebhookEvent({
                        eventId: event.id,
                        eventType: event.type,
                        eventCreated: event.created,
                        snapshot,
                    });

                    request.log.info(
                        {
                            eventId: event.id,
                            eventType: event.type,
                            result,
                        },
                        "Stripe subscription webhook handled.",
                    );

                    break;
                }

                default:
                    request.log.debug(
                        { eventId: event.id, eventType: event.type },
                        "Stripe webhook event acknowledged without subscription processing.",
                    );
            }

            return reply.code(200).send({ received: true });
        } catch (error) {
            request.log.error(
                {
                    error:
                        error instanceof Error
                            ? {
                                name: error.name,
                                message: error.message,
                                stack: error.stack,
                            }
                            : String(error),
                    eventId: event.id,
                    eventType: event.type,
                },
                "Stripe webhook processing failed.",
            );

            // A non-2xx response tells Stripe that delivery should be retried.
            return reply.code(500).send({
                error: "Webhook processing failed.",
            });
        }
    });
}