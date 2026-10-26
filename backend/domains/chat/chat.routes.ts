import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";
import { requireActiveSubscription } from "../../services/auth/subscription.guard.js";

import {
  chatService,
  deleteFreeChatConversation,
  getChatConversationMessages,
  getChatConversations,
  renameChatConversation,
} from "./chat.service.js";

import {
  AmbiguousDomainError,
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";

import {
  AiUsageBudgetExceededError,
  AiUsageWindowLimitExceededError,
} from "../../services/plans/usage.runtime.js";

import type {
  ChatRequest,
} from "./chat.types.js";

export async function chatRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.post<{ Body: ChatRequest }>(
    "/chat",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const message = request.body?.message;

      const conversationId =
        request.body?.conversationId;

      const projectId =
        request.body?.projectId;

      if (
        typeof message !== "string" ||
        !message.trim()
      ) {
        return reply.status(400).send({
          error: "Message is required.",
        });
      }

      if (
        conversationId !== undefined &&
        (
          typeof conversationId !== "string" ||
          !conversationId.trim()
        )
      ) {
        return reply.status(400).send({
          error:
            "conversationId must be a valid string.",
        });
      }

      if (
        projectId !== undefined &&
        (
          typeof projectId !== "string" ||
          !projectId.trim()
        )
      ) {
        return reply.status(400).send({
          error:
            "projectId must be a valid string.",
        });
      }

      try {
        const result = await chatService({
          userId:
            request.user.userId,

          message,

          conversationId:
            typeof conversationId === "string"
              ? conversationId.trim()
              : undefined,

          projectId:
            typeof projectId === "string"
              ? projectId.trim()
              : undefined,
        });

        return reply
          .status(200)
          .send(result);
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
            error.message ===
            "Message is required." ||
            error.message.includes(
              "maximum length"
            )
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Conversation project cannot be changed."
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Chat conversation not found."
          ) {
            return reply.status(404).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Project not found."
          ) {
            return reply.status(404).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error:
            "Failed to process chat message.",
        });
      }
    }
  );

  fastify.get(
    "/chat/conversations",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const conversations =
          await getChatConversations(
            request.user.userId
          );

        return reply
          .status(200)
          .send(conversations);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error:
            "Failed to retrieve chat conversations.",
        });
      }
    }
  );

  fastify.get<{
    Params: {
      id: string;
    };
  }>(
    "/chat/conversations/:id/messages",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const messages =
          await getChatConversationMessages(
            request.params.id,
            request.user.userId
          );

        return reply
          .status(200)
          .send(messages);
      } catch (error) {
        request.log.error(error);

        if (
          error instanceof Error &&
          error.message ===
          "Chat conversation not found."
        ) {
          return reply.status(404).send({
            error: error.message,
          });
        }

        return reply.status(500).send({
          error:
            "Failed to retrieve chat conversation messages.",
        });
      }
    }
  );
  fastify.patch<{
    Params: {
      id: string;
    };
    Body: {
      title: string;
    };
  }>(
    "/chat/conversations/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const { id } = request.params;
      const title = request.body?.title;

      if (
        typeof title !== "string" ||
        !title.trim()
      ) {
        return reply.status(400).send({
          error: "Chat title is required.",
        });
      }

      try {
        const conversation =
          await renameChatConversation(
            id,
            request.user.userId,
            title
          );

        return reply
          .status(200)
          .send(conversation);
      } catch (error) {
        request.log.error(error);

        if (error instanceof Error) {
          if (
            error.message ===
            "Chat conversation not found."
          ) {
            return reply.status(404).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Project chat conversations cannot be renamed."
          ) {
            return reply.status(409).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Chat title is required." ||
            error.message.includes(
              "maximum length"
            )
          ) {
            return reply.status(400).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error:
            "Failed to rename chat conversation.",
        });
      }
    }
  );
  fastify.delete<{
    Params: {
      id: string;
    };
  }>(
    "/chat/conversations/:id",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      const { id } = request.params;

      try {
        await deleteFreeChatConversation(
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
            "Chat conversation not found."
          ) {
            return reply.status(404).send({
              error: error.message,
            });
          }

          if (
            error.message ===
            "Project chat conversations cannot be deleted."
          ) {
            return reply.status(409).send({
              error: error.message,
            });
          }
        }

        return reply.status(500).send({
          error:
            "Failed to delete chat conversation.",
        });
      }
    }
  );
}