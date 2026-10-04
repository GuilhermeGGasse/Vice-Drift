export interface MediaAsset {
  id: string;
  userId: string;
  projectId: string;
  fileName: string;
  storagePath: string;
  fileType: string;
  durationSeconds: number;
  createdAt: Date;
}

export interface VideoChunk {
  id: string;
  assetId: string;
  userId: string;
  chunkIndex: number;
  startTime: number;
  endTime: number;
  durationSeconds: number;
  themeTags: string[];
}

export interface OrchestrateMediaInput {
  userId: string;
  projectId: string;
  prompt: string;
  targetDurationSeconds?: number;
}

export interface MediaTimelineItem {
  chunkId: string;
  storagePath: string;
  startTime: number;
  endTime: number;
  durationSeconds: number;
  themeTags: string[];
}

export interface CreateMediaAssetInput {
  userId: string;
  projectId: string;
  fileName: string;
  storagePath: string;
  fileType: string;
  durationSeconds: number;
}

export interface SavedMontage {
  id: string;
  userId: string;
  projectId: string;
  title: string;
  timelineItems: MediaTimelineItem[];
  orchestrationSummary: string | null;
  createdAt: Date;
}

export interface CreateSavedMontageInput {
  userId: string;
  projectId: string;
  title: string;
  timelineItems: MediaTimelineItem[];
  orchestrationSummary?: string;
}