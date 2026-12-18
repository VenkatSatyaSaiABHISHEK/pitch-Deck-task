"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { apiClient } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { DocumentDetailResponse, DocumentMetadata } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DocumentSelector } from "@/components/DocumentSelector";

function AnalysisContent() {
  const searchParams = useSearchParams();
  const initialDoc = searchParams.get("doc") || "";

  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialDoc);
  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    const res = await apiClient.listDocuments();
    setDocuments(res.documents);
    if (!selectedId && res.documents.length > 0) {
      setSelectedId(res.documents[0].document_id);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (docId: string) => {
    if (!docId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getDocument(docId);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList().catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to list documents");
      setLoading(false);
    });
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  const handleRunAnalysis = async () => {
    if (!selectedId) return;
    setAnalyzing(true);
    setError(null);
    try {
      await apiClient.analyzeDocument(selectedId);
      await loadList();
      await loadDetail(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
  };

  const analysis = detail?.analysis;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Document Analysis
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Structured business intelligence extracted with verbatim slide evidence and page citations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DocumentSelector
            documents={documents}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          {selectedId && (
            <button
              type="button"
              disabled={analyzing}
              onClick={handleRunAnalysis}
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-card px-3.5 py-2 text-xs font-medium text-ink-primary shadow-card hover:bg-bg-secondary disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-accent" />
              )}
              {analysis ? "Re-run Analysis" : "Run Analysis"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-status-danger/30 bg-[#FAEEEE] px-4 py-3 text-sm text-status-danger">
          {error}
        </div>
      )}

      {loading ? (
        <Card className="p-12 text-center text-sm text-ink-secondary">
          Loading document analysis...
        </Card>
      ) : !detail ? (
        <Card className="p-12 text-center text-sm text-ink-secondary">
          No documents available. Upload a pitch deck PDF first.
        </Card>
      ) : !analysis ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-ink-primary">
            {detail.metadata.filename} has not been analyzed yet.
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Click &ldquo;Run Analysis&rdquo; above to extract structured metrics and run consistency checks.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* 1 & 2: Company Information & Business Description */}
          <Card>
            <CardHeader
              title="1. Company Information & Business Description"
              subtitle={`${analysis.total_pages} slides · ${analysis.total_chunks} indexed chunks`}
              action={<Badge tone="accent">{analysis.company.industry || "Industry N/A"}</Badge>}
            />
            <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
              <div className="md:col-span-2 space-y-2">
                <h2 className="text-lg font-semibold text-ink-primary">
                  {analysis.company.name || "Unnamed Company"}
                </h2>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  {analysis.company.description || "No business description extracted."}
                </p>
              </div>
              <div className="space-y-2 rounded-lg border border-border-subtle bg-bg-main p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Stage</span>
                  <span className="font-medium text-ink-primary">
                    {analysis.company.stage || "Not stated"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Founded</span>
                  <span className="font-medium text-ink-primary">
                    {analysis.company.founded_year ?? "Not stated"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Headquarters</span>
                  <span className="font-medium text-ink-primary">
                    {analysis.company.headquarters || "Not stated"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Website</span>
                  <span className="font-medium text-ink-primary">
                    {analysis.company.website || "Not stated"}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. Revenue Metrics */}
          <Card>
            <CardHeader
              title="3. Revenue Metrics"
              subtitle="Extracted ARR, MRR, GMV, and revenue claims with slide evidence"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-bg-main text-xs uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-6 py-3 font-medium">Metric</th>
                    <th className="px-6 py-3 font-medium">Value</th>
                    <th className="px-6 py-3 font-medium">Period</th>
                    <th className="px-6 py-3 font-medium">Type</th>
                    <th className="px-6 py-3 font-medium">Page</th>
                    <th className="px-6 py-3 font-medium">Confidence</th>
                    <th className="px-6 py-3 font-medium">Supporting Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {analysis.revenue.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-6 text-center text-xs text-ink-secondary">
                        No revenue metrics found in this deck.
                      </td>
                    </tr>
                  ) : (
                    analysis.revenue.map((r, idx) => (
                      <tr key={idx}>
                        <td className="px-6 py-3.5 font-medium">{r.metric}</td>
                        <td className="px-6 py-3.5 font-mono text-ink-primary">
                          {formatCurrency(r.value, r.currency)}
                        </td>
                        <td className="px-6 py-3.5 text-ink-secondary">{r.period || "—"}</td>
                        <td className="px-6 py-3.5">
                          <Badge tone={r.claim_type === "actual" ? "success" : "neutral"}>
                            {r.claim_type}
                          </Badge>
                        </td>
                        <td className="px-6 py-3.5 font-mono text-xs">Slide {r.page}</td>
                        <td className="px-6 py-3.5">
                          <Badge tone={r.confidence === "high" ? "success" : "warning"}>
                            {r.confidence}
                          </Badge>
                        </td>
                        <td className="max-w-xs px-6 py-3.5 text-xs text-ink-secondary">
                          &ldquo;{r.evidence}&rdquo;
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* 4. User / Customer Metrics */}
          <Card>
            <CardHeader
              title="4. User & Customer Metrics"
              subtitle="MAU, DAU, active users, and paying customer counts"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-bg-main text-xs uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-6 py-3 font-medium">Metric</th>
                    <th className="px-6 py-3 font-medium">Value</th>
                    <th className="px-6 py-3 font-medium">Period</th>
                    <th className="px-6 py-3 font-medium">Type</th>
                    <th className="px-6 py-3 font-medium">Page</th>
                    <th className="px-6 py-3 font-medium">Supporting Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {analysis.users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-6 text-center text-xs text-ink-secondary">
                        No user or customer metrics found.
                      </td>
                    </tr>
                  ) : (
                    analysis.users.map((u, idx) => (
                      <tr key={idx}>
                        <td className="px-6 py-3.5 font-medium">{u.metric}</td>
                        <td className="px-6 py-3.5 font-mono">
                          {formatNumber(u.value, u.unit)}
                        </td>
                        <td className="px-6 py-3.5 text-ink-secondary">{u.period || "—"}</td>
                        <td className="px-6 py-3.5">
                          <Badge tone={u.claim_type === "actual" ? "success" : "neutral"}>
                            {u.claim_type}
                          </Badge>
                        </td>
                        <td className="px-6 py-3.5 font-mono text-xs">Slide {u.page}</td>
                        <td className="max-w-xs px-6 py-3.5 text-xs text-ink-secondary">
                          &ldquo;{u.evidence}&rdquo;
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* 5. Funding Requirements */}
          <Card>
            <CardHeader
              title="5. Funding Requirements"
              subtitle="Capital raise targets, valuations, and stated use of funds"
            />
            <div className="divide-y divide-border-subtle">
              {analysis.funding.length === 0 ? (
                <div className="px-6 py-6 text-center text-xs text-ink-secondary">
                  No funding requirements found.
                </div>
              ) : (
                analysis.funding.map((f, idx) => (
                  <div key={idx} className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink-primary">
                          {f.funding_type}
                        </span>
                        <Badge tone="accent">Slide {f.page}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">&ldquo;{f.evidence}&rdquo;</p>
                      {f.use_of_funds && (
                        <p className="mt-1 text-xs text-ink-secondary">
                          Use of funds: {f.use_of_funds}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-base font-semibold text-accent">
                        {formatCurrency(f.amount, f.currency)}
                      </div>
                      {f.valuation && (
                        <div className="text-xs text-ink-secondary">
                          Valuation: {formatCurrency(f.valuation, f.currency)}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* 6 & 7: Growth Claims & Financial Metrics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="6. Business Growth Claims" />
              <div className="divide-y divide-border-subtle px-6 py-2">
                {analysis.growth_claims.length === 0 ? (
                  <div className="py-6 text-center text-xs text-ink-secondary">
                    No explicit growth claims extracted.
                  </div>
                ) : (
                  analysis.growth_claims.map((g, idx) => (
                    <div key={idx} className="py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">{g.metric}</span>
                        <span className="font-mono text-sm font-semibold text-status-success">
                          {formatNumber(g.value, g.unit)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-ink-secondary">
                        Slide {g.page} · {g.period || "Period unspecified"} — &ldquo;{g.evidence}&rdquo;
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="7. Financial Metrics" subtitle="Burn rate, runway, margins, CAC/LTV" />
              <div className="divide-y divide-border-subtle px-6 py-2">
                {analysis.financial_metrics.length === 0 ? (
                  <div className="py-6 text-center text-xs text-ink-secondary">
                    No additional financial metrics extracted.
                  </div>
                ) : (
                  analysis.financial_metrics.map((m, idx) => (
                    <div key={idx} className="py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">{m.metric}</span>
                        <span className="font-mono text-sm font-semibold text-ink-primary">
                          {m.currency
                            ? formatCurrency(m.value, m.currency)
                            : formatNumber(m.value, m.unit)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-ink-secondary">
                        Slide {m.page} · {m.period || "Period unspecified"} — &ldquo;{m.evidence}&rdquo;
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* 8 & 9: Inconsistencies & Missing Information */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="8. Inconsistent Numbers"
                subtitle={`${analysis.inconsistencies.length} conflict(s) flagged`}
              />
              <div className="divide-y divide-border-subtle px-6 py-2">
                {analysis.inconsistencies.length === 0 ? (
                  <div className="py-6 text-center text-xs text-status-success">
                    No numerical contradictions detected.
                  </div>
                ) : (
                  analysis.inconsistencies.map((inc) => (
                    <div key={inc.id} className="py-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-status-danger">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {inc.metric}
                        </span>
                        <Badge tone={inc.severity === "high" ? "danger" : "warning"}>
                          {inc.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-primary">{inc.explanation}</p>
                      <p className="text-[11px] text-ink-secondary">
                        Suggested action: {inc.suggested_action}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="9. Missing Information"
                subtitle="Critical due-diligence gaps identified"
              />
              <div className="divide-y divide-border-subtle px-6 py-2">
                {analysis.missing_information.length === 0 ? (
                  <div className="py-6 text-center text-xs text-ink-secondary">
                    No missing information flagged.
                  </div>
                ) : (
                  analysis.missing_information.map((miss, idx) => (
                    <div key={idx} className="py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-ink-primary">{miss.field}</span>
                        <Badge tone={miss.importance === "high" ? "warning" : "neutral"}>
                          {miss.importance}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">{miss.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-ink-secondary">
          Loading analysis view...
        </div>
      }
    >
      <AnalysisContent />
    </Suspense>
  );
}
