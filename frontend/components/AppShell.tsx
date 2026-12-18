"use client";

import React from "react";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full flex-col bg-bg-main text-ink-primary">
      <main className="w-full flex-1 px-4 py-4 sm:px-6 sm:py-5">
        {children}
      </main>

      {/* Subtle lower-left watermark */}
      <div className="pointer-events-none fixed bottom-2.5 left-4 z-20 select-none text-[11px] font-medium tracking-wide text-ink-secondary/60">
        Created by PitchDeck AI
      </div>
    </div>
  );
}
