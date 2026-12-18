"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { cn, formatBytes, formatDate } from "@/lib/utils";
import { DocumentMetadata } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

const MAX_MB = 25;

export default function UploadPage() {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [step, setStep] = useState<
    "idle" | "uploading" | "analyzing" | "done" | "error"
  >("idle");
  const [progressText, setProgressText] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedDocId, setUploadedDocId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await apiClient.listDocuments();
      setDocuments(res.documents);
    } catch {
      // ignore initial list failure
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (file: File | undefined) => {
    setErrorMsg(null);
    setStep("idle");
    setUploadedDocId(null);

    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMsg("Invalid file type. Only PDF (.pdf) pitch decks are supported.");
      return;
    }
    if (file.size === 0) {
      setErrorMsg("The selected PDF file is empty.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setErrorMsg(`File exceeds the ${MAX_MB} MB limit.`);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUploadAndAnalyze = async () => {
    if (!selectedFile) return;
    setErrorMsg(null);
    setStep("uploading");
    setProgressText("Extracting text with PyMuPDF, chunking, and indexing in ChromaDB...");

    try {
      const uploadRes = await apiClient.uploadDocument(selectedFile);
      setUploadedDocId(uploadRes.document_id);
      await loadDocuments();

      setStep("analyzing");
      setProgressText(
        `Indexed ${uploadRes.chunk_count} chunks across ${uploadRes.page_count} pages. Running Groq extraction & consistency checks...`
      );

      await apiClient.analyzeDocument(uploadRes.document_id);
      await loadDocuments();
      setStep("done");
      setProgressText("Analysis complete. Redirecting to Document Analysis...");

      setTimeout(() => {
        router.push(`/analysis?doc=${uploadRes.document_id}`);
      }, 900);
    } catch (err) {
      setStep("error");
      setErrorMsg(err instanceof Error ? err.message : "Processing failed.");
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await apiClient.deleteDocument(docId);
      await loadDocuments();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete document.");
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Upload Pitch Deck
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Upload a startup pitch deck PDF to extract financial claims, index chunks in ChromaDB, and audit numerical consistency.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Upload Zone */}
        <Card>
          <CardHeader
            title="PDF Upload"
            subtitle={`Drag and drop a PDF file (max ${MAX_MB} MB)`}
          />
          <div className="space-y-5 p-6">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFileSelect(e.dataTransfer.files?.[0]);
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
                Drop your pitch deck PDF here, or click to browse
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Supports multi-page startup decks with text-based financial slides
              </p>
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </label>

            {selectedFile && (
              <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-main px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="h-5 w-5 shrink-0 text-accent" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-ink-primary">
                      {selectedFile.name}
                    </div>
                    <div className="text-xs text-ink-secondary">
                      {formatBytes(selectedFile.size)}
                    </div>
                  </div>
                </div>
                <Badge tone="accent">PDF Ready</Badge>
              </div>
            )}

            {/* Progress / Status */}
            {step !== "idle" && (
              <div
                className={cn(
                  "rounded-lg border px-4 py-3 text-xs",
                  step === "error"
                    ? "border-status-danger/30 bg-[#FAEEEE] text-status-danger"
                    : step === "done"
                      ? "border-status-success/30 bg-[#EEF5F1] text-status-success"
                      : "border-border-subtle bg-bg-secondary text-ink-primary"
                )}
              >
                <div className="flex items-center gap-2 font-medium">
                  {(step === "uploading" || step === "analyzing") && (
                    <Loader2 className="h-4 w-4 animate-spin text-accent" />
                  )}
                  {step === "done" && <CheckCircle2 className="h-4 w-4" />}
                  {step === "error" && <AlertCircle className="h-4 w-4" />}
                  <span>
                    {step === "uploading"
                      ? "Step 1/2: Extracting & Indexing"
                      : step === "analyzing"
                        ? "Step 2/2: AI Extraction & Consistency Audit"
                        : step === "done"
                          ? "Completed"
                          : "Processing Error"}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed">{errorMsg || progressText}</p>
                {uploadedDocId && step === "error" && (
                  <p className="mt-2 text-[11px] text-ink-secondary">
                    Note: Document <code className="font-mono">{uploadedDocId}</code> was indexed in ChromaDB. Once Groq API key is configured, you can re-run analysis from Document Analysis.
                  </p>
                )}
              </div>
            )}

            {errorMsg && step === "idle" && (
              <div className="rounded-lg border border-status-danger/30 bg-[#FAEEEE] px-4 py-3 text-xs text-status-danger">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedFile || step === "uploading" || step === "analyzing"}
              onClick={handleUploadAndAnalyze}
              className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white shadow-card transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {step === "uploading" || step === "analyzing"
                ? "Analyzing Pitch Deck..."
                : "Analyze Pitch Deck"}
            </button>
          </div>
        </Card>

        {/* PDF Preview */}
        <Card>
          <CardHeader
            title="PDF Preview"
            subtitle={selectedFile ? selectedFile.name : "Select a file to preview"}
          />
          <div className="p-4">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="PDF Preview"
                className="h-[440px] w-full rounded-lg border border-border-subtle bg-bg-main"
              />
            ) : (
              <div className="flex h-[440px] items-center justify-center rounded-lg border border-dashed border-border-subtle bg-bg-main text-xs text-ink-secondary">
                No PDF selected for preview
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Existing Documents Table */}
      <Card>
        <CardHeader
          title="Uploaded Documents"
          subtitle="Manage indexed pitch decks and their ChromaDB vector records"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-bg-main text-xs uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-6 py-3 font-medium">Document</th>
                <th className="px-6 py-3 font-medium">Pages</th>
                <th className="px-6 py-3 font-medium">Chunks</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Uploaded</th>
                <th className="px-6 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {documents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-xs text-ink-secondary"
                  >
                    No documents uploaded yet.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => (
                  <tr key={doc.document_id} className="hover:bg-bg-main/50">
                    <td className="px-6 py-3.5 font-medium text-ink-primary">
                      {doc.company_name ? `${doc.company_name} (${doc.filename})` : doc.filename}
                    </td>
                    <td className="px-6 py-3.5 text-ink-secondary">{doc.page_count}</td>
                    <td className="px-6 py-3.5 text-ink-secondary">{doc.chunk_count}</td>
                    <td className="px-6 py-3.5">
                      <Badge
                        tone={
                          doc.status === "analyzed"
                            ? "success"
                            : doc.status === "failed"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {doc.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-ink-secondary">
                      {formatDate(doc.upload_timestamp)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => router.push(`/analysis?doc=${doc.document_id}`)}
                          className="text-xs font-medium text-accent hover:underline"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc.document_id)}
                          className="text-ink-secondary hover:text-status-danger"
                          title="Delete document and ChromaDB chunks"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
