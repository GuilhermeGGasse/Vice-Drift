"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

export default function CheckoutCancelContent() {
  const searchParams = useSearchParams();

  const plan =
    searchParams.get("plan") === "pro"
      ? "pro"
      : "starter";

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-md text-center">
        <p className="text-sm text-zinc-500">ViceDrift</p>

        <h1 className="mt-3 text-3xl font-semibold">
          Checkout canceled
        </h1>

        <p className="mt-4 text-sm leading-6 text-zinc-400">
          Your checkout was canceled. No subscription was activated through
          this checkout.
        </p>

        <Link
          href={`/?plan=${plan}#cta`}
          className="mt-8 inline-flex rounded-lg border border-zinc-800 bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white transition hover:border-zinc-700"
        >
          Return to plans
        </Link>
      </div>
    </main>
  );
}