"use client";

import React from "react";
import { DocumentMetadata } from "@/types/pitchdeck";

export function DocumentSelector({
  documents,
  selectedId,
  onSelect,
}: {
  documents: DocumentMetadata[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  if (!documents.length) {
    return null;
  }

  return (
    <div className="flex items-center gap-2.5">
      <label
        htmlFor="doc-selector"
        className="text-xs font-medium text-ink-secondary"
      >
        Active Deck:
      </label>
      <select
        id="doc-selector"
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="rounded-lg border border-border-subtle bg-bg-card px-3 py-1.5 text-sm font-medium text-ink-primary shadow-card focus:border-accent focus:outline-none"
      >
        {documents.map((doc) => (
          <option key={doc.document_id} value={doc.document_id}>
            {doc.company_name ? `${doc.company_name} — ` : ""}
            {doc.filename} ({doc.status})
          </option>
        ))}
      </select>
    </div>
  );
}
