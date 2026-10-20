// src/types/auth.ts

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
  plan?: "starter" | "pro";
}

export interface LoginResponse {
  user: AuthUser;
  token: string;
}

export interface RegisterResponse {
  user: AuthUser;
  token: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface ResetPasswordResponse {
  message: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface VerifyEmailInput {
  token: string;
}

export interface VerifyEmailResponse {
  message: string;
}