import {
  ChatResponse,
  DocumentDetailResponse,
  DocumentMetadata,
  HealthResponse,
  PitchDeckAnalysis,
} from "@/types/pitchdeck";

// Use same-origin /api proxy by default so Cloudflare Tunnel & localhost both work seamlessly
const API_BASE = "";

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const apiClient = {
  baseUrl: API_BASE,

  async health(): Promise<HealthResponse> {
    const res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
    return handleResponse<HealthResponse>(res);
  },

  async listDocuments(): Promise<{ documents: DocumentMetadata[]; total: number }> {
    const res = await fetch(`${API_BASE}/api/documents`, { cache: "no-store" });
    return handleResponse<{ documents: DocumentMetadata[]; total: number }>(res);
  },

  async getDocument(documentId: string): Promise<DocumentDetailResponse> {
    const res = await fetch(`${API_BASE}/api/documents/${documentId}`, {
      cache: "no-store",
    });
    return handleResponse<DocumentDetailResponse>(res);
  },

  async uploadDocument(file: File): Promise<{
    document_id: string;
    filename: string;
    file_size_bytes: number;
    page_count: number;
    chunk_count: number;
    status: string;
    upload_timestamp: string;
    message: string;
  }> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE}/api/documents/upload`, {
      method: "POST",
      body: formData,
    });
    return handleResponse(res);
  },

  async analyzeDocument(documentId: string): Promise<PitchDeckAnalysis> {
    const res = await fetch(`${API_BASE}/api/documents/${documentId}/analyze`, {
      method: "POST",
    });
    return handleResponse<PitchDeckAnalysis>(res);
  },

  async chatDocument(documentId: string, question: string): Promise<ChatResponse> {
    const res = await fetch(`${API_BASE}/api/documents/${documentId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, top_k: 6 }),
    });
    return handleResponse<ChatResponse>(res);
  },

  async deleteDocument(documentId: string): Promise<{ deleted: boolean }> {
    const res = await fetch(`${API_BASE}/api/documents/${documentId}`, {
      method: "DELETE",
    });
    return handleResponse<{ deleted: boolean }>(res);
  },

  getExportUrl(documentId: string, format: "json" | "csv"): string {
    return `${API_BASE}/api/documents/${documentId}/export?format=${format}`;
  },

  getPdfUrl(documentId: string): string {
    return `${API_BASE}/api/documents/${documentId}/pdf`;
  },
};
