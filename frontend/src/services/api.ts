import {
  getToken,
  removeToken,
} from "@/utils/auth-storage";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL;

export async function apiRequest<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const headers = new Headers(options?.headers);

  if (options?.body) {
    headers.set(
      "Content-Type",
      "application/json"
    );
  }

  const token = getToken();

  if (token) {
    headers.set(
      "Authorization",
      `Bearer ${token}`
    );
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const isLoginRequest = path === "/auth/login";

  if (
    response.status === 401 &&
    !isLoginRequest
  ) {
    removeToken();

    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }

    throw new Error("Session expired.");
  }

  if (!response.ok) {
    let message = "API request failed.";

    try {
      const data = await response.json();

      if (data?.error) {
        message = data.error;
      }
    } catch {
      // Mantém a mensagem padrão.
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}