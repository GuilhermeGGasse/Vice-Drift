"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { verifyEmail } from "@/services/auth.service";

export default function VerifyEmailPage() {
  const router = useRouter();

  const verificationStarted = useRef(false);

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (verificationStarted.current) {
      return;
    }

    verificationStarted.current = true;

    const urlToken = new URLSearchParams(
      window.location.search
    ).get("token");

    if (!urlToken) {
      setLoading(false);
      setError(
        "This email verification link is invalid or incomplete."
      );
      return;
    }

    const token = urlToken;

    async function verify() {
      try {
        const response = await verifyEmail({
          token,
        });

        if (response.message) {
          setSuccess(true);

          setTimeout(() => {
            router.push("/login");
          }, 2000);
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
  }, [router]);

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