import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";
import { requireActiveSubscription } from "../../services/auth/subscription.guard.js";

import {
  createIdeaService,
  deleteIdeaService,
  generateIdeaService,
  getIdeaById,
  getIdeasByProjectId,
  updateIdeaService,
} from "./idea.service.js";

import type {
  IdeaStatus,
  IdeaType,
} from "./idea.types.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";


import {
  AiUsageBudgetExceededError,
  AiUsageWindowLimitExceededError,
} from "../../services/plans/usage.runtime.js";

interface IdeaParams {
  id: string;
}

interface ProjectParams {
  projectId: string;
}

interface CreateIdeaBody {
  projectId: string;
  researchId?: string | null;
  title: string;
  description: string;
  type?: IdeaType;
}

interface GenerateIdeaBody {
  projectId: string;
  researchId?: string | null;
  prompt: string;
  type?: IdeaType;
}

interface UpdateIdeaBody {
  title?: string;
  description?: string;
  type?: IdeaType;
  status?: IdeaStatus;
}

export async function ideaRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.post<{ Body: CreateIdeaBody }>(
    "/ideas",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const projectId = request.body?.projectId;
      const researchId = request.body?.researchId;
      const title = request.body?.title;
      const description = request.body?.description;
      const type = request.body?.type;

      if (
        typeof projectId !== "string" ||
        !projectId.trim() ||
        typeof title !== "string" ||
        !title.trim() ||
        typeof description !== "string" ||
        !description.trim()
      ) {
        return reply.status(400).send({
          error:
            "projectId, title and description are required.",
        });
      }

      if (
        researchId !== undefined &&
        researchId !== null &&
        (
          typeof researchId !== "string" ||
          !researchId.trim()
        )
      ) {
        return reply.status(400).send({
          error: "researchId must be a valid string.",
        });
      }

      try {
        const idea = await createIdeaService({
          userId: request.user.userId,
          projectId: projectId.trim(),
          researchId:
            typeof researchId === "string"
              ? researchId.trim()
              : researchId,
          title: title.trim(),
          description: description.trim(),
          type,
        });

        return reply.status(201).send(idea);
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message ===
          "Project or research not found or not owned by user."
        ) {
          return reply.status(404).send({
            error: "Project or research not found.",
          });
        }

        return reply.status(500).send({
          error: "Failed to create idea.",
        });
      }
    }
  );

  fastify.post<{ Body: GenerateIdeaBody }>(
    "/ideas/generate",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const projectId = request.body?.projectId;
      const researchId = request.body?.researchId;
      const prompt = request.body?.prompt;
      const type = request.body?.type;

      if (
        typeof projectId !== "string" ||
        !projectId.trim() ||
        typeof prompt !== "string" ||
        !prompt.trim()
      ) {
        return reply.status(400).send({
          error: "projectId and prompt are required.",
        });
      }

      if (
        researchId !== undefined &&
        researchId !== null &&
        (
          typeof researchId !== "string" ||
          !researchId.trim()
        )
      ) {
        return reply.status(400).send({
          error: "researchId must be a valid string.",
        });
      }

      try {
        const idea = await generateIdeaService({
          userId: request.user.userId,
          projectId: projectId.trim(),
          researchId:
            typeof researchId === "string"
              ? researchId.trim()
              : researchId,
          prompt: prompt.trim(),
          type,
        });

        return reply.status(201).send(idea);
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
            error.message === "Research not found." ||
            error.message ===
            "Project or research not found or not owned by user."
          ) {
            return reply.status(404).send({
              error: "Project or research not found.",
            });
          }

          if (
            error.message ===
            "Research does not belong to this project."
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Selected research is not completed."
          ) {
            return reply.status(409).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error: "Failed to generate idea.",
        });
      }
    }
  );

  fastify.get<{ Params: IdeaParams }>(
    "/ideas/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const idea = await getIdeaById(
          request.params.id,
          request.user.userId
        );

        if (!idea) {
          return reply.status(404).send({
            error: "Idea not found.",
          });
        }

        return reply.status(200).send(idea);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve idea.",
        });
      }
    }
  );

  fastify.get<{ Params: ProjectParams }>(
    "/projects/:projectId/ideas",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const ideas = await getIdeasByProjectId(
          request.params.projectId,
          request.user.userId
        );

        return reply.status(200).send(ideas);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve project ideas.",
        });
      }
    }
  );

  fastify.patch<{
    Params: IdeaParams;
    Body: UpdateIdeaBody;
  }>(
    "/ideas/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const idea = await updateIdeaService({
          id: request.params.id,
          userId: request.user.userId,
          title: request.body.title,
          description: request.body.description,
          type: request.body.type,
          status: request.body.status,
        });

        return reply.status(200).send(idea);
      } catch (error) {
        request.log.error(error);

        if (error instanceof Error) {
          if (
            error.message ===
            "Idea title cannot be empty." ||
            error.message ===
            "Idea description cannot be empty."
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (error.message === "Idea not found.") {
            return reply.status(404).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error: "Failed to update idea.",
        });
      }
    }
  );

  fastify.delete<{ Params: IdeaParams }>(
    "/ideas/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        await deleteIdeaService(
          request.params.id,
          request.user.userId
        );

        return reply.status(204).send();
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message === "Idea not found."
        ) {
          return reply.status(404).send({
            error: error.message,
          });
        }

        return reply.status(500).send({
          error: "Failed to delete idea.",
        });
      }
    }
  );
}