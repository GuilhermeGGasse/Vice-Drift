"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { verifyEmail } from "@/services/auth.service";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const token = searchParams.get("token");
  const planParam = searchParams.get("plan");

  const selectedPlan =
    planParam === "starter" || planParam === "pro"
      ? planParam
      : null;

  const verificationStarted = useRef(false);

  const [loading, setLoading] = useState(Boolean(token));
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || verificationStarted.current) {
      return;
    }

    verificationStarted.current = true;

    const verificationToken = token;

    async function verify() {
      try {
        const response = await verifyEmail({
          token: verificationToken,
        });

        if (response.message) {
          setSuccess(true);

          setTimeout(() => {
            window.location.assign(
              process.env.NODE_ENV === "development"
                ? "http://localhost:3001/#cta"
                : "https://vicedrift.com/#cta"
            );
          }, 2000);
        } else {
          setError("Failed to verify your email.");
        }
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to verify your email."
        );
      } finally {
        setLoading(false);
      }
    }

    verify();
  }, [router, token, selectedPlan]);

  if (!token) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-sm text-center">
          <p className="text-sm text-zinc-500">
            ViceDrift
          </p>

          <h1 className="mt-3 text-3xl font-semibold">
            Verification failed
          </h1>

          <p className="mt-4 text-sm leading-6 text-red-300">
            This email verification link is invalid or incomplete.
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
      <div className="w-full max-w-sm text-center">
        <p className="text-sm text-zinc-500">
          ViceDrift
        </p>

        {loading && (
          <>
            <h1 className="mt-3 text-3xl font-semibold">
              Verifying email
            </h1>

            <p className="mt-4 text-sm leading-6 text-zinc-400">
              Please wait while we verify your email address.
            </p>
          </>
        )}

        {!loading && success && (
          <>
            <h1 className="mt-3 text-3xl font-semibold">
              Email verified
            </h1>

            <p className="mt-4 text-sm leading-6 text-zinc-400">
              Your email has been verified successfully.
            </p>

            <p className="mt-3 text-sm leading-6 text-zinc-500">
              You can now sign in to your ViceDrift account.
            </p>

            <p className="mt-6 text-sm text-zinc-500">
              Redirecting to sign in...
            </p>
          </>
        )}

        {!loading && error && (
          <>
            <h1 className="mt-3 text-3xl font-semibold">
              Verification failed
            </h1>

            <p className="mt-4 text-sm leading-6 text-red-300">
              {error}
            </p>

            <Link
              href="/login"
              className="mt-8 inline-flex rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200"
            >
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-6">
          <div className="w-full max-w-sm text-center">
            <p className="text-sm text-zinc-500">
              ViceDrift
            </p>

            <h1 className="mt-3 text-3xl font-semibold">
              Verifying email
            </h1>

            <p className="mt-4 text-sm leading-6 text-zinc-400">
              Please wait while we verify your email address.
            </p>
          </div>
        </main>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}