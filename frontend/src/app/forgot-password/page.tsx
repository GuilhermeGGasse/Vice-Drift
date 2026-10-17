"use client";

import { useState } from "react";
import Link from "next/link";

import { forgotPassword } from "@/services/auth.service";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    try {
      setLoading(true);
      setError(null);

      await forgotPassword({
        email: email.trim(),
      });

      setSuccess(true);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to send password reset email."
      );
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-sm text-center">
          <p className="text-sm text-zinc-500">
            ViceDrift
          </p>

          <h1 className="mt-3 text-3xl font-semibold">
            Check your email
          </h1>

          <p className="mt-4 text-sm leading-6 text-zinc-400">
            If an account exists for this email address,
            we sent you a password reset link.
          </p>

          <p className="mt-3 text-sm leading-6 text-zinc-500">
            Check your inbox and follow the link to create
            a new password.
          </p>

          <Link
            href="/login"
            className="mt-8 inline-flex rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200"
          >
            Back to sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <p className="text-sm text-zinc-500">
            ViceDrift
          </p>

          <h1 className="mt-2 text-3xl font-semibold">
            Forgot password?
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Enter your email and we&apos;ll send you a
            password reset link.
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

          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Sending reset link..."
              : "Send reset link"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-500">
          Remember your password?{" "}
          <Link
            href="/login"
            className="text-zinc-300 transition hover:text-white"
          >
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}