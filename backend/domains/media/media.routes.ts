import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";

import {
  createMediaAsset,
  uploadAndCreateMediaAsset,
  findMediaAssetsByUserId,
  orchestrateMediaAssembly,
} from "./media.service.js";

import type {
  CreateMediaAssetInput,
  OrchestrateMediaInput,
} from "./media.types.js";

export async function mediaRoutes(
  fastify: FastifyInstance
): Promise<void> {
  // Rota para criação manual de metadados de ativo de mídia
  fastify.post<{
    Body: Omit<CreateMediaAssetInput, "userId">;
  }>(
    "/media/assets",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const {
        fileName,
        storagePath,
        fileType,
        durationSeconds,
      } = request.body ?? {};

      if (
        typeof fileName !== "string" ||
        !fileName.trim() ||
        typeof storagePath !== "string" ||
        !storagePath.trim() ||
        typeof durationSeconds !== "number"
      ) {
        return reply.status(400).send({
          error:
            "fileName, storagePath, and durationSeconds are required.",
        });
      }

      try {
        const newAsset = await createMediaAsset(
          request.user.userId,
          fileName.trim(),
          storagePath.trim(),
          fileType?.trim() || "video/mp4",
          durationSeconds
        );

        return reply.status(201).send({
          message:
            "Media asset created successfully",
          asset: newAsset,
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to create media asset.",
        });
      }
    }
  );

  // Nova rota para upload físico de arquivos e cadastro do ativo
  fastify.post(
    "/media/upload",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const data = await request.file();

      if (!data) {
        return reply.status(400).send({
          error: "No file uploaded.",
        });
      }

      try {
        const newAsset = await uploadAndCreateMediaAsset(
          request.user.userId,
          {
            filename: data.filename,
            mimetype: data.mimetype,
            file: data.file,
          }
        );

        return reply.status(201).send({
          message: "File uploaded and media asset created successfully",
          asset: newAsset,
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to upload and store media file.",
        });
      }
    }
  );

  // Rota para listagem dos ativos do usuário
  fastify.get(
    "/media/assets",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      try {
        const assets = await findMediaAssetsByUserId(
          request.user.userId
        );

        return reply.status(200).send({
          assets,
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error:
            "Failed to retrieve media assets.",
        });
      }
    }
  );

  // Rota para orquestração em linguagem natural
  fastify.post<{
    Body: Omit<OrchestrateMediaInput, "userId">;
  }>(
    "/media/orchestrate",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const {
        prompt,
        targetDurationSeconds,
      } = request.body ?? {};

      if (
        typeof prompt !== "string" ||
        !prompt.trim()
      ) {
        return reply.status(400).send({
          error: "Prompt is required.",
        });
      }

      try {
        const result = await orchestrateMediaAssembly({
          userId: request.user.userId,
          prompt: prompt.trim(),
          targetDurationSeconds,
        });

        return reply.status(200).send({
          message:
            "Media orchestration completed successfully",
          ...result,
        });
      } catch (error) {
        request.log.error(error);

        return reply.status(500).send({
          error: "Failed to orchestrate media assembly.",
        });
      }
    }
  );
}