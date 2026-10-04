import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../services/auth/auth.guard.js";

import {
  createMediaAsset,
  uploadAndCreateMediaAsset,
  findMediaAssetsByProject,
  orchestrateMediaAssembly,
  saveMontage,
  findSavedMontagesByProject,
} from "./media.service.js";

export async function mediaRoutes(
  fastify: FastifyInstance
): Promise<void> {
  // Rota para criação manual de metadados de ativo de mídia vinculado a um projeto
  fastify.post<{
    Params: { projectId: string };
    Body: {
      fileName: string;
      storagePath: string;
      fileType?: string;
      durationSeconds: number;
    };
  }>(
    "/projects/:projectId/media/assets",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { projectId } = request.params;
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
          error: "fileName, storagePath, and durationSeconds are required.",
        });
      }

      try {
        const newAsset = await createMediaAsset(
          request.user.userId,
          projectId,
          fileName.trim(),
          storagePath.trim(),
          fileType?.trim() || "video/mp4",
          durationSeconds
        );

        return reply.status(201).send({
          message: "Media asset created successfully",
          asset: newAsset,
        });
      } catch (error: any) {
        request.log.error(error);
        return reply.status(400).send({
          error: error.message || "Failed to create media asset.",
        });
      }
    }
  );

  // Rota para upload físico de arquivos vinculado a um projeto
  fastify.post<{
    Params: { projectId: string };
  }>(
    "/projects/:projectId/media/upload",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { projectId } = request.params;
      const data = await request.file();

      if (!data) {
        return reply.status(400).send({
          error: "No file uploaded.",
        });
      }

      try {
        const newAsset = await uploadAndCreateMediaAsset(
          request.user.userId,
          projectId,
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
      } catch (error: any) {
        request.log.error(error);
        return reply.status(400).send({
          error: error.message || "Failed to upload and store media file.",
        });
      }
    }
  );

  // Rota para listagem dos ativos de mídia de um projeto
  fastify.get<{
    Params: { projectId: string };
  }>(
    "/projects/:projectId/media/assets",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { projectId } = request.params;

      try {
        const assets = await findMediaAssetsByProject(
          request.user.userId,
          projectId
        );

        return reply.status(200).send({
          assets,
        });
      } catch (error: any) {
        request.log.error(error);
        return reply.status(400).send({
          error: error.message || "Failed to retrieve media assets.",
        });
      }
    }
  );

  // Rota para orquestração em linguagem natural dentro do escopo do projeto
  fastify.post<{
    Params: { projectId: string };
    Body: {
      prompt: string;
      targetDurationSeconds?: number;
    };
  }>(
    "/projects/:projectId/media/orchestrate",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { projectId } = request.params;
      const {
        prompt,
        targetDurationSeconds,
      } = request.body ?? {};

      if (typeof prompt !== "string" || !prompt.trim()) {
        return reply.status(400).send({
          error: "Prompt is required.",
        });
      }

      try {
        const result = await orchestrateMediaAssembly({
          userId: request.user.userId,
          projectId,
          prompt: prompt.trim(),
          targetDurationSeconds,
        });

        return reply.status(200).send({
          message: "Media orchestration completed successfully",
          ...result,
        });
      } catch (error: any) {
        request.log.error(error);
        return reply.status(400).send({
          error: error.message || "Failed to orchestrate media assembly.",
        });
      }
    }
  );

  // Rota para salvar uma montagem gerada em um projeto
  fastify.post<{
    Params: { projectId: string };
    Body: {
      title: string;
      timelineItems: any[];
      orchestrationSummary?: string;
    };
  }>(
    "/projects/:projectId/media/montages",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { projectId } = request.params;
      const { title, timelineItems, orchestrationSummary } = request.body ?? {};

      if (typeof title !== "string" || !title.trim()) {
        return reply.status(400).send({
          error: "Montage title is required.",
        });
      }

      if (!Array.isArray(timelineItems) || timelineItems.length === 0) {
        return reply.status(400).send({
          error: "timelineItems array is required and cannot be empty.",
        });
      }

      try {
        const savedMontage = await saveMontage({
          userId: request.user.userId,
          projectId,
          title: title.trim(),
          timelineItems,
          orchestrationSummary,
        });

        return reply.status(201).send({
          message: "Montage saved successfully",
          montage: savedMontage,
        });
      } catch (error: any) {
        request.log.error(error);
        return reply.status(400).send({
          error: error.message || "Failed to save montage.",
        });
      }
    }
  );

  // Rota para listar as montagens salvas de um projeto
  fastify.get<{
    Params: { projectId: string };
  }>(
    "/projects/:projectId/media/montages",
    {
      preHandler: requireAuth,
    },
    async (request, reply) => {
      const { projectId } = request.params;

      try {
        const montages = await findSavedMontagesByProject(
          request.user.userId,
          projectId
        );

        return reply.status(200).send({
          montages,
        });
      } catch (error: any) {
        request.log.error(error);
        return reply.status(400).send({
          error: error.message || "Failed to retrieve saved montages.",
        });
      }
    }
  );
}