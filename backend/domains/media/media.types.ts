export interface MediaAsset {
  id: string;
  userId: string;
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
  fileName: string;
  storagePath: string;
  fileType: string;
  durationSeconds: number;
}