import React from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: "bg-bg-secondary text-ink-secondary border-border-subtle",
  accent: "bg-accent-soft text-accent border-accent/20",
  success: "bg-[#EEF5F1] text-status-success border-status-success/20",
  warning: "bg-[#FAF3E8] text-status-warning border-status-warning/20",
  danger: "bg-[#FAEEEE] text-status-danger border-status-danger/20",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
        TONE_STYLES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
