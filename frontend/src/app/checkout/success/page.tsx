import Link from "next/link";

export default function CheckoutSuccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-md text-center">
        <p className="text-sm text-zinc-500">ViceDrift</p>

        <h1 className="mt-3 text-3xl font-semibold">
          Checkout completed
        </h1>

        <p className="mt-4 text-sm leading-6 text-zinc-400">
          Your checkout was completed successfully. Your subscription is being
          confirmed by ViceDrift.
        </p>

        <p className="mt-3 text-sm leading-6 text-zinc-500">
          You can continue to your workspace while the subscription status is
          being updated.
        </p>

        <Link
          href="/"
          className="mt-8 inline-flex rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200"
        >
          Continue to workspace
        </Link>
      </div>
    </main>
  );
}