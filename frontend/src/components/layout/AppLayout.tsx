"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import Sidebar from "./Sidebar";
import Header from "./Header";

import { useAuth } from "@/contexts/AuthContext";

interface AppLayoutProps {
  children: ReactNode;
}

export default function AppLayout({
  children,
}: AppLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();

  const {
    isAuthenticated,
    loading,
  } = useAuth();

  const isPublicRoute =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/checkout/success" ||
    pathname === "/checkout/cancel" ||
    pathname === "/reset-password" ||
    pathname === "/forgot-password" ||
    pathname === "/verify-email";

  useEffect(() => {
    if (
      !loading &&
      !isAuthenticated &&
      !isPublicRoute
    ) {
      router.replace("/login");
    }
  }, [
    loading,
    isAuthenticated,
    isPublicRoute,
    router,
  ]);

  if (isPublicRoute) {
    return (
      <div className="min-h-screen bg-black text-white">
        {children}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-black" />
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-black" />
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <Sidebar />

      <div className="ml-64 min-h-screen">
        <Header />

        <div>
          {children}
        </div>
      </div>
    </div>
  );
}