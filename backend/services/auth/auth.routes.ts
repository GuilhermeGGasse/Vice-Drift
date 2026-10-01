import type { FastifyInstance } from "fastify";

import { requireAuth } from "./auth.guard.js";

import {
  getAuthUserById,
  loginUser,
  registerUser,
} from "./auth.service.js";

interface RegisterBody {
  email: string;
  password: string;
  name?: string;
}

interface LoginBody {
  email: string;
  password: string;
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
      try {
        const user = await registerUser({
          email: email.trim(),
          password,
          name:
            typeof name === "string"
              ? name.trim()
              : undefined,
        });

        const token = fastify.jwt.sign({
          userId: user.id,
          email: user.email,
          planType: 'free', // ou o valor real obtido do banco
        });

        return reply.status(201).send({
          user,
          token,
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
        request.log.error(error);

        return reply.status(401).send({
          error:
            "Invalid email or password.",
        });
      }
    }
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