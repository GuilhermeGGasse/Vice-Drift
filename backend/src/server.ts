// server.ts

import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart"; // <- Importe o multipart no topo

import { env } from "./config/env.js";

import { researchRoutes } from "../domains/researchs/research.routes.js";
import { projectRoutes } from "../domains/projects/project.route.js";
import { ideaRoutes } from "../domains/ideas/idea.routes.js";
import { screenplayRoutes } from "../domains/screenplays/screenplay.routes.js";
import { authRoutes } from "../services/auth/auth.routes.js";

import { activityRoutes } from "../domains/activity/activity.routes.js";
import { chatRoutes } from "../domains/chat/chat.routes.js";
import { stripeRoutes } from "./services/stripe/stripe.routes.js";
import { stripeWebhookRoutes } from "./services/stripe/stripe.webhook.routes.js";

export function buildServer() {
  const fastify = Fastify({
    logger: true,
  });

  fastify.register(cors, {
    origin: (origin, callback) => {
      const allowedOrigins = [
        "http://localhost:3000",
        "https://overflowing-fulfillment-production-d48b.up.railway.app",
        "https://app.vicedrift.com",
      ];

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Origin not allowed by CORS"), false);
      }
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  fastify.register(jwt, {
    secret: env.JWT_SECRET,
  });

  // 1. Registre o multipart ANTES das rotas que o utilizam
  fastify.register(fastifyMultipart, {
    limits: {
      fileSize: 100 * 1024 * 1024, // Limite de 100MB
    },
  });

  // 2. Demais rotas e serviços
  fastify.register(authRoutes);
  fastify.register(projectRoutes);
  fastify.register(researchRoutes);
  fastify.register(ideaRoutes);
  fastify.register(screenplayRoutes);
  fastify.register(activityRoutes);
  fastify.register(chatRoutes);
  fastify.register(stripeRoutes);
  fastify.register(stripeWebhookRoutes);

  return fastify;
}