import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import {
  insertMediaAsset,
  findMediaAssetsByUserIdQuery,
  findVideoChunksByTagsQuery,
} from "./media.repository.js";
import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";
import type {
  MediaAsset,
  OrchestrateMediaInput,
  MediaTimelineItem,
} from "./media.types.js";

export async function createMediaAsset(
  userId: string,
  fileName: string,
  storagePath: string,
  fileType: string,
  durationSeconds: number
): Promise<MediaAsset> {
  const row = await insertMediaAsset(
    userId,
    fileName,
    storagePath,
    fileType,
    durationSeconds
  );

  return {
    id: String(row.id),
    userId: String(row.user_id),
    fileName: row.file_name,
    storagePath: row.storage_path,
    fileType: row.file_type,
    durationSeconds: Number(row.duration_seconds),
    createdAt: row.created_at,
  };
}

export async function uploadAndCreateMediaAsset(
  userId: string,
  file: { filename: string; mimetype: string; file: NodeJS.ReadableStream }
): Promise<MediaAsset> {
  const uploadDir = path.resolve(process.cwd(), "uploads");

  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const sanitizedFileName = file.filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  const storedFileName = `${uniqueSuffix}-${sanitizedFileName}`;
  const storagePath = path.join(uploadDir, storedFileName);

  await pipeline(file.file, fs.createWriteStream(storagePath));

  const durationSeconds = 0; // Pode ser ajustado posteriormente caso queira extrair a duração real

  const row = await insertMediaAsset(
    userId,
    file.filename,
    `/uploads/${storedFileName}`,
    file.mimetype,
    durationSeconds
  );

  return {
    id: String(row.id),
    userId: String(row.user_id),
    fileName: row.file_name,
    storagePath: row.storage_path,
    fileType: row.file_type,
    durationSeconds: Number(row.duration_seconds),
    createdAt: row.created_at,
  };
}

export async function findMediaAssetsByUserId(
  userId: string
): Promise<MediaAsset[]> {
  const rows = await findMediaAssetsByUserIdQuery(userId);

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    fileName: row.file_name,
    storagePath: row.storage_path,
    fileType: row.file_type,
    durationSeconds: Number(row.duration_seconds),
    createdAt: row.created_at,
  }));
}

export async function orchestrateMediaAssembly(
  input: OrchestrateMediaInput
): Promise<{ timeline: MediaTimelineItem[]; orchestrationSummary: string }> {
  const prompt = input.prompt.trim();

  if (!prompt) {
    throw new Error("Prompt for media orchestration is required.");
  }

  const orchestrationResult = await runOrchestrator({
    type: "chat",
    input: `Analyze the following video montage request and extract theme tags (such as persecution, mission, dialogue, night, city, neon) separated by commas: "${prompt}"`,
    useRag: false,
  });

  const rawTagsText = orchestrationResult.output || "";
  const extractedTags = rawTagsText
    .toLowerCase()
    .replace(/[^a-z0-9,áéíóúãõç]/g, "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

  const rows = await findVideoChunksByTagsQuery(input.userId, extractedTags);

  const timeline: MediaTimelineItem[] = rows.map((row) => ({
    chunkId: String(row.id),
    storagePath: row.storage_path || "",
    startTime: Number(row.start_time),
    endTime: Number(row.end_time),
    durationSeconds: Number(row.duration_seconds),
    themeTags: row.theme_tags || [],
  }));

  return {
    timeline,
    orchestrationSummary: `Orchestration completed successfully for prompt: "${prompt}". Selected ${timeline.length} video chunks based on tags: [${extractedTags.join(", ")}].`,
  };
}