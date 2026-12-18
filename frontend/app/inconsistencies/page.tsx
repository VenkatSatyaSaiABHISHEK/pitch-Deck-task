"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { apiClient } from "@/lib/api";
import { DocumentDetailResponse, DocumentMetadata } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DocumentSelector } from "@/components/DocumentSelector";

function InconsistenciesContent() {
  const searchParams = useSearchParams();
  const initialDoc = searchParams.get("doc") || "";

  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialDoc);
  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadList = useCallback(async () => {
    const res = await apiClient.listDocuments();
    setDocuments(res.documents);
    if (!selectedId && res.documents.length > 0) {
      setSelectedId(res.documents[0].document_id);
    }
  }, [selectedId]);

  useEffect(() => {
    loadList().catch(() => setLoading(false));
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiClient
      .getDocument(selectedId)
      .then(setDetail)
      .finally(() => setLoading(false));
  }, [selectedId]);

  const findings = detail?.analysis?.inconsistencies ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Inconsistency Detection
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Deterministic cross-slide audit comparing equivalent metrics, normalized units, and reporting periods.
          </p>
        </div>
        <DocumentSelector
          documents={documents}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </div>

      {/* Methodology Note */}
      <Card className="bg-bg-secondary/60 px-6 py-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="text-xs leading-relaxed text-ink-secondary">
            <span className="font-semibold text-ink-primary">Verification Rules:</span>{" "}
            Monthly vs. annual metrics (e.g., MRR vs. ARR) and actual historical results vs. future projections are separated automatically. Ambiguous comparisons missing a reporting period are flagged for manual review.
          </p>
        </div>
      </Card>

      {loading ? (
        <Card className="p-12 text-center text-sm text-ink-secondary">
          Loading consistency audit...
        </Card>
      ) : !detail?.analysis ? (
        <Card className="p-12 text-center text-sm text-ink-secondary">
          Select an analyzed pitch deck to inspect contradiction findings.
        </Card>
      ) : findings.length === 0 ? (
        <Card className="p-12 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-status-success" />
          <p className="mt-3 text-sm font-medium text-ink-primary">
            No contradictions detected in {detail.metadata.filename}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            All comparable revenue, user, funding, and financial claims align across slides.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {findings.map((inc) => (
            <Card key={inc.id}>
              <CardHeader
                title={`${inc.id} · ${inc.metric}`}
                subtitle={`Category: ${inc.category}`}
                action={
                  <div className="flex items-center gap-2">
                    {inc.needs_manual_review && (
                      <Badge tone="warning">Manual Review</Badge>
                    )}
                    <Badge
                      tone={
                        inc.severity === "high"
                          ? "danger"
                          : inc.severity === "medium"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {inc.severity} severity
                    </Badge>
                  </div>
                }
              />
              <div className="space-y-4 p-6">
                <div className="overflow-x-auto rounded-lg border border-border-subtle">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-subtle bg-bg-main text-xs uppercase tracking-wider text-ink-secondary">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Metric</th>
                        <th className="px-4 py-2.5 font-medium">Slide</th>
                        <th className="px-4 py-2.5 font-medium">Value</th>
                        <th className="px-4 py-2.5 font-medium">Period</th>
                        <th className="px-4 py-2.5 font-medium">Source Text</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      <tr>
                        <td className="px-4 py-3 font-medium">{inc.metric}</td>
                        <td className="px-4 py-3 font-mono text-xs">Slide {inc.first_page}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-ink-primary">
                          {inc.first_value}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">
                          {inc.first_period || "Unspecified"}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">
                          &ldquo;{inc.first_evidence}&rdquo;
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">{inc.metric}</td>
                        <td className="px-4 py-3 font-mono text-xs">Slide {inc.second_page}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-status-danger">
                          {inc.second_value}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">
                          {inc.second_period || "Unspecified"}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">
                          &ldquo;{inc.second_evidence}&rdquo;
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="flex items-start gap-2.5 rounded-lg bg-[#FAEEEE]/70 px-4 py-3 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-danger" />
                  <div>
                    <p className="font-medium text-ink-primary">{inc.explanation}</p>
                    <p className="mt-1 text-ink-secondary">
                      <span className="font-medium">Suggested action:</span>{" "}
                      {inc.suggested_action}
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function InconsistenciesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-ink-secondary">
          Loading inconsistency audit...
        </div>
      }
    >
      <InconsistenciesContent />
    </Suspense>
  );
}
