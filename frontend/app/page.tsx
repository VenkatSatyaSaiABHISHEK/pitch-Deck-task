"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  HardDrive,
  Loader2,
  Play,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { workspaceCache } from "@/lib/cache";
import { cn, formatBytes, formatDate } from "@/lib/utils";
import { DocumentMetadata } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ProductTour3D } from "@/components/ProductTour3D";

const MAX_MB = 25;

export default function HomeUploadHubPage() {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Upload & Confirmation modal state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showTour, setShowTour] = useState(false);
  const [cacheStats, setCacheStats] = useState(() => workspaceCache.getStats());

  const loadDocuments = useCallback(async () => {
    try {
      const res = await apiClient.listDocuments();
      setDocuments(res.documents);
    } catch {
      // Fallback to locally cached analyses if backend is temporarily unreachable
      const cached = workspaceCache.getAllAnalyses();
      setDocuments(
        cached.map((a) => ({
          document_id: a.document_id,
          filename: a.filename,
          file_size_bytes: 0,
          page_count: a.total_pages,
          chunk_count: a.total_chunks,
          status: "analyzed",
          upload_timestamp: a.analyzed_at,
          analyzed_timestamp: a.analyzed_at,
          error_message: null,
          company_name: a.company.name,
          revenue_count: a.revenue.length,
          user_metric_count: a.users.length,
          funding_count: a.funding.length,
          inconsistency_count: a.inconsistencies.length,
        }))
      );
    } finally {
      setCacheStats(workspaceCache.getStats());
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleFilePick = (file: File | undefined) => {
    setErrorMsg(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMsg("Only PDF (.pdf) pitch decks are supported.");
      return;
    }
    if (file.size === 0 || file.size > MAX_MB * 1024 * 1024) {
      setErrorMsg(`File must be between 1 byte and ${MAX_MB} MB.`);
      return;
    }
    setSelectedFile(file);
    setShowConfirmModal(true);
  };

  const handleConfirmAndProcess = async () => {
    if (!selectedFile || isProcessing) return;
    setErrorMsg(null);
    setShowConfirmModal(false);
    setIsProcessing(true);
    setProgressPercent(8);
    setProgressLabel("Uploading PDF, extracting slides & indexing in ChromaDB...");

    let pollTimer: ReturnType<typeof setInterval> | null = null;
    try {
      const up = await apiClient.uploadDocument(selectedFile);
      setProgressPercent(18);
      setProgressLabel(
        `Indexed ${up.chunk_count} chunks across ${up.page_count} slides. Starting AI extraction...`
      );

      pollTimer = setInterval(async () => {
        try {
          const detail = await apiClient.getDocument(up.document_id);
          if (detail.metadata.progress_percent) {
            setProgressPercent(detail.metadata.progress_percent);
          }
          if (detail.metadata.progress_message) {
            setProgressLabel(detail.metadata.progress_message);
          }
        } catch {
          // ignore transient poll errors
        }
      }, 1200);

      const analysis = await apiClient.analyzeDocument(up.document_id);
      if (pollTimer) clearInterval(pollTimer);
      setProgressPercent(100);
      setProgressLabel("Dashboard ready! Opening...");
      workspaceCache.saveAnalysis(analysis);
      setSelectedFile(null);
      router.push(`/share/${up.document_id}`);
    } catch (err) {
      if (pollTimer) clearInterval(pollTimer);
      setErrorMsg(err instanceof Error ? err.message : "Failed to process PDF.");
      setIsProcessing(false);
    }
  };

  const handleCopyLink = async (docId: string) => {
    const url = `${window.location.origin}/share/${docId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(docId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      window.prompt("Copy dashboard link:", url);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await apiClient.deleteDocument(docId);
      workspaceCache.removeDocument(docId);
      await loadDocuments();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete document.");
    }
  };

  const totalChunks = documents.reduce((acc, d) => acc + d.chunk_count, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex min-h-[calc(100vh-3rem)] flex-col justify-between gap-6 pb-6"
    >
      {/* Top: Clean Upload Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              Upload Pitch Deck
            </h1>
            <p className="text-xs text-ink-secondary">
              Upload a startup PDF to generate a dedicated, shareable client intelligence dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTour((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-card px-3.5 py-2 text-xs font-medium text-ink-primary shadow-card hover:bg-bg-secondary"
          >
            <Play className="h-3.5 w-3.5 text-accent" />
            {showTour ? "Hide 3D Tour" : "Watch 3D Tour (Voice)"}
          </button>
        </div>

        {showTour && <ProductTour3D />}

        <Card className="p-6">
          <div className="space-y-3">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilePick(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
                dragActive
                  ? "border-accent bg-accent-soft/40"
                  : "border-border-subtle bg-bg-main hover:border-accent/60"
              )}
            >
              <UploadCloud className="h-9 w-9 text-accent" />
              <p className="mt-3 text-sm font-medium text-ink-primary">
                {isProcessing
                  ? "Processing your pitch deck and building dashboard..."
                  : "Drop a startup pitch deck PDF here, or click to browse"}
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                AI extracts key conditions, detects inconsistencies, and creates a shareable dashboard link
              </p>
              <input
                type="file"
                accept=".pdf,application/pdf"
                disabled={isProcessing}
                className="hidden"
                onChange={(e) => {
                  handleFilePick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>

            {isProcessing && (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-bg-main p-4">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-medium text-ink-primary">
                    <Loader2 className="h-4 w-4 animate-spin text-accent" />
                    <span>{progressLabel || "Processing pitch deck..."}</span>
                  </div>
                  <span className="font-mono font-semibold text-accent">
                    {progressPercent}%
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-bg-secondary">
                  <motion.div
                    className="h-full rounded-full bg-accent"
                    initial={{ width: "0%" }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] sm:grid-cols-4">
                  {[
                    { label: "PDF & ChromaDB", threshold: 15 },
                    { label: "AI Extraction", threshold: 25 },
                    { label: "Consistency Audit", threshold: 88 },
                    { label: "Client Dashboard", threshold: 100 },
                  ].map((st) => {
                    const done = progressPercent >= st.threshold;
                    return (
                      <div
                        key={st.label}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5",
                          done
                            ? "border-status-success/30 bg-[#EEF5F1] text-status-success"
                            : "border-border-subtle bg-bg-card text-ink-secondary"
                        )}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-medium">{st.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-status-danger/30 bg-[#FAEEEE] px-4 py-2.5 text-xs text-status-danger">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Lower: Your Generated Pitch Links + Cache & Embeddings Telemetry */}
      <div className="space-y-3">
        <Card>
          <CardHeader
            title="Your Pitch Links"
            subtitle="Past generated client dashboards stored in your workspace & local cache"
            action={<Badge tone="accent">{documents.length} Links</Badge>}
          />
          <div className="divide-y divide-border-subtle">
            {loading ? (
              <div className="px-6 py-6 text-center text-xs text-ink-secondary">
                Loading your pitch links...
              </div>
            ) : documents.length === 0 ? (
              <div className="px-6 py-6 text-center text-xs text-ink-secondary">
                No dashboards generated yet. Upload your first PDF above.
              </div>
            ) : (
              documents.map((doc) => (
                <div
                  key={doc.document_id}
                  className="flex flex-col justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-bg-main/60 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink-primary">
                        {doc.company_name || doc.filename}
                      </span>
                      <Badge
                        tone={
                          doc.inconsistency_count > 0
                            ? "danger"
                            : doc.status === "analyzed"
                              ? "success"
                              : "warning"
                        }
                      >
                        {doc.inconsistency_count > 0
                          ? `${doc.inconsistency_count} Conflicts`
                          : doc.status}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
                      <span>{doc.page_count} slides</span>
                      <span>{doc.chunk_count} embeddings</span>
                      <span>{formatDate(doc.upload_timestamp)}</span>
                      <code className="rounded bg-bg-main px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                        /share/{doc.document_id}
                      </code>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(doc.document_id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-card px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-bg-secondary"
                    >
                      {copiedId === doc.document_id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-status-success" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-accent" />
                          Copy Link
                        </>
                      )}
                    </button>
                    <Link
                      href={`/share/${doc.document_id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc.document_id)}
                      title="Delete dashboard"
                      className="rounded-lg border border-border-subtle bg-bg-card p-1.5 text-ink-secondary hover:text-status-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Lower Telemetry Bar */}
        <Card className="bg-bg-secondary/50 px-5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-ink-secondary">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5 text-accent" />
                Local Cache:{" "}
                <strong className="text-ink-primary">{cacheStats.cachedDecks} decks</strong> ·{" "}
                {cacheStats.cachedQuestions} Q&As saved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-accent" />
                ChromaDB Embeddings:{" "}
                <strong className="text-ink-primary">{totalChunks} chunks</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-status-success" />
                Engine: <strong className="text-ink-primary">all-MiniLM-L6-v2 + BM25 RRF</strong>
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Confirmation Popup Modal */}
      {showConfirmModal && selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/30 px-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-border-subtle bg-bg-card p-6 shadow-elevated">
            <h3 className="text-base font-semibold text-ink-primary">
              Confirm Analysis
            </h3>
            <p className="mt-2 text-sm text-ink-secondary">
              Do you want to confirm everything and process the analysis?
            </p>
            <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-border-subtle bg-bg-main px-3.5 py-2.5 text-xs">
              <FileText className="h-4 w-4 shrink-0 text-accent" />
              <span className="truncate font-medium text-ink-primary">
                {selectedFile.name}
              </span>
              <span className="ml-auto shrink-0 text-ink-secondary">
                {formatBytes(selectedFile.size)}
              </span>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="rounded-lg border border-border-subtle bg-bg-card px-4 py-2 text-xs font-medium text-ink-primary hover:bg-bg-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAndProcess}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white shadow-card hover:opacity-90"
              >
                Confirm & Process
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
