
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
} from "vitest";

import { env } from "../../src/config/env.js";
import {
    processStripeWebhookEvent,
} from "../../src/services/stripe/stripe.repository.js";

const enabled = process.env.STRIPE_REPOSITORY_TESTS === "1";
const repositoryDescribe = enabled ? describe : describe.skip;

const testPool = new Pool({
    connectionString: env.DATABASE_URL,
});

const eventId = `evt_vicedrift_test_${randomUUID().replace(/-/g, "")}`;

repositoryDescribe("stripe.repository (PostgreSQL integration)", () => {
    beforeAll(() => {
        const databaseUrl = new URL(env.DATABASE_URL);
        const localHosts = new Set([
            "localhost",
            "127.0.0.1",
            "::1",
        ]);

        if (!localHosts.has(databaseUrl.hostname)) {
            throw new Error(
                "Stripe repository integration tests are allowed only against local PostgreSQL.",
            );
        }
    });

    afterEach(async () => {
        await testPool.query(
            `DELETE FROM stripe_webhook_events WHERE event_id = $1`,
            [eventId],
        );
    });

    afterAll(async () => {
        await testPool.end();
    });

    it("processes an event once and ignores a repeated event ID", async () => {
        const event = {
            eventId,
            eventType: "customer.subscription.created",
            eventCreated: 4070908800,
            snapshot: null,
        };

        const firstResult = await processStripeWebhookEvent(event);
        const secondResult = await processStripeWebhookEvent(event);

        expect(firstResult).toBe("processed");
        expect(secondResult).toBe("duplicate");

        const result = await testPool.query<{ count: string }>(
            `
                SELECT COUNT(*)::text AS count
                FROM stripe_webhook_events
                WHERE event_id = $1
            `,
            [eventId],
        );

        expect(result.rows[0]?.count).toBe("1");
    });
});
