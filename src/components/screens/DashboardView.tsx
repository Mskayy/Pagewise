"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ChevronDown,
  Clock,
  Database,
  FileUp,
  Layers,
  MoreVertical,
  Percent,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import {
  computeActivitySeries,
  computeDashboardMetrics,
  type ActivityPeriodKey,
  type TimeframeKey,
} from "@/lib/analytics";
import { usePagewise } from "@/context/PagewiseContext";

const TIMEFRAMES: TimeframeKey[] = ["All Time", "This Week", "Today"];
const ACTIVITY_PERIODS: ActivityPeriodKey[] = ["Monthly", "Weekly", "Semester"];

type BubbleFocus = "all" | "correct" | "incorrect" | "review";

export function DashboardView() {
  const router = useRouter();
  const {
    isHydrated,
    documents,
    mcqs,
    attempts,
    missedQuestionIds,
    setPracticePreset,
  } = usePagewise();

  const [timeframe, setTimeframe] = useState<TimeframeKey>("All Time");
  const [timeframeMenuOpen, setTimeframeMenuOpen] = useState(false);

  const [activityPeriod, setActivityPeriod] = useState<ActivityPeriodKey>("Monthly");
  const [activityMenuOpen, setActivityMenuOpen] = useState(false);
  const [selectedBarIndex, setSelectedBarIndex] = useState<number>(6);

  const [selectedBubble, setSelectedBubble] = useState<BubbleFocus>("all");
  const [activeDotCol, setActiveDotCol] = useState<number | null>(null);
  const [openCardMenu, setOpenCardMenu] = useState<string | null>(null);
  const [dateLabel, setDateLabel] = useState<string>("");

  const headerDropdownRef = useRef<HTMLDivElement>(null);
  const activityDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDateLabel(
      new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date())
    );
  }, []);

  const snapshot = useMemo(
    () => computeDashboardMetrics(documents, mcqs, attempts, timeframe),
    [attempts, documents, mcqs, timeframe]
  );

  const activity = useMemo(
    () => computeActivitySeries(attempts, activityPeriod),
    [attempts, activityPeriod]
  );

  useEffect(() => {
    setSelectedBarIndex(activity.activeIndex);
  }, [activity.activeIndex, activityPeriod]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      const t = e.target as Node;
      if (headerDropdownRef.current && !headerDropdownRef.current.contains(t)) {
        setTimeframeMenuOpen(false);
      }
      if (activityDropdownRef.current && !activityDropdownRef.current.contains(t)) {
        setActivityMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const activeBar = activity.bars[selectedBarIndex] ?? activity.bars[activity.activeIndex];
  const inspectedDot =
    activeDotCol !== null ? snapshot.dotMatrix[activeDotCol] : null;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-[30px] font-bold leading-[1.08] tracking-[-0.035em] text-[#161618] sm:text-[38px]">
            Study Overview
          </h1>
          <p className="mt-1.5 text-[13.5px] font-medium text-[#63656d]">
            Stay ready for your midterms and quizzes.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3.5 sm:justify-end">
          <span className="pw-num text-[12.5px] font-medium text-[#6a6c74]">
            {dateLabel}
          </span>

          <div ref={headerDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setTimeframeMenuOpen((v) => !v)}
              aria-expanded={timeframeMenuOpen}
              aria-haspopup="listbox"
              aria-label="Select overview timeframe"
              className="pw-focus inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[13.5px] font-semibold text-[#161618] shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#fafafa]"
            >
              <span>{timeframe}</span>
              <ChevronDown
                className={`size-4 text-[#161618] transition-transform duration-150 ${
                  timeframeMenuOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {timeframeMenuOpen ? (
              <div
                role="listbox"
                aria-label="Overview timeframe options"
                className="absolute right-0 top-[calc(100%+8px)] z-30 w-44 rounded-[18px] bg-white p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.12)] ring-1 ring-black/5"
              >
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    role="option"
                    aria-selected={timeframe === tf}
                    onClick={() => {
                      setTimeframe(tf);
                      setTimeframeMenuOpen(false);
                    }}
                    className={`pw-focus flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                      timeframe === tf
                        ? "bg-[#161618] font-semibold text-white"
                        : "text-[#161618] hover:bg-[#f2f3f5]"
                    }`}
                  >
                    <span>{tf}</span>
                    {timeframe === tf ? (
                      <span className="size-2 rounded-full bg-[#d4f160]" aria-hidden="true" />
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Direct Upload Prompt when IndexedDB is empty */}
      {isHydrated && documents.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-[24px] bg-[#19191b] p-5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.1)] sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#d4f160] text-[#161618]">
              <Database className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-bold text-white">
                Your local Study Library is empty
              </h2>
              <p className="mt-0.5 text-[12.5px] text-white/70">
                Upload a PDF, PPTX, DOCX, TXT, or MD file to extract pages locally and generate source-grounded MCQs.
              </p>
            </div>
          </div>

          <Link
            href="/library"
            className="pw-focus-dark inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#d4f160] px-4 py-2 text-[12.5px] font-bold text-[#161618] transition-colors hover:bg-[#ddf672]"
          >
            <FileUp className="size-3.5" aria-hidden="true" />
            <span>Upload Study Material</span>
          </Link>
        </div>
      ) : null}

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 xl:gap-5">
        {/* A. Left Tall White Card — Questions Practiced */}
        <section
          aria-labelledby="card-questions-practiced"
          className="flex flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-6 lg:col-span-5"
        >
          <div>
            {/* Card Header */}
            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                  <Zap className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <h2
                  id="card-questions-practiced"
                  className="text-[15px] font-semibold tracking-[-0.01em] text-[#161618]"
                >
                  Questions Practiced
                </h2>
              </div>

              <button
                type="button"
                onClick={() =>
                  setOpenCardMenu((prev) => (prev === "questions" ? null : "questions"))
                }
                aria-label="Questions Practiced quick actions"
                aria-expanded={openCardMenu === "questions"}
                className="pw-focus flex size-9 items-center justify-center rounded-full text-[#666870] transition-colors hover:bg-[#f3f4f6] hover:text-[#161618]"
              >
                <MoreVertical className="size-4" aria-hidden="true" />
              </button>

              {openCardMenu === "questions" ? (
                <div className="absolute right-0 top-10 z-20 w-48 rounded-[16px] bg-[#19191b] p-1.5 text-white shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenCardMenu(null);
                      setPracticePreset(
                        { docId: "all", targetedQuestionIds: undefined, autoStart: false },
                        true
                      );
                      router.push("/practice");
                    }}
                    className="pw-focus-dark flex w-full items-center justify-between rounded-[11px] px-3 py-2 text-left text-[12.5px] font-medium hover:bg-white/10"
                  >
                    <span>Start New Round</span>
                    <ArrowUpRight className="size-3.5 text-[#d4f160]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenCardMenu(null);
                      if (missedQuestionIds.length > 0) {
                        setPracticePreset(
                          {
                            docId: "all",
                            targetedQuestionIds: missedQuestionIds,
                            topicLabel: "Retry Incorrect",
                            autoStart: true,
                          },
                          true
                        );
                        router.push("/practice");
                      } else {
                        router.push("/results");
                      }
                    }}
                    className="pw-focus-dark flex w-full items-center justify-between rounded-[11px] px-3 py-2 text-left text-[12.5px] font-medium hover:bg-white/10"
                  >
                    <span>Retry Incorrect</span>
                    <ArrowUpRight className="size-3.5 text-[#b8b2f3]" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>

            {/* Large Metric Lockup */}
            <div className="mt-4 flex items-end gap-2.5">
              <span className="pw-num text-[38px] font-bold leading-none tracking-[-0.035em] text-[#161618] sm:text-[42px]">
                {snapshot.questionsPracticed}
              </span>
              <div className="flex flex-col items-start pb-0.5">
                <span className="pw-num rounded-full bg-[#d4f160] px-2.5 py-0.5 text-[11px] font-bold leading-tight text-[#161618]">
                  {snapshot.questionsDelta}
                </span>
                <span className="mt-0.5 text-[12px] font-medium text-[#70727a]">
                  mcqs answered
                </span>
              </div>
            </div>

            {/* Overlapping Proportional Bubble Cluster */}
            <div className="mt-6">
              <div
                className="relative mx-auto h-[242px] w-full max-w-[292px]"
                role="group"
                aria-label="Proportional breakdown of practiced questions"
              >
                {/* Lavender Bubble — Correct */}
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBubble((b) => (b === "correct" ? "all" : "correct"))
                  }
                  aria-pressed={selectedBubble === "correct"}
                  className={`pw-focus absolute left-0 top-1 flex size-[168px] flex-col items-center justify-center rounded-full bg-[#b8b2f3] text-[#161618] transition-transform duration-200 hover:scale-[1.02] ${
                    selectedBubble !== "all" && selectedBubble !== "correct"
                      ? "opacity-55"
                      : "opacity-100"
                  }`}
                >
                  <span className="pw-num text-[34px] font-bold leading-none tracking-[-0.03em]">
                    {snapshot.bubbles.correct}
                  </span>
                  <span className="mt-1 text-[12px] font-semibold text-[#161618]/75">
                    Correct
                  </span>
                </button>

                {/* Charcoal Bubble — Incorrect */}
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBubble((b) => (b === "incorrect" ? "all" : "incorrect"))
                  }
                  aria-pressed={selectedBubble === "incorrect"}
                  className={`pw-focus absolute right-0 top-5 z-10 flex size-[140px] flex-col items-center justify-center rounded-full border-[3.5px] border-white bg-[#19191b] text-white transition-transform duration-200 hover:scale-[1.02] ${
                    selectedBubble !== "all" && selectedBubble !== "incorrect"
                      ? "opacity-55"
                      : "opacity-100"
                  }`}
                >
                  <span className="pw-num text-[28px] font-bold leading-none tracking-[-0.03em]">
                    {snapshot.bubbles.incorrect}
                  </span>
                  <span className="mt-1 text-[11.5px] font-medium text-white/75">
                    Incorrect
                  </span>
                </button>

                {/* Acid Lime Bubble — Pending/Review */}
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBubble((b) => (b === "review" ? "all" : "review"))
                  }
                  aria-pressed={selectedBubble === "review"}
                  className={`pw-focus absolute bottom-1 left-[32%] z-20 flex size-[114px] flex-col items-center justify-center rounded-full border-[4px] border-white bg-[#d4f160] text-[#161618] transition-transform duration-200 hover:scale-[1.03] ${
                    selectedBubble !== "all" && selectedBubble !== "review"
                      ? "opacity-55"
                      : "opacity-100"
                  }`}
                >
                  <span className="pw-num text-[24px] font-bold leading-none tracking-[-0.03em]">
                    {snapshot.bubbles.review}
                  </span>
                  <span className="mt-1 text-[10.5px] font-semibold text-[#161618]/80">
                    Pending/Review
                  </span>
                </button>
              </div>

              <div className="mt-1 flex min-h-[24px] items-center justify-between text-[11.5px] text-[#666870]">
                <span>
                  {selectedBubble === "correct"
                    ? snapshot.questionsPracticed > 0
                      ? `${Math.round((snapshot.bubbles.correct / snapshot.questionsPracticed) * 100)}% verified accurate`
                      : "Complete a quiz round to track accuracy"
                    : selectedBubble === "incorrect"
                      ? `${missedQuestionIds.length} active missed questions queued`
                      : selectedBubble === "review"
                        ? `${snapshot.bubbles.review} bank MCQs still unmastered`
                        : "Tap a bubble to inspect IndexedDB status"}
                </span>
                {selectedBubble !== "all" ? (
                  <Link
                    href={selectedBubble === "incorrect" ? "/results" : "/practice"}
                    className="pw-focus font-semibold text-[#161618] underline decoration-[#d4f160] decoration-2 underline-offset-2"
                  >
                    {selectedBubble === "incorrect" ? "Retry now" : "Practice"}
                  </Link>
                ) : null}
              </div>
            </div>
          </div>

          {/* Three Horizontal Subject Progress Bars */}
          <div className="mt-4 space-y-3.5 border-t border-black/[0.04] pt-4">
            {snapshot.subjectShares.map((item) => {
              const barColor =
                item.tone === "lavender"
                  ? "bg-[#b8b2f3]"
                  : item.tone === "charcoal"
                    ? "bg-[#161618]"
                    : "bg-[#d4f160]";

              return (
                <div key={item.subject}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="pw-num flex items-baseline gap-0.5">
                      <span className="text-[23px] font-bold leading-none tracking-[-0.02em] text-[#161618]">
                        {item.share}
                      </span>
                      <span className="text-[12.5px] font-medium text-[#7b7d85]">%</span>
                    </div>
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-[12.5px] font-semibold text-[#161618]">
                        {item.subject}
                      </span>
                      <span
                        className={`size-2 shrink-0 rounded-full ${barColor}`}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#f1f2f4]">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${item.share}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right 7-Column Bento Cluster */}
        <div className="flex flex-col gap-4 lg:col-span-7 xl:gap-5">
          {/* Top Sub-Grid: Stacked Middle Cards + Readiness Index */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 xl:gap-5">
            {/* B. Top Middle — Two Vertically Stacked White Metric Cards */}
            <div className="flex flex-col justify-between gap-4 md:col-span-6 xl:gap-5">
              {/* Card A — Overall Accuracy */}
              <section
                aria-labelledby="card-overall-accuracy"
                className="relative flex flex-1 flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                      <Target className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <h2
                      id="card-overall-accuracy"
                      className="text-[15px] font-semibold tracking-[-0.01em] text-[#161618]"
                    >
                      Overall Accuracy
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenCardMenu((prev) => (prev === "accuracy" ? null : "accuracy"))
                    }
                    aria-label="Overall Accuracy options"
                    aria-expanded={openCardMenu === "accuracy"}
                    className="pw-focus flex size-8 items-center justify-center rounded-full text-[#666870] hover:bg-[#f3f4f6] hover:text-[#161618]"
                  >
                    <MoreVertical className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {openCardMenu === "accuracy" ? (
                  <div className="absolute right-4 top-12 z-20 w-44 rounded-[16px] bg-[#19191b] p-1.5 text-white shadow-xl">
                    <Link
                      href="/results"
                      onClick={() => setOpenCardMenu(null)}
                      className="pw-focus-dark flex items-center justify-between rounded-[11px] px-3 py-2 text-[12.5px] font-medium hover:bg-white/10"
                    >
                      <span>Topic Breakdown</span>
                      <ArrowUpRight className="size-3.5 text-[#d4f160]" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}

                <div className="mt-6 flex items-end justify-between">
                  <div className="pw-num flex items-baseline">
                    <span className="text-[36px] font-bold leading-none tracking-[-0.03em] text-[#161618]">
                      {snapshot.overallAccuracy}
                    </span>
                    <span className="ml-1 text-[14px] font-medium text-[#70727a]">%</span>
                  </div>

                  <div className="text-right">
                    <span className="block text-[11.5px] font-medium text-[#70727a]">
                      All-time
                    </span>
                    <span className="pw-num text-[13.5px] font-bold text-[#161618]">
                      {snapshot.averageAccuracy}%
                    </span>
                  </div>
                </div>
              </section>

              {/* Card B — Study Sessions */}
              <section
                aria-labelledby="card-study-sessions"
                className="relative flex flex-1 flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                      <Clock className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <h2
                      id="card-study-sessions"
                      className="text-[15px] font-semibold tracking-[-0.01em] text-[#161618]"
                    >
                      Study Sessions
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenCardMenu((prev) => (prev === "sessions" ? null : "sessions"))
                    }
                    aria-label="Study Sessions options"
                    aria-expanded={openCardMenu === "sessions"}
                    className="pw-focus flex size-8 items-center justify-center rounded-full text-[#666870] hover:bg-[#f3f4f6] hover:text-[#161618]"
                  >
                    <MoreVertical className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {openCardMenu === "sessions" ? (
                  <div className="absolute right-4 top-12 z-20 w-44 rounded-[16px] bg-[#19191b] p-1.5 text-white shadow-xl">
                    <Link
                      href="/practice"
                      onClick={() => setOpenCardMenu(null)}
                      className="pw-focus-dark flex items-center justify-between rounded-[11px] px-3 py-2 text-[12.5px] font-medium hover:bg-white/10"
                    >
                      <span>Launch Round</span>
                      <ArrowUpRight className="size-3.5 text-[#d4f160]" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}

                <div className="mt-6 flex items-end justify-between">
                  <div className="pw-num flex items-baseline">
                    <span className="text-[36px] font-bold leading-none tracking-[-0.03em] text-[#161618]">
                      {snapshot.studySessions}
                    </span>
                    <span className="ml-1.5 text-[14px] font-medium text-[#70727a]">
                      {snapshot.studySessions === 1 ? "round" : "rounds"}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="block text-[11.5px] font-medium text-[#70727a]">
                      Focused
                    </span>
                    <span className="pw-num text-[13.5px] font-bold text-[#161618]">
                      {snapshot.activeMinutesLabel}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            {/* C. Top Right — Readiness Index with Lavender Dot-Matrix Visualization */}
            <section
              aria-labelledby="card-readiness-index"
              className="relative flex flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] md:col-span-6"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                      <Percent className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <h2
                      id="card-readiness-index"
                      className="text-[15px] font-semibold tracking-[-0.01em] text-[#161618]"
                    >
                      Readiness Index
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenCardMenu((prev) => (prev === "readiness" ? null : "readiness"))
                    }
                    aria-label="Readiness Index options"
                    aria-expanded={openCardMenu === "readiness"}
                    className="pw-focus flex size-8 items-center justify-center rounded-full text-[#666870] hover:bg-[#f3f4f6] hover:text-[#161618]"
                  >
                    <MoreVertical className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {openCardMenu === "readiness" ? (
                  <div className="absolute right-4 top-12 z-20 w-48 rounded-[16px] bg-[#19191b] p-1.5 text-white shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenCardMenu(null);
                        setPracticePreset(
                          {
                            docId: "all",
                            difficulty: "hard",
                            targetedQuestionIds: undefined,
                            autoStart: true,
                          },
                          true
                        );
                        router.push("/practice");
                      }}
                      className="pw-focus-dark flex w-full items-center justify-between rounded-[11px] px-3 py-2 text-left text-[12.5px] font-medium hover:bg-white/10"
                    >
                      <span>Drill Hard Topics</span>
                      <ArrowUpRight className="size-3.5 text-[#d4f160]" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}

                {/* Score + Lime Delta Badge */}
                <div className="mt-4 flex items-end justify-between gap-2">
                  <div className="flex items-end gap-2">
                    <span className="pw-num text-[38px] font-bold leading-none tracking-[-0.035em] text-[#161618]">
                      {snapshot.readinessIndex}
                    </span>
                    <div className="flex flex-col items-start pb-0.5">
                      <span className="pw-num rounded-full bg-[#d4f160] px-2 py-0.5 text-[11px] font-bold leading-tight text-[#161618]">
                        {snapshot.readinessDelta}
                      </span>
                      <span className="mt-0.5 text-[12.5px] font-medium text-[#70727a]">
                        %
                      </span>
                    </div>
                  </div>

                  <div className="min-h-[24px] text-right">
                    {inspectedDot ? (
                      <span className="pw-num inline-block rounded-full bg-[#f3f2fd] px-2.5 py-1 text-[11px] font-semibold text-[#161618]">
                        {inspectedDot.label}: {inspectedDot.mastery}%
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[#7b7d85]">
                        {mcqs.length} bank MCQs
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Crisp Lavender Dot-Matrix Bar Visualization */}
              <div
                className="mt-6 grid grid-cols-11 items-end gap-1.5 sm:gap-2"
                role="group"
                aria-label="Topic mastery dot-matrix chart"
              >
                {snapshot.dotMatrix.map((col, colIdx) => {
                  const isSelected = activeDotCol === colIdx;
                  return (
                    <button
                      key={`${col.label}-${colIdx}`}
                      type="button"
                      onMouseEnter={() => setActiveDotCol(colIdx)}
                      onFocus={() => setActiveDotCol(colIdx)}
                      onClick={() =>
                        setActiveDotCol((prev) => (prev === colIdx ? null : colIdx))
                      }
                      aria-label={`${col.label}: ${col.mastery}% mastery`}
                      className="pw-focus group flex flex-col-reverse items-center gap-1.5 rounded-full py-1"
                    >
                      {[1, 2, 3, 4, 5, 6].map((rowLevel) => {
                        const active = rowLevel <= col.level;
                        let dotStyle = "bg-transparent";
                        if (active) {
                          if (isSelected) {
                            dotStyle = "bg-[#161618]";
                          } else if (col.mastery === 0) {
                            dotStyle = "bg-[#ecebfa]";
                          } else if (rowLevel === col.level) {
                            dotStyle = "bg-[#b8b2f3]";
                          } else if (rowLevel >= col.level - 2) {
                            dotStyle = "bg-[#c8c3f6]";
                          } else {
                            dotStyle = "bg-[#dcd9fa]";
                          }
                        }
                        return (
                          <span
                            key={rowLevel}
                            className={`size-2.5 rounded-full transition-colors duration-150 sm:size-3 ${dotStyle}`}
                            aria-hidden="true"
                          />
                        );
                      })}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* D. Bottom Right — Dark Charcoal Feature Card (#19191b) — Practice Activity */}
          <section
            aria-labelledby="card-practice-activity"
            className="rounded-[24px] bg-[#19191b] p-5 text-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] sm:p-6"
          >
            {/* Header + Interactive Period Dropdown Pill */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-white/[0.08] text-white">
                  <Layers className="size-[17px]" strokeWidth={1.85} aria-hidden="true" />
                </span>
                <h2
                  id="card-practice-activity"
                  className="text-[15px] font-semibold tracking-[-0.01em] text-white"
                >
                  Practice Activity
                </h2>
              </div>

              <div ref={activityDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setActivityMenuOpen((v) => !v)}
                  aria-expanded={activityMenuOpen}
                  aria-haspopup="listbox"
                  aria-label="Select practice activity period"
                  className="pw-focus-dark inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 py-1.5 text-[12.5px] font-medium text-white/90 transition-colors hover:bg-white/[0.15]"
                >
                  <span>{activityPeriod}</span>
                  <ChevronDown
                    className={`size-3.5 text-white/75 transition-transform duration-150 ${
                      activityMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {activityMenuOpen ? (
                  <div
                    role="listbox"
                    aria-label="Activity period options"
                    className="absolute right-0 top-[calc(100%+6px)] z-30 w-36 rounded-[16px] bg-[#242428] p-1.5 shadow-2xl ring-1 ring-white/10"
                  >
                    {ACTIVITY_PERIODS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        role="option"
                        aria-selected={activityPeriod === p}
                        onClick={() => {
                          setActivityPeriod(p);
                          setActivityMenuOpen(false);
                        }}
                        className={`pw-focus-dark flex w-full items-center justify-between rounded-[11px] px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                          activityPeriod === p
                            ? "bg-[#d4f160] font-bold text-[#161618]"
                            : "text-white/85 hover:bg-white/10"
                        }`}
                      >
                        <span>{p}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Two Headline Statistics with Vertical Pill Bars */}
            <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-wrap items-start gap-7 sm:gap-11">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-7 w-2 shrink-0 rounded-full bg-[#d4f160]"
                      aria-hidden="true"
                    />
                    <span className="pw-num text-[28px] font-bold leading-none tracking-[-0.03em] text-white sm:text-[32px]">
                      {selectedBarIndex === activity.activeIndex
                        ? activity.accuracyHeadline
                        : activeBar.accuracyValue}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] font-medium text-white/60">
                    Accuracy
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-7 w-2 shrink-0 rounded-full bg-[#b8b2f3]"
                      aria-hidden="true"
                    />
                    <span className="pw-num text-[28px] font-bold leading-none tracking-[-0.03em] text-white sm:text-[32px]">
                      {selectedBarIndex === activity.activeIndex
                        ? activity.focusedHeadline
                        : activeBar.focusedValue}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] font-medium text-white/60">
                    Focused
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1 text-[11.5px] font-medium text-white/70">
                <Sparkles className="size-3 text-[#d4f160]" aria-hidden="true" />
                <span>{activeBar.label} selected</span>
              </span>
            </div>

            {/* Stylized Rounded Paired Bar Chart */}
            <div
              className="mt-6 grid grid-cols-7 items-end gap-1.5 sm:gap-3"
              role="group"
              aria-label="Paired accuracy and focused time bars by period"
            >
              {activity.bars.map((bar, idx) => {
                const isActive = idx === selectedBarIndex;
                return (
                  <button
                    key={`${bar.label}-${idx}`}
                    type="button"
                    onClick={() => setSelectedBarIndex(idx)}
                    aria-pressed={isActive}
                    aria-label={`${bar.label}: ${bar.accuracyValue} accuracy, ${bar.focusedValue} focused`}
                    className="pw-focus-dark group flex flex-col items-center rounded-[16px] pt-1 transition-opacity"
                  >
                    <div className="flex h-[126px] w-full items-end justify-center gap-1 sm:h-[138px] sm:gap-1.5">
                      <span
                        className={`w-3 rounded-full transition-transform duration-200 group-hover:-translate-y-0.5 sm:w-5 ${
                          isActive ? "bg-[#d4f160]" : "pw-hatch-lime ring-1 ring-white/[0.06]"
                        }`}
                        style={{ height: `${bar.accuracyHeight}%` }}
                        aria-hidden="true"
                      />
                      <span
                        className={`w-3 rounded-full transition-transform duration-200 group-hover:-translate-y-0.5 sm:w-5 ${
                          isActive
                            ? "bg-[#b8b2f3]"
                            : "pw-hatch-lavender ring-1 ring-white/[0.06]"
                        }`}
                        style={{ height: `${bar.focusHeight}%` }}
                        aria-hidden="true"
                      />
                    </div>

                    <span
                      className={`mt-2.5 inline-flex items-center gap-0.5 text-[11px] sm:text-[12px] ${
                        isActive
                          ? "font-bold text-white"
                          : "font-medium text-white/50 group-hover:text-white/80"
                      }`}
                    >
                      <span>{bar.label}</span>
                      {isActive ? (
                        <ArrowUpRight className="size-3 text-[#d4f160]" aria-hidden="true" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
