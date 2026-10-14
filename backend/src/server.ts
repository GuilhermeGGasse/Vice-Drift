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
//import { mediaRoutes } from "../media/media.routes.js";

export function buildServer() {
  const fastify = Fastify({
    logger: true,
  });

  fastify.register(cors, {
    origin: [
      "http://localhost:3000",
      "https://overflowing-fulfillment-production-d48b.up.railway.app",
    ],
    methods: [
      "GET",
      "POST",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],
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
  //fastify.register(mediaRoutes); // Agora o multipart já está ativo quando mediaRoutes for lida

  return fastify;
}