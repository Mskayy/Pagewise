"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Contrast,
  Database,
  Flag,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  formatDifficultyLabel,
  formatUnitCitation,
  formatUnitLabel,
  type AttemptQuestionRecord,
  type DifficultyLevel,
  type McqItem,
  type PracticeAttempt,
  type PracticeMode,
  type TopicBreakdownEntry,
} from "@/lib/schemas";
import { usePagewise } from "@/context/PagewiseContext";
import type { GenerationProgressUpdate } from "@/lib/ai";
import { McqGenerationProgress } from "@/components/McqGenerationProgress";

const DIFFICULTIES: { level: DifficultyLevel; label: string; hint: string }[] = [
  { level: "easy", label: "Easy", hint: "Direct definitions & recall" },
  { level: "medium", label: "Medium", hint: "Single-section application" },
  { level: "hard", label: "Hard", hint: "Edge cases & analysis" },
];

const QUESTION_COUNTS = [3, 5, 8, 10];
const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export function PracticeView() {
  const {
    isHydrated,
    documents,
    mcqs,
    practicePreset,
    setPracticePreset,
    clearTargetedPractice,
    recordPracticeAttempt,
    generateMcqsForDocument,
    activeProvider,
    geminiApiKey,
    ollamaEndpoint,
    ollamaModel,
  } = usePagewise();

  // Student-controlled setup state
  const [selectedDocId, setSelectedDocId] = useState<string>(practicePreset.docId);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(practicePreset.difficulty);
  const [requestedCount, setRequestedCount] = useState<number>(5);
  const [mode, setMode] = useState<PracticeMode>(practicePreset.mode ?? "practice");

  // Inline mode-specific generation state
  const [inlineGenLoading, setInlineGenLoading] = useState(false);
  const [inlineGenProgress, setInlineGenProgress] =
    useState<GenerationProgressUpdate | null>(null);
  const [inlineGenStartedAt, setInlineGenStartedAt] = useState<number>(0);
  const [inlineGenError, setInlineGenError] = useState<string | null>(null);

  useEffect(() => {
    setInlineGenProgress(null);
    setInlineGenError(null);
  }, [mode, selectedDocId]);

  // Active quiz state
  const [phase, setPhase] = useState<"setup" | "active" | "summary">("setup");
  const [activeQuestions, setActiveQuestions] = useState<McqItem[]>([]);
  const [activeSessionTitle, setActiveSessionTitle] = useState<string>("");
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [darkQuizCard, setDarkQuizCard] = useState<boolean>(false);
  const [completedAttempt, setCompletedAttempt] = useState<PracticeAttempt | null>(null);
  const [savingAttempt, setSavingAttempt] = useState(false);

  const startedAtRef = useRef<number>(Date.now());
  const handledPresetNonceRef = useRef<number>(-1);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const lockedAnswersRef = useRef<Record<string, number>>({});
  const finishTriggeredRef = useRef<boolean>(false);

  function cancelPendingAutoAdvance() {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }

  useEffect(() => {
    return () => cancelPendingAutoAdvance();
  }, []);

  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  // React to presets pushed from Library, Dashboard, or Results ("Retry Incorrect", "Drill Hard")
  useEffect(() => {
    if (!isHydrated) return;
    if (practicePreset.nonce === handledPresetNonceRef.current) return;
    handledPresetNonceRef.current = practicePreset.nonce;

    setSelectedDocId(practicePreset.docId);
    setDifficulty(practicePreset.difficulty);
    if (practicePreset.mode) {
      setMode(practicePreset.mode);
    }

    if (practicePreset.targetedQuestionIds && practicePreset.targetedQuestionIds.length > 0) {
      const targetSet = new Set(practicePreset.targetedQuestionIds);
      const matched = mcqs.filter((q) => targetSet.has(q.id));
      if (matched.length > 0 && practicePreset.autoStart) {
        cancelPendingAutoAdvance();
        lockedAnswersRef.current = {};
        finishTriggeredRef.current = false;
        setActiveQuestions(matched);
        setActiveSessionTitle(practicePreset.topicLabel ?? "Retry Incorrect Queue");
        setMode("practice");
        setCurrentIndex(0);
        setAnswers({});
        setCompletedAttempt(null);
        startedAtRef.current = Date.now();
        setPhase("active");
        clearTargetedPractice();
        return;
      }
    }

    if (practicePreset.autoStart && mcqs.length > 0) {
      const pool = mcqs.filter((q) => {
        const docOk = practicePreset.docId === "all" || q.documentId === practicePreset.docId;
        const topicOk =
          !practicePreset.topicLabel ||
          q.topic.toLowerCase() === practicePreset.topicLabel.toLowerCase();
        return docOk && topicOk && q.difficulty === practicePreset.difficulty;
      });
      const fallbackPool =
        pool.length > 0
          ? pool
          : mcqs.filter((q) => {
              const docOk =
                practicePreset.docId === "all" || q.documentId === practicePreset.docId;
              return docOk && q.difficulty === practicePreset.difficulty;
            });
      const finalPool =
        fallbackPool.length > 0
          ? fallbackPool
          : mcqs.filter((q) =>
              practicePreset.docId === "all" ? true : q.documentId === practicePreset.docId
            );

      if (finalPool.length > 0) {
        cancelPendingAutoAdvance();
        lockedAnswersRef.current = {};
        finishTriggeredRef.current = false;
        setActiveQuestions(finalPool.slice(0, requestedCount));
        setActiveSessionTitle(
          practicePreset.topicLabel
            ? `${practicePreset.topicLabel} (${formatDifficultyLabel(practicePreset.difficulty)})`
            : `${formatDifficultyLabel(practicePreset.difficulty)} Drill`
        );
        setMode("practice");
        setCurrentIndex(0);
        setAnswers({});
        setCompletedAttempt(null);
        startedAtRef.current = Date.now();
        setPhase("active");
        clearTargetedPractice();
      }
    }
  }, [clearTargetedPractice, isHydrated, mcqs, practicePreset, requestedCount]);

  // Mode-separated MCQ pool (Practice vs Exam never mix or recycle)
  const docScopedMcqs = useMemo(() => {
    return mcqs.filter((q) =>
      selectedDocId === "all" ? true : q.documentId === selectedDocId
    );
  }, [mcqs, selectedDocId]);

  const modeCounts = useMemo(() => {
    let practice = 0;
    let exam = 0;
    for (const q of docScopedMcqs) {
      if (q.sessionMode === "exam") exam += 1;
      else practice += 1;
    }
    return { practice, exam };
  }, [docScopedMcqs]);

  const modePool = useMemo(() => {
    return docScopedMcqs.filter((q) => (q.sessionMode ?? "practice") === mode);
  }, [docScopedMcqs, mode]);

  const exactPool = useMemo(() => {
    return modePool.filter((q) => q.difficulty === difficulty);
  }, [difficulty, modePool]);

  const sessionCandidatePool = useMemo(() => {
    return exactPool.slice(0, requestedCount);
  }, [exactPool, requestedCount]);

  const hasAiConfigured =
    activeProvider === "ollama"
      ? ollamaEndpoint.trim().length > 0 && ollamaModel.trim().length > 0
      : geminiApiKey.trim().length > 0;

  async function handleInlineGenerateForMode() {
    const targetDocId =
      selectedDocId !== "all" ? selectedDocId : documents[0]?.id;
    if (!targetDocId) return;

    setInlineGenLoading(true);
    setInlineGenError(null);
    setInlineGenStartedAt(Date.now());
    setInlineGenProgress({
      stage: "preparing",
      percent: 10,
      message: "Preparing document chunks...",
    });

    try {
      await generateMcqsForDocument({
        documentId: targetDocId,
        sessionMode: mode,
        difficulty,
        count: requestedCount,
        onProgress: (update) => setInlineGenProgress(update),
      });
    } catch (err) {
      setInlineGenProgress(null);
      setInlineGenError(
        err instanceof Error ? err.message : "Could not generate MCQs."
      );
    } finally {
      setInlineGenLoading(false);
    }
  }

  function startQuizSession() {
    if (sessionCandidatePool.length === 0) return;
    cancelPendingAutoAdvance();
    lockedAnswersRef.current = {};
    finishTriggeredRef.current = false;
    const docObj = documents.find((d) => d.id === selectedDocId);
    setActiveQuestions(sessionCandidatePool);
    setActiveSessionTitle(
      docObj
        ? `${docObj.title} (${formatDifficultyLabel(difficulty)})`
        : `Mixed Study Drill (${formatDifficultyLabel(difficulty)})`
    );
    setCurrentIndex(0);
    setAnswers({});
    setCompletedAttempt(null);
    startedAtRef.current = Date.now();
    setPhase("active");
  }

  function handleSelectOption(questionId: string, optionIdx: number) {
    // Immediately lock on first click — prevent changing answers or rapid double-clicks
    if (lockedAnswersRef.current[questionId] !== undefined) return;
    if (answers[questionId] !== undefined) return;

    const nextAnswers = {
      ...lockedAnswersRef.current,
      [questionId]: optionIdx,
    };
    lockedAnswersRef.current = nextAnswers;
    setAnswers(nextAnswers);

    cancelPendingAutoAdvance();
    const targetNextIndex = currentIndex + 1;
    if (targetNextIndex < activeQuestions.length) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        setCurrentIndex(targetNextIndex);
      }, 650);
    } else if (
      activeQuestions.length > 0 &&
      activeQuestions.every((q) => nextAnswers[q.id] !== undefined)
    ) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        void handleFinishQuiz(nextAnswers);
      }, 850);
    }
  }

  async function handleFinishQuiz(overrideAnswers?: Record<string, number>) {
    if (activeQuestions.length === 0 || savingAttempt || finishTriggeredRef.current) return;
    finishTriggeredRef.current = true;
    cancelPendingAutoAdvance();
    setSavingAttempt(true);

    const finalAnswers = overrideAnswers ?? lockedAnswersRef.current;

    try {
      const durationSeconds = Math.max(
        5,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );

      const topicBreakdown: Record<string, TopicBreakdownEntry> = {};
      const incorrectQuestionIds: string[] = [];

      const records: AttemptQuestionRecord[] = activeQuestions.map((q) => {
        const chosenIdx = finalAnswers[q.id] !== undefined ? finalAnswers[q.id] : -1;
        const isCorrect = chosenIdx === q.correctIndex;
        const parentDoc = docMap.get(q.documentId);

        if (!isCorrect) {
          incorrectQuestionIds.push(q.id);
        }

        const topicEntry = topicBreakdown[q.topic] ?? { correct: 0, total: 0 };
        topicEntry.total += 1;
        if (isCorrect) topicEntry.correct += 1;
        topicBreakdown[q.topic] = topicEntry;

        return {
          questionId: q.id,
          topic: q.topic,
          difficulty: q.difficulty,
          question: q.question,
          selectedIndex: chosenIdx,
          selectedOption: chosenIdx >= 0 ? q.options[chosenIdx] : "Unanswered",
          correctIndex: q.correctIndex,
          correctOption: q.options[q.correctIndex],
          isCorrect,
          sourcePage: q.sourcePage,
          unitLabel: parentDoc?.unitLabel ?? "page",
          evidenceExcerpt: q.evidenceExcerpt,
          explanation: q.explanation,
        };
      });

      const correctCount = records.filter((r) => r.isCorrect).length;
      const uniqueDocIds = Array.from(new Set(activeQuestions.map((q) => q.documentId)));
      const attemptDocId = uniqueDocIds.length === 1 ? uniqueDocIds[0] : undefined;

      const newAttempt: PracticeAttempt = {
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? `att-${crypto.randomUUID()}`
            : `att-${Date.now()}`,
        documentId: attemptDocId,
        title: activeSessionTitle || `Study Session (${formatDifficultyLabel(difficulty)})`,
        mode,
        difficulty,
        totalQuestions: records.length,
        correctCount,
        incorrectQuestionIds,
        topicBreakdown,
        durationSeconds,
        completedAt: Date.now(),
        records,
      };

      await recordPracticeAttempt(newAttempt);
      setCompletedAttempt(newAttempt);
      setPhase("summary");
    } catch (err) {
      finishTriggeredRef.current = false;
      throw err;
    } finally {
      setSavingAttempt(false);
    }
  }

  const currentQuestion = activeQuestions[currentIndex];
  const currentParentDoc = currentQuestion
    ? docMap.get(currentQuestion.documentId)
    : undefined;
  const selectedIndex =
    currentQuestion && answers[currentQuestion.id] !== undefined
      ? answers[currentQuestion.id]
      : undefined;
  const answeredCount = activeQuestions.filter((q) => answers[q.id] !== undefined).length;
  const progressPercent =
    activeQuestions.length > 0
      ? Math.round(((currentIndex + 1) / activeQuestions.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-[28px] font-bold leading-[1.1] tracking-[-0.035em] text-[#161618] sm:text-[36px]">
            Practice &amp; Exam Drill
          </h1>
          <p className="mt-1 text-[13.5px] font-medium text-[#63656d]">
            Every question cites its exact page, slide, or section. Difficulty stays strictly under your control.
          </p>
        </div>

        {phase !== "setup" ? (
          <div className="flex flex-wrap items-center gap-2">
            {phase === "active" ? (
              <button
                type="button"
                onClick={() => setDarkQuizCard((v) => !v)}
                aria-pressed={darkQuizCard}
                className="pw-focus inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[12.5px] font-semibold text-[#161618] shadow-sm hover:bg-[#fafafa]"
              >
                <Contrast className="size-4" aria-hidden="true" />
                <span>{darkQuizCard ? "Light Card" : "Dark Contrast Card"}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                cancelPendingAutoAdvance();
                setPhase("setup");
              }}
              className="pw-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#161618] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#27272b]"
            >
              <SlidersHorizontal className="size-3.5 text-[#d4f160]" aria-hidden="true" />
              <span>Edit Setup</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Empty Library State (no documents uploaded yet) */}
      {isHydrated && documents.length === 0 && phase === "setup" ? (
        <div className="rounded-[24px] bg-white p-8 text-center shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
            <Database className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[19px] font-bold text-[#161618]">
            No study materials uploaded yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[#666870]">
            Upload a real PDF, PPTX, DOCX, TXT, or MD file in Study Library, then generate separate Practice and Exam MCQ banks.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/library"
              className="pw-focus inline-flex min-h-[42px] items-center rounded-full bg-[#161618] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#27272b]"
            >
              Upload Material in Study Library
            </Link>
          </div>
        </div>
      ) : null}

      {/* A. PRACTICE SETUP SCREEN */}
      {phase === "setup" && documents.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 xl:gap-5">
          <section
            aria-labelledby="practice-setup-heading"
            className="rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-7 lg:col-span-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="practice-setup-heading"
                className="text-[18px] font-bold tracking-[-0.02em] text-[#161618]"
              >
                Configure Study Round
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4f160] px-3 py-1 text-[11.5px] font-bold text-[#161618]">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                <span>Student-Locked Difficulty</span>
              </span>
            </div>

            <div className="mt-6 space-y-6">
              {/* 1. Document Selector */}
              <div>
                <label
                  htmlFor="practice-doc-select"
                  className="block text-[13px] font-bold text-[#161618]"
                >
                  Study Material / Topic Pack
                </label>
                <p className="mt-0.5 text-[12px] text-[#666870]">
                  Choose one indexed course file or practice across your entire IndexedDB MCQ bank.
                </p>
                <select
                  id="practice-doc-select"
                  name="documentId"
                  value={selectedDocId}
                  onChange={(e) => {
                    setSelectedDocId(e.target.value);
                    setPracticePreset({ docId: e.target.value });
                  }}
                  className="pw-focus mt-2.5 h-12 w-full rounded-[16px] bg-[#f3f4f6] px-4 text-[13.5px] font-semibold text-[#161618]"
                >
                  <option value="all">
                    All Study Materials ({mcqs.length} verified questions)
                  </option>
                  {documents.map((doc) => {
                    const countForDoc = mcqs.filter((m) => m.documentId === doc.id).length;
                    return (
                      <option key={doc.id} value={doc.id}>
                        {doc.title} ({doc.fileType.toUpperCase()} • {doc.unitCount}{" "}
                        {formatUnitLabel(doc.unitLabel, doc.unitCount)} • {countForDoc} MCQs)
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* 2. Student-Controlled Difficulty Selector */}
              <fieldset>
                <legend className="text-[13px] font-bold text-[#161618]">
                  Difficulty Level (Manual Control — Never Auto-Adjusted)
                </legend>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {DIFFICULTIES.map((item) => {
                    const active = difficulty === item.level;
                    const availableAtLevel = modePool.filter(
                      (q) => q.difficulty === item.level
                    ).length;

                    return (
                      <button
                        key={item.level}
                        type="button"
                        onClick={() => {
                          setDifficulty(item.level);
                          setPracticePreset({ difficulty: item.level });
                        }}
                        aria-pressed={active}
                        className={`pw-focus flex min-h-[72px] flex-col items-start justify-between rounded-[18px] p-3.5 text-left transition-colors duration-150 ${
                          active
                            ? "bg-[#161618] text-white shadow-md"
                            : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e8eaee]"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-[14px] font-bold">{item.label}</span>
                          <span
                            className={`pw-num rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                              active
                                ? "bg-[#d4f160] text-[#161618]"
                                : "bg-white text-[#63656d]"
                            }`}
                          >
                            {availableAtLevel}
                          </span>
                        </div>
                        <span
                          className={`mt-1 text-[11.5px] ${
                            active ? "text-white/70" : "text-[#666870]"
                          }`}
                        >
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* 3. Question Count & 4. Practice / Exam Mode */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <fieldset>
                  <legend className="text-[13px] font-bold text-[#161618]">
                    Question Count
                  </legend>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {QUESTION_COUNTS.map((cnt) => {
                      const active = requestedCount === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setRequestedCount(cnt)}
                          aria-pressed={active}
                          className={`pw-focus pw-num flex h-11 min-w-[54px] flex-1 items-center justify-center rounded-full px-3 text-[13.5px] font-bold transition-colors ${
                            active
                              ? "bg-[#d4f160] text-[#161618]"
                              : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e6e8ec]"
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-[13px] font-bold text-[#161618]">
                    Session Mode (Separate MCQ Banks)
                  </legend>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-full bg-[#f3f4f6] p-1">
                    {(["practice", "exam"] as PracticeMode[]).map((m) => {
                      const active = mode === m;
                      const cnt = m === "practice" ? modeCounts.practice : modeCounts.exam;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setMode(m);
                            setInlineGenError(null);
                          }}
                          aria-pressed={active}
                          className={`pw-focus flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold capitalize transition-colors ${
                            active
                              ? "bg-[#161618] text-white shadow-sm"
                              : "text-[#585a62] hover:text-[#161618]"
                          }`}
                        >
                          <span>{m}</span>
                          <span
                            className={`pw-num rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                              active
                                ? m === "practice"
                                  ? "bg-[#d4f160] text-[#161618]"
                                  : "bg-[#b8b2f3] text-[#161618]"
                                : "bg-white text-[#63656d]"
                            }`}
                          >
                            {cnt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              {/* Clean Inline Empty State when this specific Mode + Difficulty has 0 MCQs */}
              {sessionCandidatePool.length === 0 ? (
                <div className="rounded-[20px] bg-[#f5f6f8] p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[14px] font-bold text-[#161618]">
                        No {mode === "exam" ? "Exam" : "Practice"} (
                        {formatDifficultyLabel(difficulty)}) MCQs yet
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#63656d]">
                        {mode === "exam"
                          ? "Exam mode maintains its own high-rigor question bank separate from Practice."
                          : "Practice mode maintains its own concept-building question bank separate from Exam."}
                      </p>
                    </div>

                    {hasAiConfigured ? (
                      <button
                        type="button"
                        disabled={inlineGenLoading}
                        onClick={() => void handleInlineGenerateForMode()}
                        className="pw-focus inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#d4f160] px-5 py-2 text-[13px] font-bold text-[#161618] transition-transform hover:bg-[#ddf672] active:scale-[0.98] disabled:opacity-60"
                      >
                        {inlineGenLoading ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="size-4" aria-hidden="true" />
                        )}
                        <span>
                          {inlineGenLoading
                            ? "Generating…"
                            : `Generate ${mode === "exam" ? "Exam" : "Practice"} MCQs`}
                        </span>
                      </button>
                    ) : (
                      <Link
                        href="/settings"
                        className="pw-focus inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-full bg-[#161618] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#27272b]"
                      >
                        Configure AI in Settings
                      </Link>
                    )}
                  </div>

                  {inlineGenProgress ? (
                    <McqGenerationProgress
                      progress={inlineGenProgress}
                      startedAt={inlineGenStartedAt}
                      className="mt-3"
                    />
                  ) : null}

                  {inlineGenError ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-[14px] bg-[#fee2e2] px-3.5 py-2.5 text-[12px] font-medium text-[#991b1b]"
                    >
                      {inlineGenError}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Start Action */}
              <div className="flex flex-col gap-3 border-t border-black/5 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[12.5px] text-[#63656d]">
                  {sessionCandidatePool.length === 0 ? (
                    <span>
                      Generate dedicated{" "}
                      <strong className="capitalize text-[#161618]">{mode}</strong> MCQs
                      above to begin this round.
                    </span>
                  ) : (
                    <>
                      Ready with{" "}
                      <strong className="pw-num text-[#161618]">
                        {sessionCandidatePool.length} {formatDifficultyLabel(difficulty)}
                      </strong>{" "}
                      <strong className="capitalize text-[#161618]">{mode}</strong>{" "}
                      {sessionCandidatePool.length === 1 ? "question" : "questions"}.
                    </>
                  )}
                </p>

                <button
                  type="button"
                  disabled={sessionCandidatePool.length === 0}
                  onClick={startQuizSession}
                  className="pw-focus inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-2.5 text-[14px] font-bold text-white transition-transform duration-150 hover:bg-[#26262a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Start {mode === "practice" ? "Practice" : "Exam"} Quiz</span>
                  <ArrowRight className="size-4 text-[#d4f160]" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Right Contrast Info Card (#19191b) */}
          <aside className="flex flex-col justify-between rounded-[24px] bg-[#19191b] p-6 text-white lg:col-span-4">
            <div>
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-[#d4f160]">
                <Layers className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-[18px] font-bold tracking-[-0.02em]">
                {mode === "practice" ? "Practice Mode Rules" : "Exam Simulation Rules"}
              </h3>
              <p className="mt-2 text-[13px] leading-[1.55] text-white/75">
                {mode === "practice"
                  ? "Select any option to reveal immediate verification, the verbatim source excerpt, and step-by-step reasoning. Completed rounds persist automatically to IndexedDB."
                  : "Answers stay ungraded while you navigate forward and backward. Full score, explanations, and exact citations unlock once you finish."}
              </p>

              <div className="mt-5 space-y-2.5 rounded-[18px] bg-white/[0.06] p-4 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Difficulty Lock</span>
                  <span className="rounded-full bg-[#d4f160] px-2.5 py-0.5 text-[11px] font-bold capitalize text-[#161618]">
                    {difficulty}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Citation Standard</span>
                  <span className="font-semibold text-white">Exact Page / Slide</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Questions Queued</span>
                  <span className="pw-num font-bold text-[#b8b2f3]">
                    {sessionCandidatePool.length} MCQs
                  </span>
                </div>
              </div>
            </div>

            <p className="mt-6 text-[11.5px] text-white/50">
              Powered by local Dexie IndexedDB — zero cloud latency or fees.
            </p>
          </aside>
        </div>
      ) : null}

      {/* B, C, D. ACTIVE QUIZ SCREEN */}
      {phase === "active" && currentQuestion ? (
        <div className="space-y-4">
          {/* Progress & Question Jump Strip */}
          <div className="rounded-[22px] bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.02)] sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <div className="flex items-center gap-2">
                <span className="pw-num font-bold text-[#161618]">
                  Question {currentIndex + 1} of {activeQuestions.length}
                </span>
                <span className="rounded-full bg-[#d4f160] px-2.5 py-0.5 text-[11px] font-bold capitalize text-[#161618]">
                  {currentQuestion.difficulty}
                </span>
                <span className="rounded-full bg-[#f2f3f5] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#55575f]">
                  {mode} Mode
                </span>
              </div>

              <span className="pw-num font-semibold text-[#63656d]">
                {answeredCount}/{activeQuestions.length} answered
              </span>
            </div>

            <div
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#eff0f3]"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Quiz progress"
            >
              <div
                className="h-full origin-left rounded-full bg-gradient-to-r from-[#b8b2f3] via-[#b8b2f3] to-[#d4f160] transition-[transform] duration-200"
                style={{ transform: `scaleX(${progressPercent / 100})` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Jump to question">
              {activeQuestions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = answers[q.id] !== undefined;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      cancelPendingAutoAdvance();
                      setCurrentIndex(idx);
                    }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`pw-focus pw-num flex h-8 min-w-[34px] items-center justify-center rounded-full px-2 text-[12px] font-bold transition-colors ${
                      isCurrent
                        ? "bg-[#161618] text-white"
                        : isAnswered
                          ? "bg-[#d4f160] text-[#161618]"
                          : "bg-[#f2f3f5] text-[#666870] hover:bg-[#e4e6eb]"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* High-Contrast Question Card */}
          <section
            aria-labelledby="active-question-stem"
            className={`rounded-[24px] p-5 shadow-[0_4px_18px_rgba(0,0,0,0.04)] sm:p-7 ${
              darkQuizCard ? "bg-[#19191b] text-white" : "bg-white text-[#161618]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
                    darkQuizCard
                      ? "bg-white/10 text-white/90"
                      : "bg-[#f3f4f6] text-[#161618]"
                  }`}
                >
                  {currentParentDoc?.title ?? "Study Pack"}
                </span>
                <span
                  className={`text-[12px] font-medium ${
                    darkQuizCard ? "text-white/60" : "text-[#666870]"
                  }`}
                >
                  {currentQuestion.topic}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {selectedIndex !== undefined ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      darkQuizCard
                        ? "bg-white/10 text-white/80"
                        : "bg-[#f3f4f6] text-[#63656d]"
                    }`}
                  >
                    <Lock className="size-3" aria-hidden="true" />
                    <span>Locked</span>
                  </span>
                ) : null}

                <span className="pw-num inline-flex items-center gap-1.5 rounded-full bg-[#b8b2f3] px-3.5 py-1 text-[12px] font-bold text-[#161618]">
                  <BookMarked className="size-3.5" aria-hidden="true" />
                  <span>
                    {formatUnitCitation(
                      currentParentDoc?.unitLabel ?? "page",
                      currentQuestion.sourcePage
                    )}
                  </span>
                </span>
              </div>
            </div>

            <h2
              id="active-question-stem"
              className="mt-5 text-pretty text-[19px] font-bold leading-[1.38] tracking-[-0.02em] sm:text-[22px]"
            >
              {currentQuestion.question}
            </h2>

            <div
              className="mt-6 grid grid-cols-1 gap-3"
              role="radiogroup"
              aria-labelledby="active-question-stem"
            >
              {currentQuestion.options.map((opt, optIdx) => {
                const isSelected = selectedIndex === optIdx;
                const isVerifiedCorrect = optIdx === currentQuestion.correctIndex;
                const showPracticeFeedback =
                  mode === "practice" && selectedIndex !== undefined;

                let cardClasses = darkQuizCard
                  ? "bg-white/[0.06] text-white hover:bg-white/[0.11] ring-1 ring-white/10"
                  : "bg-[#f5f6f8] text-[#161618] hover:bg-[#eceef2] ring-1 ring-black/[0.04]";

                let badgeClasses = darkQuizCard
                  ? "bg-white/10 text-white"
                  : "bg-white text-[#161618]";

                if (showPracticeFeedback) {
                  if (isVerifiedCorrect) {
                    cardClasses =
                      "bg-[#d4f160] text-[#161618] ring-2 ring-[#161618] font-semibold";
                    badgeClasses = "bg-[#161618] text-[#d4f160]";
                  } else if (isSelected && !isVerifiedCorrect) {
                    cardClasses = darkQuizCard
                      ? "bg-[#3a1d22] text-white ring-2 ring-[#f87171]"
                      : "bg-[#fee2e2] text-[#7f1d1d] ring-2 ring-[#dc2626]";
                    badgeClasses = "bg-[#dc2626] text-white";
                  }
                } else if (isSelected) {
                  cardClasses = darkQuizCard
                    ? "bg-[#d4f160] text-[#161618] ring-2 ring-white font-semibold"
                    : "bg-[#161618] text-white ring-2 ring-[#161618] font-semibold";
                  badgeClasses = darkQuizCard
                    ? "bg-[#161618] text-[#d4f160]"
                    : "bg-[#d4f160] text-[#161618]";
                }

                return (
                  <button
                    key={`${currentQuestion.id}-opt-${optIdx}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={selectedIndex !== undefined}
                    onClick={() => handleSelectOption(currentQuestion.id, optIdx)}
                    className={`${
                      darkQuizCard ? "pw-focus-dark" : "pw-focus"
                    } flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[18px] px-4 py-3.5 text-left text-[14px] leading-[1.45] transition-colors duration-150 disabled:cursor-default sm:px-5 ${cardClasses}`}
                  >
                    <span className="flex items-center gap-3.5">
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold ${badgeClasses}`}
                      >
                        {OPTION_LETTERS[optIdx]}
                      </span>
                      <span>{opt}</span>
                    </span>

                    {showPracticeFeedback && isVerifiedCorrect ? (
                      <CheckCircle2 className="size-5 shrink-0 text-[#161618]" aria-hidden="true" />
                    ) : showPracticeFeedback && isSelected && !isVerifiedCorrect ? (
                      <XCircle className="size-5 shrink-0 text-[#dc2626]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Practice Mode Immediate Grounded Feedback */}
            {mode === "practice" && selectedIndex !== undefined ? (
              <div
                role="status"
                aria-live="polite"
                className={`mt-6 rounded-[20px] p-5 ${
                  darkQuizCard
                    ? "bg-white/[0.07] text-white ring-1 ring-white/10"
                    : "bg-[#19191b] text-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {selectedIndex === currentQuestion.correctIndex ? (
                      <>
                        <CheckCircle2 className="size-5 text-[#d4f160]" aria-hidden="true" />
                        <span className="text-[14.5px] font-bold text-[#d4f160]">
                          Correct — Verified against source
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="size-5 text-[#fca5a5]" aria-hidden="true" />
                        <span className="text-[14.5px] font-bold text-[#fca5a5]">
                          Incorrect — Check source excerpt below
                        </span>
                      </>
                    )}
                  </div>

                  <span className="pw-num rounded-full bg-white/10 px-3 py-0.5 text-[11.5px] font-semibold text-white/90">
                    Source: {currentParentDoc?.title ?? "Study Pack"} •{" "}
                    {formatUnitCitation(
                      currentParentDoc?.unitLabel ?? "page",
                      currentQuestion.sourcePage
                    )}
                  </span>
                </div>

                <blockquote className="mt-3.5 rounded-[14px] border-l-4 border-[#d4f160] bg-white/[0.06] px-4 py-3 text-[12.5px] leading-[1.55] text-white/90">
                  <span className="block text-[10.5px] font-bold text-[#b8b2f3]">
                    Evidence Excerpt (
                    {formatUnitCitation(
                      currentParentDoc?.unitLabel ?? "page",
                      currentQuestion.sourcePage
                    )}
                    )
                  </span>
                  <span className="mt-1 block">“{currentQuestion.evidenceExcerpt}”</span>
                </blockquote>

                <p className="mt-3 text-[13px] leading-[1.55] text-white/80">
                  <strong className="text-white">Reasoning:</strong>{" "}
                  {currentQuestion.explanation}
                </p>
              </div>
            ) : null}

            {/* Bottom Navigation */}
            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-current/10 pt-5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => {
                  cancelPendingAutoAdvance();
                  setCurrentIndex((i) => Math.max(0, i - 1));
                }}
                className={`${
                  darkQuizCard ? "pw-focus-dark" : "pw-focus"
                } inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors disabled:opacity-40 ${
                  darkQuizCard
                    ? "bg-white/10 text-white hover:bg-white/15"
                    : "bg-[#f2f3f5] text-[#161618] hover:bg-[#e4e6eb]"
                }`}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-2.5">
                {currentIndex < activeQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      cancelPendingAutoAdvance();
                      setCurrentIndex((i) => Math.min(activeQuestions.length - 1, i + 1));
                    }}
                    className={`${
                      darkQuizCard ? "pw-focus-dark" : "pw-focus"
                    } inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-[13px] font-semibold transition-colors ${
                      darkQuizCard
                        ? "bg-white text-[#161618] hover:bg-white/90"
                        : "bg-[#161618] text-white hover:bg-[#27272b]"
                    }`}
                  >
                    <span>Next</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={savingAttempt}
                  onClick={() => void handleFinishQuiz()}
                  className="pw-focus inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#d4f160] px-5 py-2 text-[13px] font-bold text-[#161618] transition-transform duration-150 hover:bg-[#ddf672] active:scale-[0.98] disabled:opacity-60"
                >
                  <Flag className="size-3.5" aria-hidden="true" />
                  <span>
                    {savingAttempt
                      ? "Saving…"
                      : currentIndex === activeQuestions.length - 1
                        ? "Finish Quiz"
                        : "Submit Quiz"}
                  </span>
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* QUIZ COMPLETION SUMMARY */}
      {phase === "summary" && completedAttempt ? (
        <section
          aria-labelledby="quiz-complete-heading"
          className="space-y-4 rounded-[24px] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-7"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="rounded-full bg-[#d4f160] px-3 py-1 text-[11.5px] font-bold capitalize text-[#161618]">
                {completedAttempt.mode} Saved to IndexedDB • {completedAttempt.difficulty}
              </span>
              <h2
                id="quiz-complete-heading"
                className="mt-2.5 text-[24px] font-bold tracking-[-0.03em] text-[#161618]"
              >
                Scored {completedAttempt.correctCount} out of{" "}
                {completedAttempt.totalQuestions} (
                {Math.round(
                  (completedAttempt.correctCount / completedAttempt.totalQuestions) * 100
                )}
                %)
              </h2>
              <p className="mt-1 text-[13px] text-[#63656d]">
                Your attempt, accuracy metrics, and weak topics have been persisted locally.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setPhase("setup")}
                className="pw-focus inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#f2f3f5] px-4 py-2 text-[13px] font-semibold text-[#161618] hover:bg-[#e5e7eb]"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>New Setup</span>
              </button>
              <Link
                href="/results"
                className="pw-focus inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#161618] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#27272b]"
              >
                <span>Open Full Results</span>
                <ArrowRight className="size-4 text-[#d4f160]" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mt-4 space-y-3 border-t border-black/5 pt-4">
            {(completedAttempt.records ?? []).map((rec, idx) => (
              <div
                key={`${rec.questionId}-${idx}`}
                className="rounded-[18px] bg-[#f5f6f8] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-bold text-[#161618]">
                    Q{idx + 1}. {rec.topic}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="pw-num rounded-full bg-[#b8b2f3]/45 px-2.5 py-0.5 font-bold text-[#161618]">
                      {formatUnitCitation(rec.unitLabel, rec.sourcePage)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        rec.isCorrect
                          ? "bg-[#d4f160] text-[#161618]"
                          : "bg-[#19191b] text-white"
                      }`}
                    >
                      {rec.isCorrect ? "Correct" : "Missed"}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-[13.5px] font-semibold text-[#161618]">
                  {rec.question}
                </p>
                <p className="mt-1.5 text-[12.5px] text-[#55575f]">
                  <strong>Your choice:</strong> {rec.selectedOption} •{" "}
                  <strong>Verified answer:</strong> {rec.correctOption}
                </p>
                <p className="mt-2 border-l-2 border-[#161618] pl-2.5 text-[12px] text-[#55575f]">
                  “{rec.evidenceExcerpt}”
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
