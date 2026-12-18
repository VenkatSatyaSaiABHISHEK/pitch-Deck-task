"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  DollarSign,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  Send,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { CachedChatMessage, workspaceCache } from "@/lib/cache";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { PitchDeckAnalysis } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ChartDatum, RevenueBarChart, UserGrowthChart } from "@/components/Charts";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { FormattedText } from "@/components/FormattedText";

type DashboardTab = "overview" | "inconsistencies" | "evidence" | "assistant";

const QUICK_PROMPTS = [
  "What is the annual revenue?",
  "How many active users does it have?",
  "How much funding is requested?",
  "Which slides have conflicting figures?",
  "What financial info is missing?",
];

export function DeckDashboard({
  analysis,
  totalBackendChunks = 0,
  totalBackendDocs = 0,
  readOnly = false,
}: {
  analysis: PitchDeckAnalysis;
  totalBackendChunks?: number;
  totalBackendDocs?: number;
  readOnly?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [copied, setCopied] = useState(false);
  const [messages, setMessages] = useState<CachedChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [cacheStats, setCacheStats] = useState(() => workspaceCache.getStats());

  useEffect(() => {
    setMessages(workspaceCache.getChat(analysis.document_id));
    setCacheStats(workspaceCache.getStats());
  }, [analysis.document_id]);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/share/${analysis.document_id}`
      : `/share/${analysis.document_id}`;

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy client dashboard link:", shareUrl);
    }
  };

  const handleAsk = async (qText: string) => {
    const q = qText.trim();
    if (!q || asking) return;
    const nextWithUser: CachedChatMessage[] = [...messages, { role: "user", content: q }];
    setMessages(nextWithUser);
    workspaceCache.saveChat(analysis.document_id, nextWithUser);
    setQuestion("");
    setAsking(true);

    try {
      const res = await apiClient.chatDocument(analysis.document_id, q);
      const nextWithReply: CachedChatMessage[] = [
        ...nextWithUser,
        { role: "assistant", content: res.answer, sources: res.sources },
      ];
      setMessages(nextWithReply);
      workspaceCache.saveChat(analysis.document_id, nextWithReply);
      setCacheStats(workspaceCache.getStats());
    } catch (err) {
      const nextWithErr: CachedChatMessage[] = [
        ...nextWithUser,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "Failed to answer question.",
          error: true,
        },
      ];
      setMessages(nextWithErr);
    } finally {
      setAsking(false);
    }
  };

  const revenueChartData: ChartDatum[] = analysis.revenue
    .filter((r) => r.value !== null)
    .map((r) => ({
      label: `${r.metric}${r.period ? ` (${r.period})` : ""} · p.${r.page}`,
      value: r.value as number,
    }));

  const userChartData: ChartDatum[] = analysis.users
    .filter((u) => u.value !== null)
    .map((u) => ({
      label: `${u.metric}${u.period ? ` (${u.period})` : ""} · p.${u.page}`,
      value: u.value as number,
    }));

  const primaryRevenue =
    analysis.revenue.find(
      (r) =>
        r.value !== null &&
        r.claim_type === "actual" &&
        r.metric.toLowerCase().includes("net revenue")
    ) ||
    analysis.revenue.find((r) => r.value !== null && r.claim_type === "actual") ||
    analysis.revenue.find((r) => r.value !== null);

  const mauMetric = analysis.users.find(
    (u) =>
      u.value !== null &&
      (u.metric.toLowerCase().includes("mau") ||
        u.metric.toLowerCase().includes("monthly active"))
  );
  const primaryUsers = mauMetric || analysis.users.find((u) => u.value !== null);
  const secondaryUserMetric = analysis.users.find(
    (u) => u.value !== null && u !== primaryUsers
  );

  const primaryFunding =
    analysis.funding.find(
      (f) =>
        f.amount !== null &&
        (f.funding_type.toLowerCase().includes("board") ||
          f.funding_type.toLowerCase().includes("approved") ||
          f.claim_type === "target")
    ) || analysis.funding.find((f) => f.amount !== null);

  const otherFundingCount = analysis.funding.filter(
    (f) => f.amount !== null && f !== primaryFunding && f.amount !== primaryFunding?.amount
  ).length;

  const unresolvedConflicts = analysis.inconsistencies.filter(
    (inc) =>
      !inc.classification ||
      inc.classification === "confirmed_conflict" ||
      inc.classification === "potential_conflict" ||
      inc.classification === "scope_difference"
  );

  const tabs: { id: DashboardTab; label: string; badge?: string | number }[] = [
    { id: "overview", label: "Visual Overview" },
    {
      id: "inconsistencies",
      label: "Conflicts & Gaps",
      badge: analysis.inconsistencies.length + analysis.missing_information.length,
    },
    {
      id: "evidence",
      label: "Slide Evidence",
      badge: analysis.revenue.length + analysis.users.length,
    },
    ...(readOnly
      ? []
      : [
          {
            id: "assistant" as DashboardTab,
            label: "Ask AI",
            badge: messages.length > 0 ? messages.filter((m) => m.role === "user").length : undefined,
          },
        ]),
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-4"
    >
      {/* Executive Header Strip */}
      <Card className="px-5 py-4">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight text-ink-primary">
                {analysis.company.name || analysis.filename}
              </h2>
              {analysis.company.stage && (
                <Badge tone="accent">{analysis.company.stage}</Badge>
              )}
              {analysis.company.industry && (
                <Badge tone="neutral">{analysis.company.industry}</Badge>
              )}
              <span className="text-xs text-ink-secondary">
                · {analysis.total_pages} slides · {formatDate(analysis.analyzed_at)}
              </span>
            </div>
            <p className="truncate text-xs text-ink-secondary">
              {analysis.company.description || "AI-extracted pitch deck intelligence."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!readOnly && (
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white shadow-card transition-all hover:opacity-90 active:scale-[0.98]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Client Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    Share Client Link
                  </>
                )}
              </button>
            )}
            <a
              href={apiClient.getExportUrl(analysis.document_id, "json")}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-card px-2.5 py-1.5 text-xs font-medium text-ink-primary hover:bg-bg-secondary"
            >
              <FileJson className="h-3.5 w-3.5 text-accent" />
              JSON
            </a>
            <a
              href={apiClient.getExportUrl(analysis.document_id, "csv")}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-card px-2.5 py-1.5 text-xs font-medium text-ink-primary hover:bg-bg-secondary"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-accent" />
              CSV
            </a>
          </div>
        </div>
      </Card>

      {/* Animated KPI Bento Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }}>
          <Card className="p-4">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              <span>{primaryRevenue ? primaryRevenue.metric : "Revenue"}</span>
              <TrendingUp className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              {primaryRevenue && primaryRevenue.value !== null ? (
                <AnimatedNumber
                  value={primaryRevenue.value}
                  formatter={(n) =>
                    formatCurrency(
                      Math.abs(n - (primaryRevenue.value as number)) < 1
                        ? primaryRevenue.value
                        : n,
                      primaryRevenue.currency,
                      primaryRevenue.unit
                    )
                  }
                />
              ) : (
                `${analysis.revenue.length} claims`
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              {primaryRevenue
                ? `Slide ${primaryRevenue.page} · ${primaryRevenue.period || primaryRevenue.claim_type}`
                : "No numeric revenue extracted"}
            </p>
          </Card>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }}>
          <Card className="p-4">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              <span>{primaryUsers ? primaryUsers.metric : "Users"}</span>
              <Users className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              {primaryUsers && primaryUsers.value !== null ? (
                <AnimatedNumber
                  value={primaryUsers.value}
                  formatter={(n) => formatNumber(n, primaryUsers.unit)}
                />
              ) : (
                `${analysis.users.length} metrics`
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              {primaryUsers
                ? `Slide ${primaryUsers.page}${
                    secondaryUserMetric
                      ? ` · ${secondaryUserMetric.metric}: ${formatNumber(
                          secondaryUserMetric.value,
                          secondaryUserMetric.unit
                        )}`
                      : ` · ${primaryUsers.period || primaryUsers.claim_type}`
                  }`
                : "No user counts extracted"}
            </p>
          </Card>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }}>
          <Card className="p-4">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              <span>{primaryFunding ? primaryFunding.funding_type : "Funding Ask"}</span>
              <DollarSign className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              {primaryFunding && primaryFunding.amount !== null ? (
                <AnimatedNumber
                  value={primaryFunding.amount}
                  formatter={(n) =>
                    formatCurrency(
                      Math.abs(n - (primaryFunding.amount as number)) < 1
                        ? primaryFunding.amount
                        : n,
                      primaryFunding.currency,
                      primaryFunding.unit
                    )
                  }
                />
              ) : (
                "Not stated"
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              {primaryFunding
                ? `Slide ${primaryFunding.page}${
                    otherFundingCount > 0
                      ? ` · ${otherFundingCount} competing claim(s)`
                      : primaryFunding.valuation
                        ? ` · Val: ${formatCurrency(
                            primaryFunding.valuation,
                            primaryFunding.currency,
                            primaryFunding.unit
                          )}`
                        : ""
                  }`
                : "No funding ask extracted"}
            </p>
          </Card>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }}>
          <Card className="p-4">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              <span>Consistency Audit</span>
              {analysis.inconsistencies.length > 0 ? (
                <AlertTriangle className="h-3.5 w-3.5 text-status-danger" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
              )}
            </div>
            <div
              className={cn(
                "mt-2 text-2xl font-semibold tracking-tight",
                unresolvedConflicts.length > 0
                  ? "text-status-danger"
                  : "text-status-success"
              )}
            >
              {unresolvedConflicts.length > 0 ? (
                <>
                  <AnimatedNumber value={unresolvedConflicts.length} /> Conflict
                  {unresolvedConflicts.length > 1 ? "s" : ""}
                </>
              ) : (
                "Verified"
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              {unresolvedConflicts.length > 0
                ? `${analysis.inconsistencies.length} total findings flagged`
                : "All comparable slides align"}
            </p>
          </Card>
        </motion.div>
      </div>

      {/* Animated Pill Tab Bar — horizontally scrollable on mobile */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border-subtle bg-bg-card p-1.5 shadow-card">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
                isActive ? "text-ink-primary" : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              {isActive && (
                <motion.div
                  layoutId="activeTabPill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-bg-secondary"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="relative z-10 rounded-full bg-bg-card px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content Panel */}
      <AnimatePresence mode="wait">
        {activeTab === "overview" && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            {revenueChartData.length > 0 && (
              <Card className={userChartData.length > 0 ? "lg:col-span-5" : "lg:col-span-8"}>
                <CardHeader
                  title="Revenue Overview"
                  subtitle="Extracted actuals & projections"
                />
                <div className="p-4">
                  <RevenueBarChart data={revenueChartData} />
                </div>
              </Card>
            )}

            {userChartData.length > 0 && (
              <Card className={revenueChartData.length > 0 ? "lg:col-span-4" : "lg:col-span-8"}>
                <CardHeader
                  title="User Metrics"
                  subtitle="Reported active user counts"
                />
                <div className="p-4">
                  <UserGrowthChart data={userChartData} />
                </div>
              </Card>
            )}

            <Card
              className={
                revenueChartData.length > 0 && userChartData.length > 0
                  ? "lg:col-span-3"
                  : "lg:col-span-4"
              }
            >
              <CardHeader
                title="Key Conditions"
                subtitle="Growth, burn & runway"
              />
              <div className="divide-y divide-border-subtle px-4 py-1">
                {analysis.growth_claims.map((g, i) => (
                  <div key={`g-${i}`} className="py-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-primary">{g.metric}</span>
                      <span className="font-mono font-semibold text-status-success">
                        {formatNumber(g.value, g.unit)}
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-secondary">
                      Slide {g.page} · {g.period || "Unspecified"}
                    </div>
                  </div>
                ))}
                {analysis.financial_metrics.map((m, i) => (
                  <div key={`f-${i}`} className="py-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-primary">{m.metric}</span>
                      <span className="font-mono font-semibold text-ink-primary">
                        {m.currency
                          ? formatCurrency(m.value, m.currency)
                          : formatNumber(m.value, m.unit)}
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-secondary">
                      Slide {m.page} · {m.period || "Unspecified"}
                    </div>
                  </div>
                ))}
                {analysis.growth_claims.length === 0 &&
                  analysis.financial_metrics.length === 0 && (
                    <div className="py-8 text-center text-xs text-ink-secondary">
                      No additional growth or burn metrics stated.
                    </div>
                  )}
              </div>
            </Card>
          </motion.div>
        )}

        {activeTab === "inconsistencies" && (
          <motion.div
            key="inconsistencies"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            <Card className="lg:col-span-8">
              <CardHeader
                title="Contradictory & Reconciled Claims"
                subtitle="Metric, competing values, source pages, classification, and explanation"
                action={
                  <Badge tone={unresolvedConflicts.length > 0 ? "danger" : "success"}>
                    {analysis.inconsistencies.length} Findings
                  </Badge>
                }
              />
              <div className="max-h-80 overflow-auto">
                {analysis.inconsistencies.length === 0 ? (
                  <div className="py-10 text-center text-xs text-status-success">
                    No contradictions detected across slides.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-border-subtle bg-bg-main uppercase tracking-wider text-ink-secondary">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Metric</th>
                        <th className="px-4 py-2.5 font-medium">Competing Values</th>
                        <th className="px-4 py-2.5 font-medium">Pages</th>
                        <th className="px-4 py-2.5 font-medium">Classification</th>
                        <th className="px-4 py-2.5 font-medium">Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {analysis.inconsistencies.map((inc) => (
                        <tr key={inc.id}>
                          <td className="px-4 py-2.5 font-medium text-ink-primary">
                            {inc.metric}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-status-danger">
                            {inc.first_value} vs. {inc.second_value}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-ink-secondary">
                            p.{inc.first_page}, p.{inc.second_page}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              tone={
                                inc.classification === "confirmed_conflict"
                                  ? "danger"
                                  : inc.classification === "superseded_value"
                                    ? "neutral"
                                    : "warning"
                              }
                            >
                              {(inc.classification || inc.severity).replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="max-w-xs px-4 py-2.5 text-ink-secondary">
                            {inc.explanation}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader
                title="Missing Due-Diligence Info"
                subtitle="Gaps identified during extraction"
              />
              <div className="max-h-80 divide-y divide-border-subtle overflow-y-auto px-5 py-2">
                {analysis.missing_information.length === 0 ? (
                  <div className="py-10 text-center text-xs text-ink-secondary">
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
          </motion.div>
        )}

        {activeTab === "evidence" && (
          <motion.div
            key="evidence"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            <Card>
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-border-subtle bg-bg-main uppercase tracking-wider text-ink-secondary">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Metric</th>
                      <th className="px-5 py-2.5 font-medium">Value</th>
                      <th className="px-5 py-2.5 font-medium">Period</th>
                      <th className="px-5 py-2.5 font-medium">Type</th>
                      <th className="px-5 py-2.5 font-medium">Slide</th>
                      <th className="px-5 py-2.5 font-medium">Supporting Text</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {analysis.revenue.map((r, i) => (
                      <tr key={`rev-${i}`}>
                        <td className="px-5 py-2.5 font-medium">{r.metric}</td>
                        <td className="px-5 py-2.5 font-mono">
                          {formatCurrency(r.value, r.currency, r.unit)}
                        </td>
                        <td className="px-5 py-2.5 text-ink-secondary">{r.period || "—"}</td>
                        <td className="px-5 py-2.5">
                          <Badge tone={r.claim_type === "actual" ? "success" : "neutral"}>
                            {r.claim_type}
                          </Badge>
                        </td>
                        <td className="px-5 py-2.5 font-mono">Slide {r.page}</td>
                        <td className="max-w-md px-5 py-2.5 text-ink-secondary">
                          &ldquo;{r.evidence}&rdquo;
                        </td>
                      </tr>
                    ))}
                    {analysis.users.map((u, i) => (
                      <tr key={`usr-${i}`}>
                        <td className="px-5 py-2.5 font-medium">{u.metric}</td>
                        <td className="px-5 py-2.5 font-mono">
                          {formatNumber(u.value, u.unit)}
                        </td>
                        <td className="px-5 py-2.5 text-ink-secondary">{u.period || "—"}</td>
                        <td className="px-5 py-2.5">
                          <Badge tone={u.claim_type === "actual" ? "success" : "neutral"}>
                            {u.claim_type}
                          </Badge>
                        </td>
                        <td className="px-5 py-2.5 font-mono">Slide {u.page}</td>
                        <td className="max-w-md px-5 py-2.5 text-ink-secondary">
                          &ldquo;{u.evidence}&rdquo;
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </motion.div>
        )}

        {activeTab === "assistant" && !readOnly && (
          <motion.div
            key="assistant"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            <Card className="p-4 space-y-3">
              <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={asking}
                    onClick={() => handleAsk(p)}
                    className="shrink-0 whitespace-nowrap rounded-full border border-border-subtle bg-bg-main px-3 py-1 text-xs font-medium text-ink-secondary hover:border-accent hover:text-ink-primary disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="h-52 space-y-2.5 overflow-y-auto rounded-lg border border-border-subtle bg-bg-main p-3.5">
                {messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-ink-secondary">
                    Ask a question about this pitch deck — answers & citations are saved in your browser cache.
                  </div>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={
                        m.role === "user"
                          ? "ml-auto max-w-xl rounded-lg bg-bg-secondary px-3 py-2 text-xs font-medium"
                          : "mr-auto max-w-2xl space-y-1.5 rounded-lg border border-border-subtle bg-bg-card px-3.5 py-2.5 text-xs leading-relaxed"
                      }
                    >
                      {m.error ? (
                        <div className="text-status-danger">{m.content}</div>
                      ) : m.role === "assistant" ? (
                        <FormattedText text={m.content} className="text-ink-primary" />
                      ) : (
                        <div>{m.content}</div>
                      )}
                      {m.sources && m.sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-1 text-[10px] text-ink-secondary">
                          <BookOpen className="h-3 w-3 text-accent" />
                          {m.sources.slice(0, 4).map((s) => (
                            <Badge key={s.chunk_id} tone="neutral">
                              Slide {s.page_number}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
                {asking && (
                  <div className="flex items-center gap-2 text-xs text-ink-secondary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                    Searching ChromaDB + BM25...
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAsk(question);
                }}
                className="flex items-center gap-2"
              >
                <Sparkles className="h-4 w-4 shrink-0 text-accent" />
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask any question about this pitch deck..."
                  disabled={asking}
                  className="flex-1 rounded-lg border border-border-subtle bg-bg-main px-3 py-2 text-xs text-ink-primary focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!question.trim() || asking}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Ask
                </button>
              </form>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lower Telemetry, Local Cache, Embeddings & Shareable Link Bar */}
      <Card className="bg-bg-secondary/50 px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-ink-secondary">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-accent" />
              Local Cache:{" "}
              <strong className="text-ink-primary">
                {cacheStats.cachedDecks} deck{cacheStats.cachedDecks === 1 ? "" : "s"}
              </strong>{" "}
              · {cacheStats.cachedQuestions} Q&As saved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-accent" />
              ChromaDB Embeddings:{" "}
              <strong className="text-ink-primary">
                {totalBackendChunks || analysis.total_chunks} chunks
              </strong>{" "}
              ({totalBackendDocs || 1} deck{(totalBackendDocs || 1) === 1 ? "" : "s"})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-status-success" />
              Pipeline: <strong className="text-ink-primary">all-MiniLM-L6-v2 + BM25 RRF</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline">Client Link:</span>
            <code className="rounded bg-bg-card px-2 py-0.5 font-mono text-[10px] text-ink-primary border border-border-subtle">
              /share/{analysis.document_id}
            </code>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
