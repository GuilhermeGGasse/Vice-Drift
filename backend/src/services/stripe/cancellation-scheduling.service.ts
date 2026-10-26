
import { stripe } from "./stripe.client.js";
import { findUserStripeSubscription } from "./stripe.repository.js";
import { findUserById } from "../../../services/auth/user.repository.js";
import { sendEmail } from "../email/email.service.js";

export interface ScheduleCancellationInput {
    userId: string;
}


export interface ScheduleCancellationResult {
    alreadyScheduled: boolean;
    cancelAtPeriodEnd: boolean;
    currentPeriodEnd: number | null;
}

export async function scheduleSubscriptionCancellation(
    input: ScheduleCancellationInput,
): Promise<ScheduleCancellationResult> {

    const user = await findUserById(input.userId);

    if (!user) {
        throw new Error("User account not found.");
    }

    const subscription = await findUserStripeSubscription(input.userId);

    if (!subscription) {
        throw new Error("No subscription found for this account.");
    }

    if (
        subscription.status !== "active" &&
        subscription.status !== "trialing"
    ) {
        throw new Error("This subscription cannot be canceled.");
    }

    if (subscription.cancelAtPeriodEnd) {
        return {
            alreadyScheduled: true,
            cancelAtPeriodEnd: true,
            currentPeriodEnd: null,
        };
    }

    const updatedSubscription = await stripe.subscriptions.update(
        subscription.stripeSubscriptionId,
        {
            cancel_at_period_end: true,
        },
    );

    if (!updatedSubscription.cancel_at_period_end) {
        throw new Error("Stripe did not confirm the cancellation schedule.");
    }

    const currentPeriodEnd =
        updatedSubscription.items.data[0]?.current_period_end ??
        (updatedSubscription as unknown as {
            current_period_end?: number;
        }).current_period_end ??
        null;

    try {
        await sendEmail({
            to: user.email,
            subject: "Your ViceDrift subscription cancellation is scheduled",
            html: `
        <h2>Cancellation scheduled</h2>
        <p>Your ViceDrift subscription cancellation has been scheduled.</p>
        <p>Your paid access remains available until the end of the current billing period.</p>
        ${currentPeriodEnd
                    ? `<p>Expected end date: ${new Date(
                        currentPeriodEnd * 1000,
                    ).toUTCString()}</p>`
                    : ""
                }
        <p>You can review your subscription in your ViceDrift account settings.</p>
      `,
            text: [
                "Cancellation scheduled",
                "",
                "Your ViceDrift subscription cancellation has been scheduled.",
                "Your paid access remains available until the end of the current billing period.",
                ...(currentPeriodEnd
                    ? [
                        `Expected end date: ${new Date(
                            currentPeriodEnd * 1000,
                        ).toUTCString()}`,
                    ]
                    : []),
                "",
                "You can review your subscription in your ViceDrift account settings.",
            ].join("\n"),
        });
    } catch (error) {
        // The Stripe operation succeeded; notification failure must not
        // turn the confirmed cancellation into an apparent failure.
        console.error(
            "Cancellation was scheduled, but its confirmation email failed.",
            error,
        );
    }

    return {
        alreadyScheduled: false,
        cancelAtPeriodEnd: updatedSubscription.cancel_at_period_end,
        currentPeriodEnd,
    };
}
