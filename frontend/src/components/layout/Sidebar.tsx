"use client";

import Link from "next/link";

import { useAuth } from "@/contexts/AuthContext";
import {
  usePathname,
  useRouter,
} from "next/navigation";

const navigation = [
  {
    label: "Home",
    href: "/",
  },
  {
    label: "Chat",
    href: "/chat",
  },
  {
    label: "Projects",
    href: "/projects",
  },
  {
    label: "Researchs",
    href: "/research",
  },
  {
    label: "Ideas",
    href: "/ideas",
  },
  {
    label: "Screenplays",
    href: "/screenplays",
  },
  /*{
    label: "Media",
    href: "/media",
  },*/
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const { user, logout } = useAuth();

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 border-r border-zinc-800 bg-zinc-950 px-4 py-6">
      <div className="mb-10 px-3">
        <Link
          href="/"
          className="text-xl font-semibold text-white"
        >
          ViceDrift
        </Link>

        <p className="mt-1 text-xs text-zinc-500">
          GTA 6 Creator Intelligence
        </p>
      </div>

      <nav className="space-y-1">
        {navigation.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-lg px-3 py-2.5 text-sm transition ${active
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-white"
                }`}
            >
              {item.label}
            </Link>
          );
        })}
  
      </nav>

      <div className="absolute bottom-6 left-4 right-4 border-t border-zinc-800 pt-4">
        <div className="px-3">
          {user && (
            <div className="mb-3">
              <p className="truncate text-sm text-zinc-300">
                {user.name || user.email}
              </p>

              {user.name && (
                <p className="mt-1 truncate text-xs text-zinc-600">
                  {user.email}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="text-sm text-zinc-500 transition hover:text-white"
          >
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}