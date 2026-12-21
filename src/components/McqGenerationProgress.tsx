"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { GenerationProgressUpdate } from "@/lib/ai";

export interface McqGenerationProgressProps {
  progress: GenerationProgressUpdate;
  startedAt: number;
  className?: string;
}

const WAITING_CEILING = 75;

export function McqGenerationProgress({
  progress,
  startedAt,
  className = "",
}: McqGenerationProgressProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const [displayPercent, setDisplayPercent] = useState<number>(progress.percent);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const isDone = progress.stage === "done";
  const isRetrying = progress.stage === "retrying";
  const isWaiting =
    progress.stage === "requesting" || progress.stage === "retrying";

  // Reset cleanly whenever a brand-new generation run starts
  useEffect(() => {
    setDisplayPercent(progress.percent);
    setElapsedSeconds(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt]);

  // Snap forward monotonically when real pipeline milestones arrive
  useEffect(() => {
    setDisplayPercent((prev) => {
      if (progress.stage === "done") return 100;
      return Math.max(prev, Math.min(100, progress.percent));
    });
  }, [progress.percent, progress.stage]);

  // Smooth asymptotic crawl from 25% toward 75% while waiting on the AI response
  useEffect(() => {
    if (!isWaiting) return;
    const interval = window.setInterval(() => {
      setDisplayPercent((prev) => {
        if (prev >= WAITING_CEILING) return prev;
        const remaining = WAITING_CEILING - prev;
        const step = Math.max(0.45, remaining * 0.085);
        return Math.min(WAITING_CEILING, Number((prev + step).toFixed(2)));
      });
    }, 450);

    return () => window.clearInterval(interval);
  }, [isWaiting]);

  // Live elapsed seconds timer (freezes cleanly at completion)
  useEffect(() => {
    if (isDone) {
      setElapsedSeconds(Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
      return;
    }
    const tick = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isDone, startedAt]);

  const roundedPercent = Math.round(displayPercent);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={`rounded-[18px] border px-4 py-3.5 text-white shadow-[0_8px_24px_rgba(22,22,24,0.16)] transition-colors duration-300 ${
        isDone
          ? "border-[#10b981]/45 bg-[#161618]"
          : isRetrying
            ? "border-[#d4f160]/35 bg-[#161618]"
            : "border-white/10 bg-[#161618]"
      } ${className}`}
    >
      {/* Top Row: Icon + Stage Message | Live % + Elapsed Seconds */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {isDone ? (
            <motion.span
              initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 460, damping: 24 }}
              className="inline-flex shrink-0 text-[#34d399]"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
            </motion.span>
          ) : (
            <Loader2
              className={`size-4 shrink-0 text-[#d4f160] ${
                reducedMotion ? "" : "animate-spin"
              }`}
              aria-hidden="true"
            />
          )}

          <span
            className={`truncate text-[12.5px] font-semibold leading-snug ${
              isDone ? "text-[#d4f160]" : "text-white"
            }`}
          >
            {progress.message}
          </span>
        </div>

        <div className="pw-num flex shrink-0 items-center gap-1.5 text-[12px] font-bold">
          <span className={isDone ? "text-[#34d399]" : "text-[#d4f160]"}>
            {roundedPercent}%
          </span>
          <span className="text-white/30" aria-hidden="true">
            •
          </span>
          <span className="text-white/60">{elapsedSeconds}s</span>
        </div>
      </div>

      {/* Bottom Track: Slim Progress Bar with Acid-Lime -> Lavender Fill & Moving Shimmer */}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={roundedPercent}
        aria-label={progress.message}
        className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
      >
        <motion.div
          initial={false}
          animate={{
            width: `${Math.max(4, Math.min(100, displayPercent))}%`,
            opacity:
              isRetrying && !reducedMotion ? [0.65, 1, 0.65] : 1,
          }}
          transition={{
            width: {
              duration: reducedMotion ? 0 : isDone ? 0.35 : 0.48,
              ease: [0.22, 1, 0.36, 1],
            },
            opacity:
              isRetrying && !reducedMotion
                ? { duration: 1.25, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.2 },
          }}
          className={`relative h-full overflow-hidden rounded-full ${
            isDone
              ? "bg-gradient-to-r from-[#10b981] via-[#34d399] to-[#d4f160]"
              : "bg-gradient-to-r from-[#d4f160] to-[#b8b2f3]"
          }`}
        >
          {/* Subtle moving shimmer while waiting on AI response */}
          {isWaiting && !reducedMotion ? (
            <motion.span
              aria-hidden="true"
              initial={{ x: "-100%" }}
              animate={{ x: "220%" }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
            />
          ) : null}

          {/* Brief emerald/lime sheen sweep on completion */}
          {isDone && !reducedMotion ? (
            <motion.span
              aria-hidden="true"
              initial={{ x: "-100%", opacity: 0.9 }}
              animate={{ x: "220%", opacity: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent"
            />
          ) : null}
        </motion.div>
      </div>
    </motion.div>
  );
}
