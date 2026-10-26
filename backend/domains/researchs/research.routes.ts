import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";
import { requireActiveSubscription } from "../../services/auth/subscription.guard.js";

import {
  createAndProcessResearch,
  deleteResearchById,
  getResearchById,
  getResearchByProjectId,
} from "./research.service.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";

import {
  AiUsageBudgetExceededError,
  AiUsageWindowLimitExceededError,
} from "../../services/plans/usage.runtime.js";

interface CreateResearchBody {
  projectId: string;
  query: string;
}

interface ResearchParams {
  id: string;
}

export async function researchRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.get<{
    Params: { projectId: string };
  }>(
    "/projects/:projectId/research",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const research =
          await getResearchByProjectId(
            request.params.projectId,
            request.user.userId
          );

        return reply
          .status(200)
          .send(research);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error:
            "Failed to retrieve project research.",
        });
      }
    }
  );

  fastify.post<{
    Body: CreateResearchBody;
  }>(
    "/research",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const projectId =
        request.body?.projectId;

      const query =
        request.body?.query;

      if (
        typeof projectId !== "string" ||
        !projectId.trim() ||
        typeof query !== "string" ||
        !query.trim()
      ) {
        return reply.status(400).send({
          error:
            "projectId and query are required.",
        });
      }

      try {
        const research =
          await createAndProcessResearch({
            userId:
              request.user.userId,

            projectId:
              projectId.trim(),

            query:
              query.trim(),
          });

        return reply
          .status(201)
          .send(research);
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
            error.message.startsWith(
              "Project not found or not owned by user:"
            )
          ) {
            return reply.status(404).send({
              error:
                "Project not found.",
            });
          }
        }

        return reply.status(500).send({
          error:
            "Failed to create and process research.",
        });
      }
    }
  );

  fastify.get<{
    Params: ResearchParams;
  }>(
    "/research/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const { id } =
        request.params;

      try {
        const research =
          await getResearchById(
            id,
            request.user.userId
          );

        if (!research) {
          return reply.status(404).send({
            error:
              "Research not found.",
          });
        }

        return reply
          .status(200)
          .send(research);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error:
            "Failed to retrieve research.",
        });
      }
    }
  );

  fastify.delete<{
    Params: ResearchParams;
  }>(
    "/research/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const { id } =
        request.params;

      try {
        await deleteResearchById(
          id,
          request.user.userId
        );

        return reply
          .status(204)
          .send();
      } catch (error) {
        request.log.error(error);

        if (error instanceof Error) {
          if (
            error.message ===
            "Research not found."
          ) {
            return reply.status(404).send({
              error:
                error.message,
            });
          }

          if (
            error.message ===
            "Research cannot be deleted because it has linked ideas."
          ) {
            return reply.status(409).send({
              error:
                error.message,
            });
          }
        }

        return reply.status(500).send({
          error:
            "Failed to delete research.",
        });
      }
    }
  );
}