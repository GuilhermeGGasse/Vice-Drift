"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  getCurrentUser,
  login as loginRequest,
} from "@/services/auth.service";

import {
  getToken,
  removeToken,
  setToken,
} from "@/utils/auth-storage";

import type {
  AuthUser,
  LoginInput,
} from "@/types/auth";

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (input: LoginInput) => Promise<void>;
  logout: () => void;
}

const AuthContext =
  createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({
  children,
}: AuthProviderProps) {
  const [token, setTokenState] =
    useState<string | null>(null);

  const [user, setUser] =
    useState<AuthUser | null>(null);

  const [loading, setLoading] =
    useState(true);

  useEffect(() => {
    async function restoreSession() {
      const storedToken = getToken();

      if (!storedToken) {
        setLoading(false);
        return;
      }

      setTokenState(storedToken);

      try {
        const currentUser =
          await getCurrentUser();

        setUser(currentUser);
      } catch {
        setTokenState(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  async function login(
    input: LoginInput
  ): Promise<void> {
    const response =
      await loginRequest(input);

    setToken(response.token);

    setTokenState(response.token);
    setUser(response.user);
  }

  function logout(): void {
    removeToken();

    setTokenState(null);
    setUser(null);
  }

  const value: AuthContextValue = {
    user,
    token,
    isAuthenticated: Boolean(token),
    loading,
    login,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider."
    );
  }

  return context;
}