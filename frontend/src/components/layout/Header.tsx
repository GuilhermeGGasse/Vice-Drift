"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function Header() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fecha o dropdown ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    // Redireciona para o chat ou executa uma busca rápida
    router.push(`/chat?prompt=${encodeURIComponent(searchQuery)}`);
    setSearchQuery("");
    setSearchOpen(false);
  }

  function handleLogout() {
    setDropdownOpen(false);
    logout();
    router.replace("/login");
  }

  // Extrai a inicial do nome ou do e-mail para exibir no avatar
  const userIdentifier = user?.name || user?.email || "U";
  const avatarInitial = userIdentifier.charAt(0).toUpperCase();

  return (
    <header className="relative flex h-16 items-center justify-between border-b border-zinc-800 px-8">
      <div>
        <span className="text-sm text-zinc-500">
          Workspace
        </span>
      </div>

      <div className="flex items-center gap-3">
        {/* Barra de pesquisa rápida / Botão Search */}
        <div className="relative">
          {searchOpen ? (
            <form onSubmit={handleSearchSubmit} className="flex items-center">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onBlur={() => {
                  // Delay para permitir o clique no submit
                  setTimeout(() => setSearchOpen(false), 200);
                }}
                placeholder="Search or ask AI..."
                className="w-64 rounded-lg border border-fuchsia-500 bg-zinc-950 px-3 py-1.5 text-sm text-white outline-none transition"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="rounded-lg border border-zinc-800 px-3 py-2 text-sm text-zinc-400 transition hover:border-zinc-700 hover:text-white"
            >
              Search
            </button>
          )}
        </div>

        {/* Menu do Utilizador (Avatar 'U') */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-sm font-medium text-white transition hover:bg-zinc-700 focus:outline-none"
          >
            {avatarInitial}
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-zinc-800 bg-zinc-950 py-2 shadow-xl z-50">
              <div className="border-b border-zinc-800 px-4 py-2">
                <p className="truncate text-sm font-medium text-white">
                  {user?.name || "Workspace User"}
                </p>
                <p className="truncate text-xs text-zinc-500">
                  {user?.email}
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-4 py-2 text-left text-sm text-red-400 transition hover:bg-zinc-900 hover:text-red-300"
                >
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}