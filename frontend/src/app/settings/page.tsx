"use client";

import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/contexts/AuthContext";
import {
  cancelSubscription,
  getCurrentSubscription,
  type SubscriptionOverview,
} from "@/services/stripe.service";

function formatPlanName(planType: SubscriptionOverview["planType"]): string {
  if (planType === "starter") return "Starter";
  if (planType === "pro") return "Pro";
  return "Free";
}

function formatStatus(status: string | null): string {
  if (!status) return "Not active";

  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDate(date: string | null): string | null {
  if (!date) return null;

  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return null;

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsedDate);
}

export default function SettingsPage() {
  const { user } = useAuth();

  const [subscription, setSubscription] =
    useState<SubscriptionOverview | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(
    null
  );
  const [showCancelConfirmation, setShowCancelConfirmation] =
    useState(false);
  const [cancelingSubscription, setCancelingSubscription] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadSubscription = useCallback(async () => {
    setLoadingSubscription(true);
    setSubscriptionError(null);

    try {
      const currentSubscription = await getCurrentSubscription();
      setSubscription(currentSubscription);
    } catch (error) {
      setSubscriptionError(
        error instanceof Error
          ? error.message
          : "Unable to load subscription information."
      );
    } finally {
      setLoadingSubscription(false);
    }
  }, []);

  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription]);

  function openCancelConfirmation() {
    setCancelError(null);
    setShowCancelConfirmation(true);
  }

  function closeCancelConfirmation() {
    if (cancelingSubscription) return;

    setCancelError(null);
    setShowCancelConfirmation(false);
  }

  async function handleCancelSubscription() {
    setCancelingSubscription(true);
    setCancelError(null);

    try {
      await cancelSubscription();
      await loadSubscription();
      setShowCancelConfirmation(false);
    } catch (error) {
      setCancelError(
        error instanceof Error
          ? error.message
          : "Unable to cancel your subscription."
      );
    } finally {
      setCancelingSubscription(false);
    }
  }

  const periodEnd = formatDate(subscription?.currentPeriodEnd ?? null);
  const canCancel =
    subscription?.cancelAtPeriodEnd === false &&
    (subscription.status === "active" || subscription.status === "trialing");

  return (
    <main className="px-8 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-white">Settings</h1>

          <p className="mt-2 text-sm text-zinc-500">
            Manage your account and subscription.
          </p>
        </div>

        <section className="border-b border-zinc-800 pb-8">
          <h2 className="text-sm font-medium text-zinc-200">Account</h2>

          <div className="mt-5 space-y-5">
            <div>
              <p className="text-xs text-zinc-500">Name</p>

              <p className="mt-1 text-sm text-zinc-200">
                {user?.name || "Not set"}
              </p>
            </div>

            <div>
              <p className="text-xs text-zinc-500">Email</p>

              <p className="mt-1 text-sm text-zinc-200">
                {user?.email || "Not available"}
              </p>
            </div>
          </div>
        </section>

        <section className="border-b border-zinc-800 py-8">
          <h2 className="text-sm font-medium text-zinc-200">
            Subscription & Billing
          </h2>

          <p className="mt-2 text-sm leading-6 text-zinc-500">
            Manage your ViceDrift subscription.
          </p>

          {loadingSubscription && (
            <p className="mt-5 text-sm text-zinc-500">
              Loading subscription information...
            </p>
          )}

          {!loadingSubscription && subscriptionError && (
            <div className="mt-5">
              <p className="text-sm text-red-400">{subscriptionError}</p>

              <button
                type="button"
                onClick={() => void loadSubscription()}
                className="mt-3 text-sm text-zinc-300 transition hover:text-white"
              >
                Try again
              </button>
            </div>
          )}

          {!loadingSubscription && !subscriptionError && subscription && (
            <div className="mt-5 space-y-5">
              <div className="grid gap-5 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-zinc-500">Plan</p>
                  <p className="mt-1 text-sm font-medium text-zinc-200">
                    {formatPlanName(subscription.planType)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-zinc-500">Status</p>
                  <p className="mt-1 text-sm font-medium text-zinc-200">
                    {formatStatus(subscription.status)}
                  </p>
                </div>

                {periodEnd && (
                  <div>
                    <p className="text-xs text-zinc-500">
                      {subscription.cancelAtPeriodEnd
                        ? "Access until"
                        : "Current period ends"}
                    </p>
                    <p className="mt-1 text-sm font-medium text-zinc-200">
                      {periodEnd}
                    </p>
                  </div>
                )}
              </div>

              {subscription.cancelAtPeriodEnd && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 px-4 py-3">
                  <p className="text-sm font-medium text-zinc-200">
                    Cancellation scheduled
                  </p>
                  <p className="mt-1 text-sm leading-6 text-zinc-500">
                    Your paid access remains available until the end of your
                    current subscription period.
                  </p>
                </div>
              )}

              {canCancel && (
                <button
                  type="button"
                  onClick={openCancelConfirmation}
                  className="rounded-lg border border-red-900 px-4 py-2.5 text-sm font-medium text-red-400 transition hover:border-red-800 hover:bg-red-950/30 hover:text-red-300"
                >
                  Cancel subscription
                </button>
              )}
            </div>
          )}
        </section>

        <section className="pt-8">
          <h2 className="text-sm font-medium text-zinc-200">More settings</h2>

          <p className="mt-2 text-sm leading-6 text-zinc-500">
            Additional account settings will appear here in the future.
          </p>
        </section>
      </div>

      {showCancelConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-subscription-title"
            className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950 p-6"
          >
            <h2
              id="cancel-subscription-title"
              className="text-lg font-semibold text-white"
            >
              Cancel subscription
            </h2>

            <p className="mt-3 text-sm leading-6 text-zinc-400">
              Are you sure you want to cancel your ViceDrift subscription?
            </p>

            <p className="mt-2 text-sm leading-6 text-zinc-500">
              Your subscription will remain active until the end of your
              current billing period. You will keep access to paid features
              until then.
            </p>

            {cancelError && (
              <p className="mt-4 text-sm leading-6 text-red-400">
                {cancelError}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeCancelConfirmation}
                disabled={cancelingSubscription}
                className="rounded-lg border border-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Keep subscription
              </button>

              <button
                type="button"
                onClick={() => void handleCancelSubscription()}
                disabled={cancelingSubscription}
                className="rounded-lg bg-red-900/60 px-4 py-2.5 text-sm font-medium text-red-200 transition hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cancelingSubscription
                  ? "Canceling..."
                  : "Confirm cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
