import type { FastifyInstance } from "fastify";

import { requireAuth } from "./auth.guard.js";

import {
  getAuthUserById,
  loginUser,
  registerUser,
} from "./auth.service.js";

import {
  requestPasswordReset,
  resetPassword,
} from "./password-reset.service.js";

import {
  resendEmailVerification,
  sendEmailVerification,
  verifyEmail,
} from "./email-verification.service.js";

interface RegisterBody {
  email: string;
  password: string;
  name?: string;
  plan?: "starter" | "pro";
}

interface LoginBody {
  email: string;
  password: string;
}

interface ForgotPasswordBody {
  email: string;
}

interface ResetPasswordBody {
  token: string;
  newPassword: string;
}

export async function authRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.post<{ Body: RegisterBody }>(
    "/auth/register",
    async (request, reply) => {
      const email = request.body?.email;
      const password = request.body?.password;
      const name = request.body?.name;
      const plan = request.body?.plan;

      if (
        typeof email !== "string" ||
        !email.trim() ||
        typeof password !== "string" ||
        !password
      ) {
        return reply.status(400).send({
          error: "Email and password are required.",
        });
      }

      if (
        name !== undefined &&
        typeof name !== "string"
      ) {
        return reply.status(400).send({
          error: "Name must be a string.",
        });
      }
      if (
        plan !== undefined &&
        plan !== "starter" &&
        plan !== "pro"
      ) {
        return reply.status(400).send({
          error: "Plan must be either starter or pro.",
        });
      }

      try {
        const user = await registerUser({
          email: email.trim(),
          password,
          name:
            typeof name === "string"
              ? name.trim()
              : undefined,
        });

        await sendEmailVerification(user, plan);

        return reply.status(201).send({
          message: "Registration successful. Please check your email to verify your account.",
          user,
          emailVerificationRequired: true,
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(400).send({
          error:
            error instanceof Error
              ? error.message
              : "Failed to register user.",
        });
      }
    }
  );

  fastify.post<{ Body: LoginBody }>(
    "/auth/login",
    async (request, reply) => {
      const email = request.body?.email;
      const password = request.body?.password;

      if (
        typeof email !== "string" ||
        !email.trim() ||
        typeof password !== "string" ||
        !password
      ) {
        return reply.status(400).send({
          error: "Email and password are required.",
        });
      }
      try {
        const user = await loginUser({
          email: email.trim(),
          password,
        });

        const token = fastify.jwt.sign({
          userId: user.id,
          email: user.email,
          planType: 'free', // ou o valor real obtido do banco
        });

        return reply.status(200).send({
          user,
          token,
        });
      } catch (error) {
        if (error instanceof Error && error.message === "EMAIL_NOT_VERIFIED") {
          return reply.status(403).send({
            error: "Email verification required.",
            code: "EMAIL_NOT_VERIFIED",
          });
        }

        if (
          error instanceof Error &&
          error.message === "SUBSCRIPTION_REQUIRED"
        ) {
          return reply.status(403).send({
            error: "An active subscription is required to access ViceDrift.",
            code: "SUBSCRIPTION_REQUIRED",
          });
        }

        request.log.error(error);

        return reply.status(401).send({
          error: "Invalid email or password.",
        });
      }
    }
  );


  fastify.post<{ Body: ForgotPasswordBody }>(
    "/auth/forgot-password",
    async (request, reply) => {
      const email = request.body?.email;

      if (typeof email !== "string" || !email.trim()) {
        return reply.status(400).send({
          error: "Email is required.",
        });
      }

      try {
        await requestPasswordReset(email);

        return reply.status(200).send({
          message:
            "If an account exists for this email, password reset instructions will be sent.",
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to request password reset.",
        });
      }
    },
  );

  fastify.post<{ Body: ResetPasswordBody }>(
    "/auth/reset-password",
    async (request, reply) => {
      const token = request.body?.token;
      const newPassword = request.body?.newPassword;

      if (
        typeof token !== "string" ||
        !token.trim() ||
        typeof newPassword !== "string" ||
        !newPassword
      ) {
        return reply.status(400).send({
          error: "Token and new password are required.",
        });
      }

      if (newPassword.length < 8) {
        return reply.status(400).send({
          error: "Password must have at least 8 characters.",
        });
      }

      try {
        const success = await resetPassword(token, newPassword);

        if (!success) {
          return reply.status(400).send({
            error: "Invalid or expired password reset token.",
          });
        }

        return reply.status(200).send({
          message: "Password has been reset successfully.",
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to reset password.",
        });
      }
    },
  );

  interface VerifyEmailBody {
    token: string;
  }

  fastify.post<{ Body: VerifyEmailBody }>(
    "/auth/verify-email",
    async (request, reply) => {
      const token = request.body?.token;

      if (typeof token !== "string" || !token.trim()) {
        return reply.status(400).send({
          error: "Verification token is required.",
        });
      }

      try {
        const verified = await verifyEmail(token);

        if (!verified) {
          return reply.status(400).send({
            error: "Invalid, expired, or already used verification token.",
          });
        }

        return reply.status(200).send({
          message: "Email verified successfully. You can now log in.",
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to verify email.",
        });
      }
    },
  );


  interface ResendVerificationBody {
    email: string;
  }

  fastify.post<{ Body: ResendVerificationBody }>(
    "/auth/resend-verification",
    async (request, reply) => {
      const email = request.body?.email;

      if (typeof email !== "string" || !email.trim()) {
        return reply.status(400).send({
          error: "Email is required.",
        });
      }

      try {
        await resendEmailVerification(email);

        return reply.status(200).send({
          message:
            "If an unverified account exists for this email, verification instructions will be sent.",
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to request email verification.",
        });
      }
    },
  );

  fastify.get(
    "/auth/me",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      try {
        const user = await getAuthUserById(
          request.user.userId
        );

        if (!user) {
          return reply.status(404).send({
            error: "User not found.",
          });
        }

        return reply.status(200).send(user);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve user.",
        });
      }
    }
  );
}