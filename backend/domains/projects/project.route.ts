import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";
import { requireActiveSubscription } from "../../services/auth/subscription.guard.js";

import {
  createProjectService,
  deleteProjectService,
  getAllProjects,
  getProjectById,
  updateProjectService,
} from "./project.service.js";

interface CreateProjectBody {
  name: string;
}

interface UpdateProjectBody {
  name: string;
}

interface ProjectParams {
  id: string;
}

export async function projectRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.post<{ Body: CreateProjectBody }>(
    "/projects",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const name = request.body?.name;

      if (
        typeof name !== "string" ||
        !name.trim()
      ) {
        return reply.status(400).send({
          error: "Project name is required.",
        });
      }

      try {
        const project = await createProjectService({
          userId: request.user.userId,
          name: name.trim(),
        });

        return reply.status(201).send(project);
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message === "Project name is required."
        ) {
          return reply.status(400).send({
            error: error.message,
          });
        }

        return reply.status(500).send({
          error: "Failed to create project.",
        });
      }
    }
  );

  fastify.get(
    "/projects",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const projects = await getAllProjects(
          request.user.userId
        );

        return reply.status(200).send(projects);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve projects.",
        });
      }
    }
  );

  fastify.get<{ Params: ProjectParams }>(
    "/projects/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const project = await getProjectById(
          request.params.id,
          request.user.userId
        );

        if (!project) {
          return reply.status(404).send({
            error: "Project not found.",
          });
        }

        return reply.status(200).send(project);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve project.",
        });
      }
    }
  );

  fastify.patch<{
    Params: ProjectParams;
    Body: UpdateProjectBody;
  }>(
    "/projects/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const name = request.body?.name;

      if (
        typeof name !== "string" ||
        !name.trim()
      ) {
        return reply.status(400).send({
          error: "Project name is required.",
        });
      }

      try {
        const project = await updateProjectService({
          id: request.params.id,
          userId: request.user.userId,
          name: name.trim(),
        });

        return reply.status(200).send(project);
      } catch (error) {
        request.log.error(error);

        if (error instanceof Error) {
          if (
            error.message ===
            "Project name is required."
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (
            error.message.startsWith(
              "Project not found:"
            )
          ) {
            return reply.status(404).send({
              error: "Project not found.",
            });
          }
        }

        return reply.status(500).send({
          error: "Failed to update project.",
        });
      }
    }
  );

  fastify.delete<{ Params: ProjectParams }>(
    "/projects/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        await deleteProjectService(
          request.params.id,
          request.user.userId
        );

        return reply.status(204).send();
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message.startsWith(
            "Project not found:"
          )
        ) {
          return reply.status(404).send({
            error: "Project not found.",
          });
        }

        return reply.status(500).send({
          error: "Failed to delete project.",
        });
      }
    }
  );
}