"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useAuth } from "@/contexts/AuthContext";

import { useSearchParams } from "next/navigation";
import { createCheckoutSession } from "@/services/stripe.service";

export default function LoginContent() {
  const router = useRouter();

  const searchParams = useSearchParams();

  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [subscriptionRequired, setSubscriptionRequired] =
    useState(false);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    try {
      setLoading(true);
      setError(null);
      setSubscriptionRequired(false);

      /*
      await login({
        email,
        password,
      });

      router.push("/");*/
      await login({
        email,
        password,
      });

      const selectedPlan = searchParams.get("plan");

      if (selectedPlan === "starter" || selectedPlan === "pro") {
        const { url } = await createCheckoutSession(selectedPlan);
        window.location.assign(url);
        return;
      }

      router.push("/");
    } catch (error) {
      const code =
        error instanceof Error && "code" in error
          ? error.code
          : undefined;

      if (code === "SUBSCRIPTION_REQUIRED") {
        setSubscriptionRequired(true);
        setError(
          "An active subscription is required. Choose a plan to continue."
        );
      } else {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to sign in."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <p className="text-sm text-zinc-500">
            ViceDrift
          </p>

          <h1 className="mt-2 text-3xl font-semibold">
            Sign in
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Access your GTA 6 content workspace.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm text-zinc-300"
            >
              Email
            </label>

            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm outline-none transition focus:border-zinc-600"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm text-zinc-300"
            >
              Password
            </label>

            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm outline-none transition focus:border-zinc-600"
            />
          </div>

          <div className="-mt-2 text-right">
            <Link
              href="/forgot-password"
              className="text-sm text-zinc-500 transition hover:text-zinc-300"
            >
              Forgot your password?
            </Link>
          </div>

          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {subscriptionRequired && (
            <Link
              href={
                process.env.NODE_ENV === "development"
                  ? "http://localhost:3001/#cta"
                  : "https://vicedrift.com/#cta"
              }
              className="block w-full rounded-lg bg-white px-4 py-2.5 text-center text-sm font-medium text-black transition hover:bg-zinc-200"
            >
              Choose a plan
            </Link>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Signing in..."
              : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-500">
          Don't have an account?{" "}
          <Link
            href="/register"
            className="text-zinc-300 transition hover:text-white"
          >
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}