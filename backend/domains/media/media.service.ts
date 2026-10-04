import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import {
  insertMediaAsset,
  findMediaAssetsByProjectQuery,
  findVideoChunksByProjectAndTagsQuery,
  insertSavedMontageQuery,
  findSavedMontagesByProjectQuery,
  verifyUserProjectOwnership,
} from "./media.repository.js";
import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";
import type {
  MediaAsset,
  OrchestrateMediaInput,
  MediaTimelineItem,
  SavedMontage,
  CreateSavedMontageInput,
} from "./media.types.js";

export async function assertProjectOwnership(userId: string, projectId: string): Promise<void> {
  const isOwner = await verifyUserProjectOwnership(userId, projectId);
  if (!isOwner) {
    throw new Error("Project not found or unauthorized access.");
  }
}

export async function createMediaAsset(
  userId: string,
  projectId: string,
  fileName: string,
  storagePath: string,
  fileType: string,
  durationSeconds: number
): Promise<MediaAsset> {
  await assertProjectOwnership(userId, projectId);

  const row = await insertMediaAsset(
    userId,
    projectId,
    fileName,
    storagePath,
    fileType,
    durationSeconds
  );

  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: String(row.project_id),
    fileName: row.file_name,
    storagePath: row.storage_path,
    fileType: row.file_type,
    durationSeconds: Number(row.duration_seconds),
    createdAt: row.created_at,
  };
}

export async function uploadAndCreateMediaAsset(
  userId: string,
  projectId: string,
  file: { filename: string; mimetype: string; file: NodeJS.ReadableStream }
): Promise<MediaAsset> {
  await assertProjectOwnership(userId, projectId);

  const uploadDir = path.resolve(process.cwd(), "uploads");

  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const sanitizedFileName = file.filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  const storedFileName = `${uniqueSuffix}-${sanitizedFileName}`;
  const storagePath = path.join(uploadDir, storedFileName);

  await pipeline(file.file, fs.createWriteStream(storagePath));

  const durationSeconds = 0; 

  const row = await insertMediaAsset(
    userId,
    projectId,
    file.filename,
    `/uploads/${storedFileName}`,
    file.mimetype,
    durationSeconds
  );

  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: String(row.project_id),
    fileName: row.file_name,
    storagePath: row.storage_path,
    fileType: row.file_type,
    durationSeconds: Number(row.duration_seconds),
    createdAt: row.created_at,
  };
}

export async function findMediaAssetsByProject(
  userId: string,
  projectId: string
): Promise<MediaAsset[]> {
  await assertProjectOwnership(userId, projectId);
  const rows = await findMediaAssetsByProjectQuery(userId, projectId);

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    projectId: String(row.project_id),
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
  await assertProjectOwnership(input.userId, input.projectId);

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

  const rows = await findVideoChunksByProjectAndTagsQuery(input.userId, input.projectId, extractedTags);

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

export async function saveMontage(
  input: CreateSavedMontageInput
): Promise<SavedMontage> {
  await assertProjectOwnership(input.userId, input.projectId);

  const title = input.title.trim();
  if (!title) {
    throw new Error("Montage title is required.");
  }

  if (!input.timelineItems || input.timelineItems.length === 0) {
    throw new Error("Cannot save an empty montage timeline.");
  }

  const row = await insertSavedMontageQuery(
    input.userId,
    input.projectId,
    title,
    input.timelineItems,
    input.orchestrationSummary
  );

  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: String(row.project_id),
    title: row.title,
    timelineItems: row.timeline_items,
    orchestrationSummary: row.orchestration_summary,
    createdAt: row.created_at,
  };
}

export async function findSavedMontagesByProject(
  userId: string,
  projectId: string
): Promise<SavedMontage[]> {
  await assertProjectOwnership(userId, projectId);
  const rows = await findSavedMontagesByProjectQuery(userId, projectId);

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    projectId: String(row.project_id),
    title: row.title,
    timelineItems: row.timeline_items,
    orchestrationSummary: row.orchestration_summary,
    createdAt: row.created_at,
  }));
}