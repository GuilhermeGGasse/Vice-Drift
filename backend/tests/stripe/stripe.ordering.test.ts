
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
    afterAll,
    beforeAll,
    describe,
    expect,
    it,
} from "vitest";

import { env } from "../../src/config/env.js";
import {
    processStripeWebhookEvent,
} from "../../src/services/stripe/stripe.repository.js";

const enabled = process.env.STRIPE_ORDERING_TESTS === "1";
const repositoryDescribe = enabled ? describe : describe.skip;

const testPool = new Pool({
    connectionString: env.DATABASE_URL,
});

const testUserId = "261";
const testEmail = "guilhermegasse@gmail.com";
const suffix = randomUUID().replace(/-/g, "");

const customerId = `cus_vdtest_${suffix}`;
const subscriptionId = `sub_vdtest_${suffix}`;

const newerEventId = `evt_vdtest_new_${suffix}`;
const olderEventId = `evt_vdtest_old_${suffix}`;

const newerTimestamp = 4102444800;
const olderTimestamp = newerTimestamp - 100;

let originalPlanType: string | null = null;
let originalUpdatedAt: Date | null = null;
let userStateCaptured = false;

repositoryDescribe("Stripe webhook event ordering (PostgreSQL integration)", () => {
    beforeAll(async () => {
        const databaseUrl = new URL(env.DATABASE_URL);
        const localHosts = new Set([
            "localhost",
            "127.0.0.1",
            "::1",
        ]);

        if (!localHosts.has(databaseUrl.hostname)) {
            throw new Error(
                "Stripe ordering tests are allowed only against local PostgreSQL.",
            );
        }

        const userResult = await testPool.query<{
            email: string;
            plan_type: string;
            updated_at: Date;
        }>(
            `
                SELECT email, plan_type, updated_at
                FROM users
                WHERE id = $1::bigint
            `,
            [testUserId],
        );

        const user = userResult.rows[0];

        if (!user || user.email !== testEmail || user.plan_type !== "free") {
            throw new Error(
                "Expected dedicated test user 261 to exist with the free plan.",
            );
        }

        const subscriptionResult = await testPool.query(
            `
                SELECT 1
                FROM user_subscriptions
                WHERE user_id = $1::bigint
            `,
            [testUserId],
        );

        if (subscriptionResult.rowCount !== 0) {
            throw new Error(
                "Test user already has a subscription. Refusing to modify it.",
            );
        }

        originalPlanType = user.plan_type;
        originalUpdatedAt = new Date(user.updated_at);
        userStateCaptured = true;
    });

    afterAll(async () => {
        try {
            if (userStateCaptured) {
                await testPool.query("BEGIN");

                try {
                    await testPool.query(
                        `
                            DELETE FROM user_subscriptions
                            WHERE user_id = $1::bigint
                              AND stripe_subscription_id = $2
                        `,
                        [testUserId, subscriptionId],
                    );

                    await testPool.query(
                        `
                            DELETE FROM stripe_webhook_events
                            WHERE event_id = ANY($1::text[])
                        `,
                        [[newerEventId, olderEventId]],
                    );

                    await testPool.query(
                        `
                            UPDATE users
                            SET plan_type = $2,
                                updated_at = $3
                            WHERE id = $1::bigint
                        `,
                        [
                            testUserId,
                            originalPlanType,
                            originalUpdatedAt,
                        ],
                    );

                    await testPool.query("COMMIT");
                } catch (error) {
                    await testPool.query("ROLLBACK");
                    throw error;
                }
            }
        } finally {
            await testPool.end();
        }
    });

    it("does not let an older cancellation overwrite a newer active state", async () => {
        const newerResult = await processStripeWebhookEvent({
            eventId: newerEventId,
            eventType: "customer.subscription.created",
            eventCreated: newerTimestamp,
            snapshot: {
                userId: testUserId,
                customerId,
                subscriptionId,
                planType: "starter",
                status: "active",
                currentPeriodStart: newerTimestamp,
                currentPeriodEnd: newerTimestamp + 30 * 24 * 60 * 60,
                cancelAtPeriodEnd: false,
                canceledAt: null,
            },
        });

        expect(newerResult).toBe("processed");

        const olderResult = await processStripeWebhookEvent({
            eventId: olderEventId,
            eventType: "customer.subscription.deleted",
            eventCreated: olderTimestamp,
            snapshot: {
                userId: testUserId,
                customerId,
                subscriptionId,
                planType: "starter",
                status: "canceled",
                currentPeriodStart: olderTimestamp,
                currentPeriodEnd: olderTimestamp + 30 * 24 * 60 * 60,
                cancelAtPeriodEnd: false,
                canceledAt: olderTimestamp,
            },
        });

        expect(olderResult).toBe("processed");

        const subscriptionResult = await testPool.query<{
            status: string;
            plan_type: string;
            last_stripe_event_created: string;
        }>(
            `
                SELECT status, plan_type, last_stripe_event_created
                FROM user_subscriptions
                WHERE user_id = $1::bigint
                  AND stripe_subscription_id = $2
            `,
            [testUserId, subscriptionId],
        );

        expect(subscriptionResult.rows).toHaveLength(1);
        expect(subscriptionResult.rows[0]).toMatchObject({
            status: "active",
            plan_type: "starter",
            last_stripe_event_created: String(newerTimestamp),
        });

        const userResult = await testPool.query<{
            plan_type: string;
        }>(
            `SELECT plan_type FROM users WHERE id = $1::bigint`,
            [testUserId],
        );

        expect(userResult.rows[0]?.plan_type).toBe("starter");

        const eventResult = await testPool.query<{ count: string }>(
            `
                SELECT COUNT(*)::text AS count
                FROM stripe_webhook_events
                WHERE event_id = ANY($1::text[])
            `,
            [[newerEventId, olderEventId]],
        );

        expect(eventResult.rows[0]?.count).toBe("2");
    });
});
