import { Suspense } from "react";
import CheckoutCancelContent from "./CheckoutCancelContent";

export default function CheckoutCancelPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <CheckoutCancelContent />
    </Suspense>
  );
}