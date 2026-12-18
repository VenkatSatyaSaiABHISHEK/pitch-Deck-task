import { PitchDeckAnalysis, SourceReference } from "@/types/pitchdeck";

const CACHE_KEY = "pitchdeck_ai_workspace_cache_v1";

export interface CachedChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: SourceReference[];
  error?: boolean;
}

interface WorkspaceCache {
  activeDocumentId: string;
  analyses: Record<string, PitchDeckAnalysis>;
  chats: Record<string, CachedChatMessage[]>;
  lastUpdated: string;
}

function readCache(): WorkspaceCache {
  if (typeof window === "undefined") {
    return { activeDocumentId: "", analyses: {}, chats: {}, lastUpdated: "" };
  }
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return { activeDocumentId: "", analyses: {}, chats: {}, lastUpdated: "" };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceCache>;
    return {
      activeDocumentId: parsed.activeDocumentId || "",
      analyses: parsed.analyses || {},
      chats: parsed.chats || {},
      lastUpdated: parsed.lastUpdated || "",
    };
  } catch {
    return { activeDocumentId: "", analyses: {}, chats: {}, lastUpdated: "" };
  }
}

function writeCache(cache: WorkspaceCache): void {
  if (typeof window === "undefined") return;
  try {
    cache.lastUpdated = new Date().toISOString();
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

export const workspaceCache = {
  getActiveDocumentId(): string {
    return readCache().activeDocumentId;
  },

  setActiveDocumentId(documentId: string): void {
    const cache = readCache();
    cache.activeDocumentId = documentId;
    writeCache(cache);
  },

  saveAnalysis(analysis: PitchDeckAnalysis): void {
    const cache = readCache();
    cache.analyses[analysis.document_id] = analysis;
    cache.activeDocumentId = analysis.document_id;
    writeCache(cache);
  },

  getAnalysis(documentId: string): PitchDeckAnalysis | null {
    return readCache().analyses[documentId] || null;
  },

  getAllAnalyses(): PitchDeckAnalysis[] {
    return Object.values(readCache().analyses);
  },

  removeDocument(documentId: string): void {
    const cache = readCache();
    delete cache.analyses[documentId];
    delete cache.chats[documentId];
    if (cache.activeDocumentId === documentId) {
      cache.activeDocumentId = Object.keys(cache.analyses)[0] || "";
    }
    writeCache(cache);
  },

  saveChat(documentId: string, messages: CachedChatMessage[]): void {
    const cache = readCache();
    cache.chats[documentId] = messages;
    writeCache(cache);
  },

  getChat(documentId: string): CachedChatMessage[] {
    return readCache().chats[documentId] || [];
  },

  getStats(): {
    cachedDecks: number;
    cachedEmbeddings: number;
    cachedQuestions: number;
    lastUpdated: string;
  } {
    const cache = readCache();
    const analyses = Object.values(cache.analyses);
    const cachedEmbeddings = analyses.reduce((sum, a) => sum + (a.total_chunks || 0), 0);
    const cachedQuestions = Object.values(cache.chats).reduce(
      (sum, list) => sum + list.filter((m) => m.role === "user").length,
      0
    );
    return {
      cachedDecks: analyses.length,
      cachedEmbeddings,
      cachedQuestions,
      lastUpdated: cache.lastUpdated,
    };
  },
};
