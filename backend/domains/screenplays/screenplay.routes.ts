import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";
import { requireActiveSubscription } from "../../services/auth/subscription.guard.js";

import {
  createScreenplayService,
  deleteScreenplayService,
  generateScreenplayService,
  getScreenplayById,
  getScreenplaysByProjectId,
  updateScreenplayService,
} from "./screenplay.service.js";

import type {
  ScreenplayStatus,
} from "./screenplay.types.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";

import {
  AiUsageBudgetExceededError,
  AiUsageWindowLimitExceededError,
} from "../../services/plans/usage.runtime.js";

interface ScreenplayParams {
  id: string;
}

interface ProjectParams {
  projectId: string;
}

interface CreateScreenplayBody {
  projectId: string;
  ideaId?: string | null;
  title: string;
  content: string;
}

interface GenerateScreenplayBody {
  projectId: string;
  ideaId?: string | null;
  prompt: string;
}

interface UpdateScreenplayBody {
  title?: string;
  content?: string;
  status?: ScreenplayStatus;
}

export async function screenplayRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.post<{ Body: CreateScreenplayBody }>(
    "/screenplays",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const projectId = request.body?.projectId;
      const ideaId = request.body?.ideaId;
      const title = request.body?.title;
      const content = request.body?.content;

      if (
        typeof projectId !== "string" ||
        !projectId.trim() ||
        typeof title !== "string" ||
        !title.trim() ||
        typeof content !== "string" ||
        !content.trim()
      ) {
        return reply.status(400).send({
          error:
            "projectId, title and content are required.",
        });
      }

      if (
        ideaId !== undefined &&
        ideaId !== null &&
        (
          typeof ideaId !== "string" ||
          !ideaId.trim()
        )
      ) {
        return reply.status(400).send({
          error: "ideaId must be a valid string.",
        });
      }

      try {
        const screenplay =
          await createScreenplayService({
            userId: request.user.userId,
            projectId: projectId.trim(),
            ideaId:
              typeof ideaId === "string"
                ? ideaId.trim()
                : ideaId,
            title: title.trim(),
            content: content.trim(),
          });

        return reply.status(201).send(screenplay);
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message ===
          "Project or idea not found or not owned by user."
        ) {
          return reply.status(404).send({
            error: "Project or idea not found.",
          });
        }

        return reply.status(500).send({
          error: "Failed to create screenplay.",
        });
      }
    }
  );

  fastify.post<{ Body: GenerateScreenplayBody }>(
    "/screenplays/generate",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const projectId = request.body?.projectId;
      const ideaId = request.body?.ideaId;
      const prompt = request.body?.prompt;

      if (
        typeof projectId !== "string" ||
        !projectId.trim() ||
        typeof prompt !== "string" ||
        !prompt.trim()
      ) {
        return reply.status(400).send({
          error:
            "projectId and prompt are required.",
        });
      }

      if (
        ideaId !== undefined &&
        ideaId !== null &&
        (
          typeof ideaId !== "string" ||
          !ideaId.trim()
        )
      ) {
        return reply.status(400).send({
          error: "ideaId must be a valid string.",
        });
      }

      try {
        const screenplay =
          await generateScreenplayService({
            userId: request.user.userId,
            projectId: projectId.trim(),
            ideaId:
              typeof ideaId === "string"
                ? ideaId.trim()
                : ideaId,
            prompt: prompt.trim(),
          });

        return reply.status(201).send(screenplay);
      } catch (error) {
        request.log.error(error);

        if (error instanceof AiUsageWindowLimitExceededError) {
          return reply.status(429).send({
            code: error.code,
            error: "AI usage limit reached for the last six hours. Please try again later.",
          });
        }

        if (error instanceof AiUsageBudgetExceededError) {
          return reply.status(429).send({
            code: error.code,
            error: "Monthly AI usage budget exceeded.",
          });
        }

        if (
          error instanceof OutOfDomainError ||
          error instanceof AmbiguousDomainError
        ) {
          return reply.status(400).send({
            error: error.message,
          });
        }

        if (error instanceof Error) {
          if (
            error.message.startsWith(
              "Invalid orchestrator input:"
            )
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (
            error.message === "Idea not found." ||
            error.message ===
            "Project or idea not found or not owned by user."
          ) {
            return reply.status(404).send({
              error: "Project or idea not found.",
            });
          }

          if (
            error.message ===
            "Idea does not belong to this project."
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error: "Failed to generate screenplay.",
        });
      }
    }
  );

  fastify.get<{ Params: ScreenplayParams }>(
    "/screenplays/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const screenplay =
          await getScreenplayById(
            request.params.id,
            request.user.userId
          );

        if (!screenplay) {
          return reply.status(404).send({
            error: "Screenplay not found.",
          });
        }

        return reply
          .status(200)
          .send(screenplay);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve screenplay.",
        });
      }
    }
  );

  fastify.get<{ Params: ProjectParams }>(
    "/projects/:projectId/screenplays",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const screenplays =
          await getScreenplaysByProjectId(
            request.params.projectId,
            request.user.userId
          );

        return reply
          .status(200)
          .send(screenplays);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error:
            "Failed to retrieve project screenplays.",
        });
      }
    }
  );

  fastify.patch<{
    Params: ScreenplayParams;
    Body: UpdateScreenplayBody;
  }>(
    "/screenplays/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const {
        title,
        content,
        status,
      } = request.body ?? {};

      if (
        title !== undefined &&
        typeof title !== "string"
      ) {
        return reply.status(400).send({
          error: "title must be a string.",
        });
      }

      if (
        content !== undefined &&
        typeof content !== "string"
      ) {
        return reply.status(400).send({
          error: "content must be a string.",
        });
      }
      try {
        const screenplay =
          await updateScreenplayService({
            id: request.params.id,
            userId: request.user.userId,
            title,
            content,
            status,
          });

        return reply
          .status(200)
          .send(screenplay);
      } catch (error) {
        request.log.error(error);

        if (error instanceof Error) {
          if (
            error.message ===
            "Screenplay title cannot be empty." ||
            error.message ===
            "Screenplay content cannot be empty."
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Screenplay not found."
          ) {
            return reply.status(404).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error: "Failed to update screenplay.",
        });
      }
    }
  );

  fastify.delete<{ Params: ScreenplayParams }>(
    "/screenplays/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        await deleteScreenplayService(
          request.params.id,
          request.user.userId
        );

        return reply.status(204).send();
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message ===
          "Screenplay not found."
        ) {
          return reply.status(404).send({
            error: error.message,
          });
        }

        return reply.status(500).send({
          error: "Failed to delete screenplay.",
        });
      }
    }
  );
}