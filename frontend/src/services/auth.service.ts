import { apiRequest } from "./api";

import type {
  AuthUser,
  LoginInput,
  LoginResponse,
} from "@/types/auth";

export async function login(
  input: LoginInput
): Promise<LoginResponse> {
  return apiRequest<LoginResponse>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export async function getCurrentUser(): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/me");
}