
import { Suspense } from "react";
import { redirect } from "next/navigation";
import RegisterContent from "./RegisterContent";

interface RegisterPageProps {
  searchParams: Promise<{
    plan?: string;
  }>;
}

export default async function RegisterPage({
  searchParams,
}: RegisterPageProps) {
  const { plan } = await searchParams;

  if (plan !== "starter" && plan !== "pro") {
    redirect(
      process.env.NODE_ENV === "development"
        ? "http://localhost:3001/#cta"
        : "https://vicedrift.com/#cta"
    );
  }

  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <RegisterContent />
    </Suspense>
  );
}
