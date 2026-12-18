"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen, Loader2, Send, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api";
import { DocumentMetadata, SourceReference } from "@/types/pitchdeck";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DocumentSelector } from "@/components/DocumentSelector";
import { FormattedText } from "@/components/FormattedText";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: SourceReference[];
  error?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "What is the company's annual revenue?",
  "How many active users does it have?",
  "How much funding is requested?",
  "Which slides contain conflicting revenue figures?",
  "Summarize the business model.",
  "What financial information is missing?",
];

function AssistantContent() {
  const searchParams = useSearchParams();
  const initialDoc = searchParams.get("doc") || "";

  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialDoc);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const loadList = useCallback(async () => {
    const res = await apiClient.listDocuments();
    setDocuments(res.documents);
    if (!selectedId && res.documents.length > 0) {
      setSelectedId(res.documents[0].document_id);
    }
  }, [selectedId]);

  useEffect(() => {
    loadList().catch(() => {});
  }, [loadList]);

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || !selectedId || sending) return;

    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    setSending(true);

    try {
      const res = await apiClient.chatDocument(selectedId, q);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          sources: res.sources,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "Failed to get response.",
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            AI Document Assistant
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Ask questions grounded in ChromaDB semantic search + BM25 keyword retrieval with page citations.
          </p>
        </div>
        <DocumentSelector
          documents={documents}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            setMessages([]);
          }}
        />
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={!selectedId || sending}
            onClick={() => sendQuestion(q)}
            className="rounded-full border border-border-subtle bg-bg-card px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-accent hover:text-ink-primary disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <Card className="flex h-[560px] flex-col">
        <CardHeader
          title="Hybrid RAG Conversation"
          subtitle="Answers strictly reference retrieved slide chunks"
          action={<Badge tone="accent">ChromaDB + BM25 RRF</Badge>}
        />

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Sparkles className="h-7 w-7 text-accent" />
              <p className="mt-3 text-sm font-medium text-ink-primary">
                Ask anything about the selected pitch deck
              </p>
              <p className="mt-1 max-w-md text-xs text-ink-secondary">
                Select a suggested prompt above or type your own due-diligence question below.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={
                  msg.role === "user"
                    ? "ml-auto max-w-2xl rounded-xl bg-bg-secondary px-4 py-3 text-sm text-ink-primary"
                    : "mr-auto max-w-3xl space-y-3 rounded-xl border border-border-subtle bg-bg-main px-4 py-3.5 text-sm text-ink-primary"
                }
              >
                {msg.error ? (
                  <div className="text-status-danger">{msg.content}</div>
                ) : msg.role === "assistant" ? (
                  <FormattedText text={msg.content} />
                ) : (
                  <div>{msg.content}</div>
                )}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="border-t border-border-subtle pt-2.5">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                      <BookOpen className="h-3 w-3 text-accent" />
                      Source References
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {msg.sources.slice(0, 4).map((src) => (
                        <div
                          key={src.chunk_id}
                          className="rounded-lg border border-border-subtle bg-bg-card p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between font-medium text-ink-primary">
                            <span>Slide {src.page_number}</span>
                            <span className="font-mono text-[10px] text-ink-secondary">
                              RRF {src.score.toFixed(4)}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-ink-secondary">
                            {src.excerpt}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-ink-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              Searching hybrid index and generating grounded response...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="flex items-center gap-3 border-t border-border-subtle bg-bg-card p-4"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              selectedId
                ? "Ask about revenue, users, funding ask, or inconsistencies..."
                : "Upload a document first to start chatting..."
            }
            disabled={!selectedId || sending}
            className="flex-1 rounded-lg border border-border-subtle bg-bg-main px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-secondary focus:border-accent focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!selectedId || !input.trim() || sending}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white shadow-card transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </Card>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-ink-secondary">
          Loading AI assistant...
        </div>
      }
    >
      <AssistantContent />
    </Suspense>
  );
}
