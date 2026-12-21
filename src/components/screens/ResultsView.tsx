"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import {
  formatDifficultyLabel,
  formatDuration,
  formatRelativeTime,
  formatUnitCitation,
  type McqItem,
} from "@/lib/schemas";
import { usePagewise } from "@/context/PagewiseContext";
import { HoldToDeleteButton } from "@/components/HoldToDeleteButton";

export function ResultsView() {
  const router = useRouter();
  const {
    isHydrated,
    documents,
    attempts,
    mcqs,
    weakTopics,
    strongTopics,
    missedQuestionIds,
    setPracticePreset,
    removePracticeAttempt,
  } = usePagewise();

  const [expandedAttemptIds, setExpandedAttemptIds] = useState<string[]>([]);

  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const summaryStats = useMemo(() => {
    if (attempts.length === 0) {
      return {
        totalCorrect: 0,
        totalQuestions: 0,
        avgAccuracy: 0,
        practiceAcc: 0,
        examAcc: 0,
      };
    }
    const totalCorrect = attempts.reduce((acc, a) => acc + a.correctCount, 0);
    const totalQuestions = attempts.reduce((acc, a) => acc + a.totalQuestions, 0);
    const avgAccuracy =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

    const practiceRounds = attempts.filter((a) => a.mode === "practice");
    const examRounds = attempts.filter((a) => a.mode === "exam");

    const calcRate = (list: typeof attempts) => {
      const c = list.reduce((s, a) => s + a.correctCount, 0);
      const t = list.reduce((s, a) => s + a.totalQuestions, 0);
      return t > 0 ? Math.round((c / t) * 100) : 0;
    };

    return {
      totalCorrect,
      totalQuestions,
      avgAccuracy,
      practiceAcc: practiceRounds.length > 0 ? calcRate(practiceRounds) : 0,
      examAcc: examRounds.length > 0 ? calcRate(examRounds) : 0,
    };
  }, [attempts]);

  const missedQueue: McqItem[] = useMemo(() => {
    const idSet = new Set(missedQuestionIds);
    return mcqs.filter((q) => idSet.has(q.id));
  }, [mcqs, missedQuestionIds]);

  function toggleAttemptExpand(id: string) {
    setExpandedAttemptIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function launchRetryIncorrect() {
    if (missedQueue.length === 0) return;
    setPracticePreset(
      {
        docId: "all",
        difficulty: missedQueue[0].difficulty,
        targetedQuestionIds: missedQueue.map((q) => q.id),
        topicLabel: "Retry Incorrect Queue",
        autoStart: true,
      },
      true
    );
    router.push("/practice");
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-[28px] font-bold leading-[1.1] tracking-[-0.035em] text-[#161618] sm:text-[36px]">
            Results &amp; Diagnostics
          </h1>
          <p className="mt-1 text-[13.5px] font-medium text-[#63656d]">
            Computed live from your local IndexedDB attempts—isolate weak syllabus units and retry missed items.
          </p>
        </div>

        <button
          type="button"
          disabled={missedQueue.length === 0}
          onClick={launchRetryIncorrect}
          className="pw-focus inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-full bg-[#161618] px-5 py-2.5 text-[13px] font-bold text-white transition-transform duration-150 hover:bg-[#26262a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RotateCcw className="size-4 text-[#d4f160]" aria-hidden="true" />
          <span>Retry Incorrect ({missedQueue.length})</span>
        </button>
      </div>

      {/* Top Bento Grid: Accuracy + Score & Dark Charcoal Weak Topics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 xl:gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1 xl:gap-5">
          {/* Card 1 — Accuracy Card */}
          <section
            aria-labelledby="results-accuracy-heading"
            className="flex flex-col justify-between rounded-[24px] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                    <Target className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <h2
                    id="results-accuracy-heading"
                    className="text-[15px] font-semibold text-[#161618]"
                  >
                    Verified Accuracy
                  </h2>
                </div>
                <span className="pw-num rounded-full bg-[#d4f160] px-2.5 py-0.5 text-[11px] font-bold text-[#161618]">
                  {summaryStats.avgAccuracy >= 75 ? "On Target" : "Needs Drill"}
                </span>
              </div>

              <div className="mt-5 flex items-baseline gap-1.5">
                <span className="pw-num text-[42px] font-bold leading-none tracking-[-0.035em] text-[#161618]">
                  {summaryStats.avgAccuracy}
                </span>
                <span className="text-[16px] font-semibold text-[#70727a]">%</span>
              </div>
              <p className="mt-1 text-[12.5px] text-[#666870]">
                Weighted across {attempts.length} persisted{" "}
                {attempts.length === 1 ? "round" : "rounds"}
              </p>
            </div>

            <div className="mt-5 space-y-3 border-t border-black/[0.05] pt-4">
              <div>
                <div className="flex justify-between text-[12px] font-semibold">
                  <span className="text-[#63656d]">Practice Mode</span>
                  <span className="pw-num text-[#161618]">{summaryStats.practiceAcc}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#eff0f3]">
                  <div
                    className="h-full rounded-full bg-[#d4f160]"
                    style={{ width: `${summaryStats.practiceAcc}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[12px] font-semibold">
                  <span className="text-[#63656d]">Exam Simulation</span>
                  <span className="pw-num text-[#161618]">{summaryStats.examAcc}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#eff0f3]">
                  <div
                    className="h-full rounded-full bg-[#b8b2f3]"
                    style={{ width: `${summaryStats.examAcc}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Card 2 — Cumulative Score Card */}
          <section
            aria-labelledby="results-score-heading"
            className="flex flex-col justify-between rounded-[24px] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                    <Trophy className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <h2
                    id="results-score-heading"
                    className="text-[15px] font-semibold text-[#161618]"
                  >
                    Cumulative Score
                  </h2>
                </div>
                <span className="rounded-full bg-[#b8b2f3]/45 px-2.5 py-0.5 text-[11px] font-bold text-[#161618]">
                  IndexedDB
                </span>
              </div>

              <div className="mt-5 flex items-baseline gap-2">
                <span className="pw-num text-[42px] font-bold leading-none tracking-[-0.035em] text-[#161618]">
                  {summaryStats.totalCorrect}
                </span>
                <span className="pw-num text-[18px] font-semibold text-[#70727a]">
                  / {summaryStats.totalQuestions} correct
                </span>
              </div>
              <p className="mt-1 text-[12.5px] text-[#666870]">
                {missedQueue.length} active missed{" "}
                {missedQueue.length === 1 ? "item" : "items"} queued for retry
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-[16px] bg-[#f4f5f7] p-3 text-center">
              <div>
                <p className="pw-num text-[16px] font-bold text-[#161618]">
                  {attempts.length}
                </p>
                <p className="text-[11px] text-[#666870]">Rounds</p>
              </div>
              <div>
                <p className="pw-num text-[16px] font-bold text-[#161618]">
                  {weakTopics.length}
                </p>
                <p className="text-[11px] text-[#666870]">Weak Units</p>
              </div>
              <div>
                <p className="pw-num text-[16px] font-bold text-[#161618]">
                  {mcqs.length}
                </p>
                <p className="text-[11px] text-[#666870]">Bank MCQs</p>
              </div>
            </div>
          </section>
        </div>

        {/* B. Weak Topics — Dark Charcoal Contrast Breakdown Card (#19191b) */}
        <section
          aria-labelledby="weak-topics-heading"
          className="flex flex-col justify-between rounded-[24px] bg-[#19191b] p-6 text-white shadow-[0_10px_30px_rgba(0,0,0,0.12)] lg:col-span-7"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-[#d4f160]/15 text-[#d4f160]">
                  <AlertTriangle className="size-[17px]" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="weak-topics-heading"
                    className="text-[16px] font-bold tracking-[-0.01em] text-white"
                  >
                    Weak Topics Breakdown
                  </h2>
                  <p className="text-[12px] text-white/55">
                    Syllabus areas scoring below 75% readiness threshold
                  </p>
                </div>
              </div>

              <span className="pw-num shrink-0 whitespace-nowrap rounded-full bg-[#d4f160] px-3 py-1 text-[11.5px] font-bold text-[#161618]">
                {weakTopics.length} Priority {weakTopics.length === 1 ? "Topic" : "Topics"}
              </span>
            </div>

            {weakTopics.length === 0 ? (
              <div className="mt-6 rounded-[20px] bg-white/[0.06] p-6 text-center">
                <CheckCircle2 className="mx-auto size-8 text-[#d4f160]" aria-hidden="true" />
                <h3 className="mt-2 text-[16px] font-bold text-white">
                  {attempts.length === 0
                    ? "No weak topics recorded yet"
                    : "All tested topics are at or above 75%"}
                </h3>
                <p className="mt-1 text-[12.5px] text-white/65">
                  {attempts.length === 0
                    ? "Complete a Practice or Exam round to generate weak-topic diagnostics."
                    : "Keep drilling Hard questions to lock in exam readiness."}
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3.5">
                {weakTopics.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[20px] bg-white/[0.06] p-4 ring-1 ring-white/[0.07]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[15px] font-bold text-white">{item.topic}</h3>
                        <p className="mt-0.5 text-[12px] text-white/60">
                          {item.documentTitle} • Missed {item.missedCount} of{" "}
                          {item.totalTested} tested
                        </p>
                      </div>

                      <span className="pw-num shrink-0 rounded-full bg-[#d4f160] px-2.5 py-1 text-[12px] font-extrabold text-[#161618]">
                        {item.accuracy}% acc
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#d4f160]"
                        style={{ width: `${item.accuracy}%` }}
                      />
                    </div>

                    <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-[12px] text-white/70">
                        Below 75% midterm target — targeted drill recommended.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPracticePreset(
                            {
                              docId: item.documentId ?? "all",
                              difficulty: item.recommendedDifficulty,
                              topicLabel: item.topic,
                              targetedQuestionIds: undefined,
                              autoStart: true,
                            },
                            true
                          );
                          router.push("/practice");
                        }}
                        className="pw-focus-dark inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#161618] transition-colors hover:bg-[#d4f160]"
                      >
                        <span>Drill {formatDifficultyLabel(item.recommendedDifficulty)}</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Strong Benchmark Topics */}
          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/70">
              <TrendingUp className="size-3.5 text-[#b8b2f3]" aria-hidden="true" />
              <span>Strong Syllabus Benchmarks (≥ 75%)</span>
            </div>
            {strongTopics.length === 0 ? (
              <p className="mt-2 text-[12px] text-white/50">
                Topics scoring 75% or higher will appear here automatically.
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {strongTopics.slice(0, 4).map((st) => (
                  <div
                    key={st.topic}
                    className="flex items-center justify-between rounded-[14px] bg-white/[0.04] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-[12.5px] font-semibold text-white">
                        {st.topic}
                      </p>
                      <p className="truncate text-[11px] text-white/50">
                        {st.documentTitle}
                      </p>
                    </div>
                    <span className="pw-num shrink-0 rounded-full bg-[#b8b2f3] px-2.5 py-0.5 text-[11.5px] font-bold text-[#161618]">
                      {st.accuracy}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* C. Retry Incorrect Queue */}
      <section
        aria-labelledby="retry-incorrect-heading"
        className="rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="retry-incorrect-heading"
                className="text-[18px] font-bold tracking-[-0.02em] text-[#161618]"
              >
                Retry Incorrect Queue
              </h2>
              <span className="pw-num rounded-full bg-[#b8b2f3]/45 px-2.5 py-0.5 text-[11.5px] font-bold text-[#161618]">
                {missedQueue.length} {missedQueue.length === 1 ? "item" : "items"}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-[#63656d]">
              Launches a targeted Practice round with immediate citations for every currently unrecovered missed question.
            </p>
          </div>

          <button
            type="button"
            disabled={missedQueue.length === 0}
            onClick={launchRetryIncorrect}
            className="pw-focus inline-flex min-h-[42px] shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-full bg-[#d4f160] px-5 py-2 text-[13px] font-bold text-[#161618] transition-transform hover:bg-[#ddf672] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>Launch Targeted Retry</span>
          </button>
        </div>

        {missedQueue.length === 0 ? (
          <p className="mt-4 rounded-[18px] bg-[#f5f6f8] p-5 text-[13px] text-[#63656d]">
            Zero unresolved missed questions right now. Great work!
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {missedQueue.slice(0, 6).map((q) => {
              const parent = docMap.get(q.documentId);
              return (
                <div
                  key={q.id}
                  className="flex flex-col justify-between rounded-[18px] bg-[#f5f6f8] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-bold text-[#63656d]">{q.topic}</span>
                      <span className="pw-num shrink-0 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 font-bold text-[#161618]">
                        {formatUnitCitation(parent?.unitLabel ?? "page", q.sourcePage)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[13px] font-semibold text-[#161618]">
                      {q.question}
                    </p>
                  </div>
                  <span className="mt-3 inline-block text-[11.5px] font-semibold capitalize text-[#63656d]">
                    {parent?.title ?? "Study Pack"} • {q.difficulty}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* D. Expandable Attempt History */}
      <section
        aria-labelledby="attempt-history-heading"
        className="rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-6"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2
              id="attempt-history-heading"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#161618]"
            >
              Attempt History
            </h2>
            <p className="mt-0.5 text-[13px] text-[#63656d]">
              Expand any persisted round to inspect verified answers, excerpts, and explanations.
            </p>
          </div>
          <span className="pw-num rounded-full bg-[#f3f4f6] px-3 py-1 text-[12px] font-bold text-[#161618]">
            {attempts.length} logged
          </span>
        </div>

        {isHydrated && attempts.length === 0 ? (
          <div className="mt-5 rounded-[18px] bg-[#f4f5f7] p-8 text-center">
            <p className="text-[14px] font-bold text-[#161618]">
              No quiz attempts saved in IndexedDB yet
            </p>
            <p className="mt-1 text-[12.5px] text-[#666870]">
              Upload a PDF, PPTX, DOCX, TXT, or MD file in Study Library and complete a Practice or Exam round to track diagnostics here.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Link
                href={documents.length === 0 ? "/library" : "/practice"}
                className="pw-focus inline-flex min-h-[40px] items-center rounded-full bg-[#161618] px-5 py-2 text-[12.5px] font-semibold text-white"
              >
                {documents.length === 0 ? "Upload Study Material" : "Go to Practice"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {attempts.map((attempt, index) => {
              const isExpanded =
                expandedAttemptIds.includes(attempt.id) ||
                (expandedAttemptIds.length === 0 && index === 0);
              const accuracy = Math.round(
                (attempt.correctCount / attempt.totalQuestions) * 100
              );
              const docTitle = attempt.documentId
                ? docMap.get(attempt.documentId)?.title ?? "Study Pack"
                : "Mixed Study Deck";

              return (
                <div
                  key={attempt.id}
                  className="overflow-hidden rounded-[20px] bg-[#f5f6f8] ring-1 ring-black/[0.04]"
                >
                  <button
                    type="button"
                    onClick={() => toggleAttemptExpand(attempt.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`attempt-panel-${attempt.id}`}
                    className="pw-focus flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-[#eef0f4] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-bold text-[#161618]">
                          {attempt.title ?? docTitle}
                        </span>
                        <span className="rounded-full bg-[#161618] px-2.5 py-0.5 text-[10.5px] font-bold capitalize text-white">
                          {attempt.mode}
                        </span>
                        <span className="rounded-full bg-[#b8b2f3]/45 px-2.5 py-0.5 text-[10.5px] font-bold capitalize text-[#161618]">
                          {attempt.difficulty}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] text-[#63656d]">
                        {docTitle} • {formatRelativeTime(attempt.completedAt)} •{" "}
                        {formatDuration(attempt.durationSeconds)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <span
                        className={`pw-num rounded-full px-3 py-1 text-[12px] font-extrabold ${
                          accuracy >= 75
                            ? "bg-[#d4f160] text-[#161618]"
                            : "bg-[#19191b] text-white"
                        }`}
                      >
                        {attempt.correctCount}/{attempt.totalQuestions} • {accuracy}%
                      </span>
                      <ChevronDown
                        className={`size-4 text-[#161618] transition-transform duration-150 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {isExpanded ? (
                    <div
                      id={`attempt-panel-${attempt.id}`}
                      className="space-y-3 border-t border-black/[0.06] bg-white p-4 sm:p-5"
                    >
                      {(attempt.records ?? []).map((rec, idx) => (
                        <div
                          key={`${attempt.id}-${rec.questionId}-${idx}`}
                          className="rounded-[16px] bg-[#f7f8fa] p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-bold text-[#161618]">
                              Question {idx + 1} • {rec.topic} (
                              {formatDifficultyLabel(rec.difficulty)})
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="pw-num rounded-full bg-[#b8b2f3]/45 px-2.5 py-0.5 font-bold text-[#161618]">
                                {formatUnitCitation(rec.unitLabel, rec.sourcePage)}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-bold ${
                                  rec.isCorrect
                                    ? "bg-[#d4f160] text-[#161618]"
                                    : "bg-[#fee2e2] text-[#991b1b]"
                                }`}
                              >
                                {rec.isCorrect ? "Correct" : "Incorrect"}
                              </span>
                            </div>
                          </div>

                          <p className="mt-2 text-[13.5px] font-semibold text-[#161618]">
                            {rec.question}
                          </p>

                          <div className="mt-2 grid grid-cols-1 gap-1.5 text-[12px] sm:grid-cols-2">
                            <p className="text-[#55575f]">
                              <strong className="text-[#161618]">Selected:</strong>{" "}
                              {rec.selectedOption}
                            </p>
                            <p className="text-[#55575f]">
                              <strong className="text-[#161618]">Verified Answer:</strong>{" "}
                              {rec.correctOption}
                            </p>
                          </div>

                          <blockquote className="mt-2.5 rounded-[12px] border-l-4 border-[#d4f160] bg-[#19191b] px-3.5 py-2.5 text-[12px] text-white/90">
                            <span className="font-bold text-[#d4f160]">
                              {formatUnitCitation(rec.unitLabel, rec.sourcePage)} Excerpt:{" "}
                            </span>
                            “{rec.evidenceExcerpt}”
                          </blockquote>

                          <p className="mt-2 text-[12.5px] leading-[1.5] text-[#55575f]">
                            <strong className="text-[#161618]">Explanation:</strong>{" "}
                            {rec.explanation}
                          </p>
                        </div>
                      ))}

                      <div className="flex justify-end pt-1">
                        <HoldToDeleteButton
                          size="sm"
                          label="Hold to delete attempt"
                          deletedLabel="Deleted"
                          ariaLabel={`Hold to delete attempt ${attempt.title ?? docTitle}`}
                          onDelete={() => void removePracticeAttempt(attempt.id)}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
