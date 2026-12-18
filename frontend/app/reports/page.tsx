"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Download, FileJson, FileSpreadsheet } from "lucide-react";
import { apiClient } from "@/lib/api";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { DocumentDetailResponse, DocumentMetadata } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DocumentSelector } from "@/components/DocumentSelector";

function ReportsContent() {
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

  const analysis = detail?.analysis;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Analysis Reports
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Export verified pitch deck intelligence, financial claims, and inconsistency audits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DocumentSelector
            documents={documents}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          {analysis && (
            <>
              <a
                href={apiClient.getExportUrl(analysis.document_id, "json")}
                download
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-card px-3.5 py-2 text-xs font-medium text-ink-primary shadow-card hover:bg-bg-secondary"
              >
                <FileJson className="h-3.5 w-3.5 text-accent" />
                Export JSON
              </a>
              <a
                href={apiClient.getExportUrl(analysis.document_id, "csv")}
                download
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white shadow-card hover:opacity-90"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV
              </a>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <Card className="p-12 text-center text-sm text-ink-secondary">
          Loading report...
        </Card>
      ) : !analysis ? (
        <Card className="p-12 text-center text-sm text-ink-secondary">
          Select an analyzed document to preview and download its report.
        </Card>
      ) : (
        <Card>
          <CardHeader
            title={`Due Diligence Report — ${analysis.company.name || analysis.filename}`}
            subtitle={`Generated ${formatDate(analysis.analyzed_at)} · ${analysis.total_pages} slides`}
            action={
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                <Download className="h-3.5 w-3.5 text-accent" />
                Ready for export
              </span>
            }
          />
          <div className="space-y-6 p-6 text-sm">
            {/* Company Overview */}
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Company Overview
              </h3>
              <p className="mt-2 leading-relaxed text-ink-primary">
                {analysis.company.description || "No description extracted."}
              </p>
            </section>

            {/* Summary Metrics Grid */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border-subtle bg-bg-main p-4">
                <div className="text-xs text-ink-secondary">Revenue Claims</div>
                <div className="mt-1 text-lg font-semibold">{analysis.revenue.length}</div>
                <div className="mt-1 text-xs text-ink-secondary">
                  {analysis.revenue[0]
                    ? `${analysis.revenue[0].metric}: ${formatCurrency(
                        analysis.revenue[0].value,
                        analysis.revenue[0].currency
                      )} (p.${analysis.revenue[0].page})`
                    : "None extracted"}
                </div>
              </div>
              <div className="rounded-lg border border-border-subtle bg-bg-main p-4">
                <div className="text-xs text-ink-secondary">User Metrics</div>
                <div className="mt-1 text-lg font-semibold">{analysis.users.length}</div>
                <div className="mt-1 text-xs text-ink-secondary">
                  {analysis.users[0]
                    ? `${analysis.users[0].metric}: ${formatNumber(
                        analysis.users[0].value,
                        analysis.users[0].unit
                      )} (p.${analysis.users[0].page})`
                    : "None extracted"}
                </div>
              </div>
              <div className="rounded-lg border border-border-subtle bg-bg-main p-4">
                <div className="text-xs text-ink-secondary">Funding Requests</div>
                <div className="mt-1 text-lg font-semibold">{analysis.funding.length}</div>
                <div className="mt-1 text-xs text-ink-secondary">
                  {analysis.funding[0]
                    ? `${analysis.funding[0].funding_type}: ${formatCurrency(
                        analysis.funding[0].amount,
                        analysis.funding[0].currency
                      )} (p.${analysis.funding[0].page})`
                    : "None extracted"}
                </div>
              </div>
            </section>

            {/* Inconsistency Summary */}
            <section>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Inconsistency Findings
                </h3>
                <Badge tone={analysis.inconsistencies.length > 0 ? "danger" : "success"}>
                  {analysis.inconsistencies.length} flagged
                </Badge>
              </div>
              {analysis.inconsistencies.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {analysis.inconsistencies.map((inc) => (
                    <li
                      key={inc.id}
                      className="rounded-lg border border-border-subtle bg-bg-main px-4 py-3 text-xs"
                    >
                      <span className="font-semibold text-ink-primary">
                        {inc.metric} (Slides {inc.first_page} & {inc.second_page}):
                      </span>{" "}
                      <span className="text-ink-secondary">{inc.explanation}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-ink-secondary">
                  No inconsistencies detected across slides.
                </p>
              )}
            </section>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-ink-secondary">
          Loading reports...
        </div>
      }
    >
      <ReportsContent />
    </Suspense>
  );
}
