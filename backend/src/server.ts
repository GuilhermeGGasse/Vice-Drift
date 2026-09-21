// server.ts

import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";

import { env } from "./config/env.js";

import { researchRoutes } from "../domains/researchs/research.routes.js";
import { projectRoutes } from "../domains/projects/project.route.js";
import { ideaRoutes } from "../domains/ideas/idea.routes.js";
import { screenplayRoutes } from "../domains/screenplays/screenplay.routes.js";
import { authRoutes } from "../services/auth/auth.routes.js";

import { activityRoutes } from "../domains/activity/activity.routes.js";
import { chatRoutes } from "../domains/chat/chat.routes.js";

export function buildServer() {
  const fastify = Fastify({
    logger: true,
  });

  fastify.register(cors, {
    origin: "http://localhost:3000",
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

  fastify.register(authRoutes);

  fastify.register(projectRoutes);
  fastify.register(researchRoutes);
  fastify.register(ideaRoutes);
  fastify.register(screenplayRoutes);
  fastify.register(activityRoutes);
  fastify.register(chatRoutes);
  
  return fastify;
}