import { Suspense } from "react";
import RegisterContent from "./RegisterContent";

export default function RegisterPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <RegisterContent />
    </Suspense>
  );
}