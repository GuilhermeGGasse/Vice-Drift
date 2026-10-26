import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";
import { requireActiveSubscription } from "../../services/auth/subscription.guard.js";

import { getRecentActivity } from "./activity.service.js";

export async function activityRoutes(
  fastify: FastifyInstance
): Promise<void> {
  fastify.get(
    "/activity/recent",
    {
      preHandler: [requireAuth, requireActiveSubscription],
    },
    async (request, reply) => {
      try {
        const activity =
          await getRecentActivity(
            request.user.userId
          );

        return reply
          .status(200)
          .send(activity);
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to retrieve recent activity.",
        });
      }
    }
  );
}