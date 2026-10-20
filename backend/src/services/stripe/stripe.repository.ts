
import { Pool } from "pg";

import { env } from "../../config/env.js";

const pool = new Pool({
    connectionString: env.DATABASE_URL,
});

export type PaidPlanType = "starter" | "pro";

export type StripeSubscriptionStatus =
    | "incomplete"
    | "incomplete_expired"
    | "trialing"
    | "active"
    | "past_due"
    | "canceled"
    | "unpaid"
    | "paused";

export interface StripeSubscriptionSnapshot {
    userId: string | null;
    customerId: string | null;
    subscriptionId: string;
    planType: PaidPlanType;
    status: StripeSubscriptionStatus;
    currentPeriodStart: number | null;
    currentPeriodEnd: number | null;
    cancelAtPeriodEnd: boolean;
    canceledAt: number | null;
    billingCycleAnchor: number | null;
}

export interface StripeWebhookEventInput {
    eventId: string;
    eventType: string;
    eventCreated: number;
    snapshot: StripeSubscriptionSnapshot | null;
}

function unixSecondsToDate(
    value: number | null,
): Date | null {
    if (value === null) {
        return null;
    }

    if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error("Invalid Stripe timestamp.");
    }

    return new Date(value * 1000);
}

function validateUserId(userId: string): void {
    if (!/^[1-9]\d*$/.test(userId)) {
        throw new Error("Invalid user ID in Stripe event.");
    }
}

/**
 * Persists a Stripe event and its subscription update atomically.
 *
 * Repeated event IDs are ignored. If processing fails, the transaction
 * rolls back so Stripe can retry the event.
 */
export async function processStripeWebhookEvent(
    input: StripeWebhookEventInput,
): Promise<"processed" | "duplicate"> {
    if (
        !input.eventId ||
        !input.eventType ||
        !Number.isSafeInteger(input.eventCreated) ||
        input.eventCreated < 0
    ) {
        throw new Error("Invalid Stripe webhook event.");
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const eventResult = await client.query(
            `
        INSERT INTO stripe_webhook_events (
          event_id,
          event_type,
          stripe_created_at
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id
      `,
            [
                input.eventId,
                input.eventType,
                new Date(input.eventCreated * 1000),
            ],
        );

        if (eventResult.rowCount === 0) {
            await client.query("COMMIT");
            return "duplicate";
        }

        const snapshot = input.snapshot;

        if (!snapshot) {
            await client.query("COMMIT");
            return "processed";
        }

        let userId = snapshot.userId;

        if (userId !== null) {
            validateUserId(userId);
        } else {
            const existing = await client.query<{ user_id: string | number }>(
                `
          SELECT user_id
          FROM user_subscriptions
          WHERE stripe_subscription_id = $1
             OR (
               $2::text IS NOT NULL
               AND stripe_customer_id = $2
             )
          LIMIT 1
          FOR UPDATE
        `,
                [snapshot.subscriptionId, snapshot.customerId],
            );

            const row = existing.rows[0];

            if (!row) {
                throw new Error(
                    "Cannot associate Stripe subscription with a ViceDrift user.",
                );
            }

            userId = String(row.user_id);
        }

        const subscriptionResult = await client.query<{
            user_id: string | number;
            status: StripeSubscriptionStatus;
            plan_type: PaidPlanType;
        }>(
            `
        INSERT INTO user_subscriptions (
          user_id,
          stripe_customer_id,
          stripe_subscription_id,
          plan_type,
          status,
          current_period_start,
          current_period_end,
          cancel_at_period_end,
          canceled_at,
          last_stripe_event_created,
          updated_at
        )
        VALUES (
          $1::bigint,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10,
          NOW()
        )
        ON CONFLICT (user_id)
        DO UPDATE SET
          stripe_customer_id = EXCLUDED.stripe_customer_id,
          stripe_subscription_id = EXCLUDED.stripe_subscription_id,
          plan_type = EXCLUDED.plan_type,
          status = EXCLUDED.status,
          current_period_start = EXCLUDED.current_period_start,
          current_period_end = EXCLUDED.current_period_end,
          cancel_at_period_end = EXCLUDED.cancel_at_period_end,
          canceled_at = EXCLUDED.canceled_at,
          last_stripe_event_created = EXCLUDED.last_stripe_event_created,
          updated_at = NOW()
        WHERE (
            user_subscriptions.stripe_subscription_id =
                EXCLUDED.stripe_subscription_id
            OR user_subscriptions.status IN (
                'canceled',
                'incomplete_expired'
            )
            )
            AND (
            user_subscriptions.last_stripe_event_created IS NULL
            OR user_subscriptions.last_stripe_event_created
                < EXCLUDED.last_stripe_event_created
            )
        RETURNING user_id, status, plan_type
      `,
            [
                userId,
                snapshot.customerId,
                snapshot.subscriptionId,
                snapshot.planType,
                snapshot.status,
                unixSecondsToDate(snapshot.currentPeriodStart),
                unixSecondsToDate(snapshot.currentPeriodEnd),
                snapshot.cancelAtPeriodEnd,
                unixSecondsToDate(snapshot.canceledAt),
                input.eventCreated,
            ],
        );

        const updatedSubscription = subscriptionResult.rows[0];

        if (updatedSubscription) {
            const nextPlan =
                updatedSubscription.status === "active" ||
                    updatedSubscription.status === "trialing"
                    ? updatedSubscription.plan_type
                    : "free";

            const userResult = await client.query(
                `
          UPDATE users
          SET plan_type = $2,
              billing_anchor_at = COALESCE($3::timestamptz, billing_anchor_at),
              updated_at = NOW()
          WHERE id = $1::bigint
          RETURNING id
        `,
                [
                    String(updatedSubscription.user_id),
                    nextPlan,
                    unixSecondsToDate(snapshot.billingCycleAnchor),
                ],
            );

            if (userResult.rowCount !== 1) {
                throw new Error(
                    "User was not found while updating subscription plan.",
                );
            }
        }

        await client.query("COMMIT");
        return "processed";
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export interface UserStripeSubscription {
    stripeSubscriptionId: string;
    status: StripeSubscriptionStatus;
    cancelAtPeriodEnd: boolean;
}

export async function findUserStripeSubscription(
    userId: string,
): Promise<UserStripeSubscription | null> {
    validateUserId(userId);

    const result = await pool.query<{
        stripe_subscription_id: string | null;
        status: StripeSubscriptionStatus;
        cancel_at_period_end: boolean;
    }>(
        `
        SELECT
            stripe_subscription_id,
            status,
            cancel_at_period_end
        FROM user_subscriptions
        WHERE user_id = $1::bigint
        LIMIT 1
        `,
        [userId],
    );

    const row = result.rows[0];

    if (!row || !row.stripe_subscription_id) {
        return null;
    }

    return {
        stripeSubscriptionId: row.stripe_subscription_id,
        status: row.status,
        cancelAtPeriodEnd: row.cancel_at_period_end,
    };
}

export type SubscriptionOverviewPlanType = "free" | PaidPlanType;

export interface UserSubscriptionOverview {
    planType: SubscriptionOverviewPlanType;
    status: StripeSubscriptionStatus | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
}

/**
 * Returns the authenticated user's current billing state.
 * The users.plan_type value is authoritative for whether the account is paid:
 * canceled historical subscription rows may remain in user_subscriptions.
 */
export async function findUserSubscriptionOverview(
    userId: string,
): Promise<UserSubscriptionOverview | null> {
    validateUserId(userId);

    const result = await pool.query<{
        user_plan_type: SubscriptionOverviewPlanType;
        subscription_plan_type: PaidPlanType | null;
        status: StripeSubscriptionStatus | null;
        current_period_end: Date | string | null;
        cancel_at_period_end: boolean | null;
        stripe_subscription_id: string | null;
    }>(
        `
        SELECT
            u.plan_type AS user_plan_type,
            s.plan_type AS subscription_plan_type,
            s.status,
            s.current_period_end,
            s.cancel_at_period_end,
            s.stripe_subscription_id
        FROM users u
        LEFT JOIN user_subscriptions s
            ON s.user_id = u.id
        WHERE u.id = $1::bigint
        LIMIT 1
        `,
        [userId],
    );

    const row = result.rows[0];

    if (!row) {
        return null;
    }

    if (row.user_plan_type === "free") {
        return {
            planType: "free",
            status: null,
            currentPeriodEnd: null,
            cancelAtPeriodEnd: false,
        };
    }

    if (
        (row.user_plan_type !== "starter" && row.user_plan_type !== "pro") ||
        !row.stripe_subscription_id ||
        !row.status
    ) {
        throw new Error(
            "User has a paid plan without a matching Stripe subscription record.",
        );
    }

    const currentPeriodEnd =
        row.current_period_end === null
            ? null
            : new Date(row.current_period_end).toISOString();

    return {
        planType: row.user_plan_type,
        status: row.status,
        currentPeriodEnd,
        cancelAtPeriodEnd: row.cancel_at_period_end ?? false,
    };
}
