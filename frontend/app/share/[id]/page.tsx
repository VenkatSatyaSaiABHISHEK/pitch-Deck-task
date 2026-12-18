"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api";
import { workspaceCache } from "@/lib/cache";
import { PitchDeckAnalysis } from "@/types/pitchdeck";
import { Card } from "@/components/ui/Card";
import { DeckDashboard } from "@/components/DeckDashboard";

export default function ShareableDashboardPage() {
  const params = useParams<{ id: string }>();
  const docId = params?.id;

  const [analysis, setAnalysis] = useState<PitchDeckAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!docId) return;

    const cached = workspaceCache.getAnalysis(docId);
    if (cached) {
      setAnalysis(cached);
      setLoading(false);
    }

    apiClient
      .getDocument(docId)
      .then((res) => {
        if (res.analysis) {
          workspaceCache.saveAnalysis(res.analysis);
          setAnalysis(res.analysis);
        } else if (!cached) {
          setError("This pitch deck has not been analyzed yet.");
        }
      })
      .catch((err) => {
        if (!cached) {
          setError(err instanceof Error ? err.message : "Dashboard not found.");
        }
      })
      .finally(() => setLoading(false));
  }, [docId]);

  if (loading) {
    return (
      <Card className="p-12 text-center text-sm text-ink-secondary">
        Loading dashboard...
      </Card>
    );
  }

  if (error || !analysis) {
    return (
      <Card className="space-y-3 p-12 text-center">
        <p className="text-sm font-medium text-status-danger">
          {error || "This pitch deck analysis is not available."}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Upload Hub
        </Link>
      </Card>
    );
  }

  return <DeckDashboard analysis={analysis} />;
}
