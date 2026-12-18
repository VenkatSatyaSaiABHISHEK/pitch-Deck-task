"use client";

import React, { useEffect, useState } from "react";

export function AnimatedNumber({
  value,
  formatter,
  durationMs = 650,
}: {
  value: number;
  formatter?: (n: number) => string;
  durationMs?: number;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const target = value;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / durationMs, 1);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(target * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  if (formatter) {
    return <>{formatter(Math.round(display))}</>;
  }
  return <>{Math.round(display).toLocaleString("en-US")}</>;
}
