/*
import { apiRequest } from "./api";
import { getToken } from "@/utils/auth-storage";

export interface MediaAsset {
  id: string;
  fileName: string;
  storagePath: string;
  fileType: string;
  durationSeconds: number;
  createdAt: string;
}

export interface TimelineItem {
  chunkId: string;
  assetId: string;
  storagePath: string;
  startTime: number;
  endTime: number;
  durationSeconds: number;
  themeTags: string[];
}

export interface OrchestrateMediaResponse {
  message: string;
  timeline: TimelineItem[];
  orchestrationSummary: string;
}

export interface SavedMontage {
  id: string;
  name: string;
  summary: string;
  timeline: TimelineItem[];
  createdAt: string;
}

// Busca todos os ativos de mídia de um projeto específico
export async function getMediaAssets(projectId: string): Promise<MediaAsset[]> {
  const data = await apiRequest<{ assets: MediaAsset[] }>(
    `/projects/${projectId}/media/assets`,
    {
      method: "GET",
    }
  );
  return data.assets || [];
}

// Envia um novo arquivo via multipart/form-data vinculado ao projeto
export async function uploadMediaAsset(projectId: string, file: File): Promise<MediaAsset> {
  const formData = new FormData();
  formData.append("file", file);

  const token = getToken();
  const headers = new Headers();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/projects/${projectId}/media/upload`,
    {
      method: "POST",
      headers,
      body: formData,
    }
  );

  if (response.status === 401) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  if (!response.ok) {
    let message = "Falha ao enviar e registrar o ativo de mídia.";
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // Mantém a mensagem padrão
    }
    throw new Error(message);
  }

  const data = await response.json();
  return data.asset;
}

// Executa a orquestração baseada em prompt dentro do escopo do projeto
export async function orchestrateMedia(
  projectId: string,
  prompt: string
): Promise<OrchestrateMediaResponse> {
  return apiRequest<OrchestrateMediaResponse>(
    `/projects/${projectId}/media/orchestrate`,
    {
      method: "POST",
      body: JSON.stringify({ prompt }),
    }
  );
}

// Nova função para disparar a renderização da montagem utilizando o Remotion
export async function renderMontage(
  projectId: string,
  montageId: string
): Promise<{ success: boolean; message: string }> {
  return apiRequest<{ success: boolean; message: string }>(
    `/projects/${projectId}/media/montages/${montageId}/render`,
    {
      method: "POST",
    }
  );
}

// Busca as montagens salvas de um projeto específico
export async function getSavedMontages(projectId: string): Promise<SavedMontage[]> {
  const data = await apiRequest<{ montages: SavedMontage[] }>(
    `/projects/${projectId}/media/montages`,
    {
      method: "GET",
    }
  );
  return data.montages || [];
}

// Salva uma nova montagem aprovada vinculada ao projeto
export async function saveMontage(
  projectId: string,
  title: string,
  orchestrationSummary: string,
  timelineItems: TimelineItem[]
): Promise<SavedMontage> {
  const data = await apiRequest<{ montage: SavedMontage }>(
    `/projects/${projectId}/media/montages`,
    {
      method: "POST",
      body: JSON.stringify({ title, orchestrationSummary, timelineItems }),
    }
  );
  return data.montage;
}

// Gera a URL segura para download de um ativo de mídia específico do projeto
export function getAssetDownloadUrl(projectId: string, assetId: string): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3333";
  const token = getToken();
  return `${apiUrl}/projects/${projectId}/media/assets/${assetId}/download${token ? `?token=${token}` : ""}`;
}

// Gera a URL segura para exportar o pacote ZIP da montagem do projeto
export function getMontageExportUrl(projectId: string, montageId: string): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3333";
  const token = getToken();
  return `${apiUrl}/projects/${projectId}/media/montages/${montageId}/export${token ? `?token=${token}` : ""}`;
}*/