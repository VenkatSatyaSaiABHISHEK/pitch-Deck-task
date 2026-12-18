"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Database,
  FileText,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Volume2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";

interface TourScene {
  id: number;
  title: string;
  subtitle: string;
  narration: string;
  tag: string;
  durationMs: number;
}

const SCENES: TourScene[] = [
  {
    id: 0,
    tag: "01 · Upload & Parse",
    title: "Drop Any Startup Pitch Deck PDF",
    subtitle: "PyMuPDF + pdfplumber extract every slide with exact page citations.",
    narration:
      "Welcome to PitchDeck AI. Drop any startup pitch deck PDF, and our engine extracts every slide, metric, and financial claim in seconds.",
    durationMs: 6500,
  },
  {
    id: 1,
    tag: "02 · Hybrid RAG & Vector Search",
    title: "Indexed in ChromaDB + BM25 Fusion",
    subtitle: "Local all-MiniLM-L6-v2 embeddings paired with keyword precision.",
    narration:
      "Every slide is chunked, embedded locally into ChromaDB, and paired with BM25 keyword search so nothing gets missed or hallucinated.",
    durationMs: 6500,
  },
  {
    id: 2,
    tag: "03 · Deterministic Audit",
    title: "Catch Hidden Numerical Conflicts",
    subtitle: "Automatically flags contradictory revenue, user, and funding claims across slides.",
    narration:
      "Our deterministic audit engine compares claims across slides, catching hidden contradictions like conflicting annual revenue or user counts automatically.",
    durationMs: 7000,
  },
  {
    id: 3,
    tag: "04 · Shareable Client Link",
    title: "One-Click Client Intelligence Dashboard",
    subtitle: "Share a live, interactive dashboard link with investors or founders.",
    narration:
      "Finally, PitchDeck AI generates a clean, shareable client dashboard where your team or investors can inspect charts, export reports, and ask AI questions.",
    durationMs: 7000,
  },
];

export function ProductTour3D() {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [voiceMode, setVoiceMode] = useState<"kokoro" | "browser">("kokoro");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Record<number, string>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopPlayback = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      Object.values(audioCacheRef.current).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const advanceScene = (currentIdx: number, playNext: (nextIdx: number) => void) => {
    if (currentIdx < SCENES.length - 1) {
      const next = currentIdx + 1;
      setSceneIdx(next);
      playNext(next);
    } else {
      setIsPlaying(false);
    }
  };

  const playWithBrowserSpeech = (idx: number) => {
    setVoiceMode("browser");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(SCENES[idx].narration);
      utter.rate = 1.03;
      utter.onend = () => advanceScene(idx, playSceneAudio);
      utter.onerror = () => {
        timerRef.current = setTimeout(
          () => advanceScene(idx, playSceneAudio),
          SCENES[idx].durationMs
        );
      };
      window.speechSynthesis.speak(utter);
    } else {
      timerRef.current = setTimeout(
        () => advanceScene(idx, playSceneAudio),
        SCENES[idx].durationMs
      );
    }
  };

  const playSceneAudio = async (idx: number) => {
    stopPlayback();

    try {
      let blobUrl = audioCacheRef.current[idx];
      if (!blobUrl) {
        setLoadingAudio(true);
        const res = await fetch("/api/voiceover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: SCENES[idx].narration,
            voice: "af_sarah",
            speed: 1.05,
          }),
        });
        if (!res.ok) {
          throw new Error("Kokoro-82M files not configured");
        }
        const blob = await res.blob();
        blobUrl = URL.createObjectURL(blob);
        audioCacheRef.current[idx] = blobUrl;
        setLoadingAudio(false);
      }

      setVoiceMode("kokoro");
      const audio = new Audio(blobUrl);
      audioRef.current = audio;
      audio.onended = () => advanceScene(idx, playSceneAudio);
      await audio.play();
    } catch {
      setLoadingAudio(false);
      playWithBrowserSpeech(idx);
    }
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopPlayback();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      playSceneAudio(sceneIdx);
    }
  };

  const selectScene = (idx: number) => {
    setSceneIdx(idx);
    if (isPlaying) {
      playSceneAudio(idx);
    } else {
      stopPlayback();
    }
  };

  const activeScene = SCENES[sceneIdx];
  const progressPercent = ((sceneIdx + 1) / SCENES.length) * 100;

  return (
    <div className="rounded-xl border border-border-subtle bg-bg-card p-5 shadow-card">
      <div className="flex flex-col justify-between gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-center">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-ink-primary">
              PitchDeck AI — 3D Product Video
            </span>
            <Badge tone="accent">
              {voiceMode === "kokoro" ? "Kokoro-82M Voice" : "AI Voice Narration"}
            </Badge>
          </div>
          <p className="text-xs text-ink-secondary">
            Automated walkthrough of PDF extraction, ChromaDB RAG, conflict audit, and client sharing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            disabled={loadingAudio}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white shadow-card hover:opacity-90 disabled:opacity-60"
          >
            {loadingAudio ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Preparing Audio...
              </>
            ) : isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause Video
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Play 3D Video
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              setIsPlaying(false);
              setSceneIdx(0);
            }}
            title="Restart video"
            className="rounded-lg border border-border-subtle bg-bg-card p-2 text-ink-secondary hover:bg-bg-secondary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Video Progress Bar */}
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-bg-secondary">
        <motion.div
          className="h-full bg-accent"
          animate={{ width: `${progressPercent}%` }}
          transition={{ duration: 0.35 }}
        />
      </div>

      {/* 3D Stage */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
        {/* Left: 3D Perspective Animated Viewport */}
        <div
          className="relative flex h-64 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-bg-main p-6 lg:col-span-7"
          style={{ perspective: "1200px" }}
        >
          <AnimatePresence mode="wait">
            {sceneIdx === 0 && (
              <motion.div
                key="s0"
                initial={{ opacity: 0, rotateX: 28, rotateY: -24, scale: 0.88 }}
                animate={{
                  opacity: 1,
                  rotateX: [8, 12, 8],
                  rotateY: [-10, -5, -10],
                  scale: 1,
                }}
                exit={{ opacity: 0, rotateY: 18, scale: 0.92 }}
                transition={{ duration: 3, repeat: Infinity, repeatType: "mirror" }}
                className="w-72 rounded-xl border border-border-subtle bg-bg-card p-5 shadow-elevated"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-ink-primary">
                      Series_A_Deck.pdf
                    </div>
                    <div className="text-[11px] text-ink-secondary">12 Slides · PyMuPDF</div>
                  </div>
                </div>
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 1.4, repeat: Infinity, repeatType: "reverse" }}
                  className="mt-4 h-1.5 rounded-full bg-accent"
                />
                <div className="mt-3 flex justify-between text-[10px] text-ink-secondary">
                  <span>Extracting Revenue & Users</span>
                  <span>100%</span>
                </div>
              </motion.div>
            )}

            {sceneIdx === 1 && (
              <motion.div
                key="s1"
                initial={{ opacity: 0, rotateX: -18, rotateY: 20, scale: 0.9 }}
                animate={{
                  opacity: 1,
                  rotateX: [6, 10, 6],
                  rotateY: [10, 4, 10],
                  scale: 1,
                }}
                exit={{ opacity: 0, rotateX: 15, scale: 0.92 }}
                transition={{ duration: 3, repeat: Infinity, repeatType: "mirror" }}
                className="grid w-80 grid-cols-2 gap-3"
                style={{ transformStyle: "preserve-3d" }}
              >
                {["ChromaDB Vectors", "BM25 Keywords", "all-MiniLM-L6-v2", "RRF Ranking"].map(
                  (label, i) => (
                    <motion.div
                      key={label}
                      initial={{ y: 10, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: i * 0.12 }}
                      className="rounded-lg border border-border-subtle bg-bg-card p-3 shadow-card"
                    >
                      <Database className="h-4 w-4 text-accent" />
                      <div className="mt-1.5 text-xs font-semibold text-ink-primary">
                        {label}
                      </div>
                      <div className="text-[10px] text-status-success">Active</div>
                    </motion.div>
                  )
                )}
              </motion.div>
            )}

            {sceneIdx === 2 && (
              <motion.div
                key="s2"
                initial={{ opacity: 0, rotateY: -25, scale: 0.9 }}
                animate={{
                  opacity: 1,
                  rotateX: [6, 10, 6],
                  rotateY: [-8, -2, -8],
                  scale: 1,
                }}
                exit={{ opacity: 0, rotateY: 20, scale: 0.92 }}
                transition={{ duration: 3, repeat: Infinity, repeatType: "mirror" }}
                className="w-80 space-y-2.5 rounded-xl border border-status-danger/30 bg-bg-card p-4 shadow-elevated"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-status-danger">
                    <AlertTriangle className="h-4 w-4" />
                    Annual Revenue Conflict
                  </span>
                  <Badge tone="danger">High</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-bg-main p-2.5">
                    <div className="text-[10px] text-ink-secondary">Slide 4</div>
                    <div className="font-mono font-semibold text-ink-primary">$500,000</div>
                  </div>
                  <div className="rounded-lg bg-[#FAEEEE] p-2.5">
                    <div className="text-[10px] text-status-danger">Slide 9</div>
                    <div className="font-mono font-semibold text-status-danger">$300,000</div>
                  </div>
                </div>
              </motion.div>
            )}

            {sceneIdx === 3 && (
              <motion.div
                key="s3"
                initial={{ opacity: 0, rotateX: 20, rotateY: 16, scale: 0.9 }}
                animate={{
                  opacity: 1,
                  rotateX: [6, 10, 6],
                  rotateY: [6, 2, 6],
                  scale: 1,
                }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 3, repeat: Infinity, repeatType: "mirror" }}
                className="w-80 space-y-3 rounded-xl border border-border-subtle bg-bg-card p-4 shadow-elevated"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-primary">
                    Client Dashboard Ready
                  </span>
                  <Share2 className="h-4 w-4 text-accent" />
                </div>
                <div className="rounded-lg border border-border-subtle bg-bg-main px-3 py-2 font-mono text-[11px] text-ink-primary">
                  /share/doc_5e43cf0348a0
                </div>
                <div className="flex items-center gap-2 text-[11px] text-status-success">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Charts, JSON/CSV & Ask AI enabled</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Scene Stepper & Narration Script */}
        <div className="space-y-3 lg:col-span-5">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">
              {activeScene.tag}
            </div>
            <h3 className="text-base font-semibold text-ink-primary">{activeScene.title}</h3>
            <p className="text-xs text-ink-secondary">{activeScene.subtitle}</p>
          </div>

          <div className="rounded-lg border border-border-subtle bg-bg-main p-3 text-xs leading-relaxed text-ink-primary">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
              <Volume2 className="h-3 w-3 text-accent" />
              Narration Caption
            </div>
            &ldquo;{activeScene.narration}&rdquo;
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => selectScene(s.id)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  s.id === sceneIdx
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border-subtle bg-bg-card text-ink-secondary hover:text-ink-primary"
                }`}
              >
                Step {s.id + 1}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
