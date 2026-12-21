"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  FolderOpen,
  KeyRound,
  Loader2,
  Pencil,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import {
  formatBytes,
  formatRelativeTime,
  formatUnitCitation,
  formatUnitLabel,
  type DifficultyLevel,
  type DocumentChunk,
  type PracticeMode,
  type StudyDocument,
} from "@/lib/schemas";
import type { GenerateMcqResult, GenerationProgressUpdate } from "@/lib/ai";
import { usePagewise } from "@/context/PagewiseContext";
import {
  AnimatedUploadButton,
  type AnimatedUploadButtonHandle,
} from "@/components/AnimatedUploadButton";
import { HoldToDeleteButton } from "@/components/HoldToDeleteButton";
import { McqGenerationProgress } from "@/components/McqGenerationProgress";

type FilterCategory = "All" | "PDF" | "PPTX" | "DOCX" | "TXT/MD";

const FILTER_OPTIONS: FilterCategory[] = ["All", "PDF", "PPTX", "DOCX", "TXT/MD"];

const FORMAT_BADGES = [
  { label: "PDF", className: "bg-[#d4f160] text-[#161618]" },
  { label: "PPTX", className: "bg-[#b8b2f3] text-[#161618]" },
  { label: "DOCX", className: "bg-[#161618] text-white" },
  { label: "TXT", className: "bg-[#d4f160]/75 text-[#161618]" },
  { label: "MD", className: "bg-[#b8b2f3]/75 text-[#161618]" },
];

export function LibraryView() {
  const router = useRouter();
  const {
    isHydrated,
    documents,
    mcqs,
    attempts,
    searchQuery,
    setSearchQuery,
    uploadPromptSignal,
    isUploadingFiles,
    lastUploadErrors,
    clearUploadErrors,
    uploadStudyFiles,
    renameDocument,
    deleteDocument,
    getDocumentChunks,
    generateMcqsForDocument,
    setPracticePreset,
    activeProvider,
    geminiApiKey,
    ollamaEndpoint,
    ollamaModel,
  } = usePagewise();

  const [activeFilter, setActiveFilter] = useState<FilterCategory>("All");
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStageLabel, setUploadStageLabel] = useState<string | null>(null);

  // Document inspector ("Open") modal state
  const [openedDocId, setOpenedDocId] = useState<string | null>(null);
  const [openedChunks, setOpenedChunks] = useState<DocumentChunk[]>([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  // Inline rename state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Real AI Generate MCQs modal state
  const [genDocId, setGenDocId] = useState<string | null>(null);
  const [genSessionMode, setGenSessionMode] = useState<PracticeMode>("practice");
  const [genDifficulty, setGenDifficulty] = useState<DifficultyLevel>("medium");
  const [genCount, setGenCount] = useState<number>(5);
  const [genTopicFocus, setGenTopicFocus] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [genProgress, setGenProgress] = useState<GenerationProgressUpdate | null>(null);
  const [genStartedAt, setGenStartedAt] = useState<number>(0);
  const [genError, setGenError] = useState<string | null>(null);
  const [genResult, setGenResult] = useState<GenerateMcqResult | null>(null);

  const uploadButtonRef = useRef<AnimatedUploadButtonHandle>(null);
  const dropzoneRef = useRef<HTMLDivElement>(null);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    if (uploadPromptSignal > 0) {
      dropzoneRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [uploadPromptSignal]);

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenedDocId(null);
        setRenamingId(null);
        if (!genLoading) setGenDocId(null);
      }
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [genLoading]);

  useEffect(() => {
    if (!genDocId) {
      setGenProgress(null);
      setGenError(null);
      setGenResult(null);
    }
  }, [genDocId]);

  useEffect(() => {
    if (!openedDocId) {
      setOpenedChunks([]);
      return;
    }
    let active = true;
    setLoadingChunks(true);
    void getDocumentChunks(openedDocId).then((chunks) => {
      if (active) {
        setOpenedChunks(chunks);
        setLoadingChunks(false);
      }
    });
    return () => {
      active = false;
    };
  }, [getDocumentChunks, openedDocId]);

  const mcqCountsByDoc = useMemo(() => {
    const map = new Map<string, { total: number; practice: number; exam: number }>();
    for (const q of mcqs) {
      const cur = map.get(q.documentId) ?? { total: 0, practice: 0, exam: 0 };
      cur.total += 1;
      if (q.sessionMode === "exam") cur.exam += 1;
      else cur.practice += 1;
      map.set(q.documentId, cur);
    }
    return map;
  }, [mcqs]);

  const masteryByDoc = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    for (const att of attempts) {
      if (!att.documentId) continue;
      const cur = map.get(att.documentId) ?? { correct: 0, total: 0 };
      cur.correct += att.correctCount;
      cur.total += att.totalQuestions;
      map.set(att.documentId, cur);
    }
    return map;
  }, [attempts]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      const upper = doc.fileType.toUpperCase();
      const matchesFilter =
        activeFilter === "All"
          ? true
          : activeFilter === "TXT/MD"
            ? upper === "TXT" || upper === "MD"
            : upper === activeFilter;

      if (!matchesFilter) return false;
      if (!q) return true;

      return (
        doc.title.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        (doc.summary?.toLowerCase().includes(q) ?? false) ||
        (doc.topics ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activeFilter, documents, searchQuery]);

  const openedDoc: StudyDocument | null = useMemo(
    () => documents.find((d) => d.id === openedDocId) ?? null,
    [documents, openedDocId]
  );

  const openedDocQuestions = useMemo(
    () => (openedDoc ? mcqs.filter((q) => q.documentId === openedDoc.id) : []),
    [mcqs, openedDoc]
  );

  const genDoc: StudyDocument | null = useMemo(
    () => documents.find((d) => d.id === genDocId) ?? null,
    [documents, genDocId]
  );

  async function handleAnimatedUpload(files: File[]) {
    if (files.length === 0) return;
    dragDepthRef.current = 0;
    setIsDragOver(false);
    setUploadProgress(15);
    setUploadStageLabel("Validating file…");

    const result = await uploadStudyFiles(files, {
      onProgress: (percent, stage) => {
        setUploadProgress(percent);
        if (stage) setUploadStageLabel(stage);
      },
    });

    setUploadStageLabel(null);

    if (result.succeeded.length > 0) {
      setUploadProgress(100);
      setActiveFilter("All");
    }

    if (result.errors.length > 0 && result.succeeded.length === 0) {
      setUploadProgress(0);
      throw new Error(result.errors[0].message);
    }
  }

  function handleDropzoneDragEnter(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    const dt = e.dataTransfer;
    const hasFiles =
      Boolean(dt?.types && Array.from(dt.types).includes("Files")) ||
      Boolean(dt?.items && Array.from(dt.items).some((item) => item.kind === "file"));
    if (hasFiles) {
      dragDepthRef.current += 1;
      setIsDragOver(true);
    }
  }

  function handleDropzoneDragOver(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
  }

  function handleDropzoneDragLeave(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  }

  function handleDropzoneDropCapture() {
    dragDepthRef.current = 0;
    setIsDragOver(false);
  }

  function handleDropzoneDrop(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length > 0) {
      void uploadButtonRef.current?.submitFiles(dropped);
    }
  }

  function openGenerateModal(docId: string) {
    setGenDocId(docId);
    setGenProgress(null);
    setGenError(null);
    setGenResult(null);
    setGenTopicFocus("");
  }

  async function handleRunGeneration(e: React.FormEvent) {
    e.preventDefault();
    if (!genDocId) return;
    setGenLoading(true);
    setGenStartedAt(Date.now());
    setGenProgress({
      stage: "preparing",
      percent: 10,
      message: "Preparing document chunks...",
    });
    setGenError(null);
    setGenResult(null);

    try {
      const res = await generateMcqsForDocument({
        documentId: genDocId,
        sessionMode: genSessionMode,
        difficulty: genDifficulty,
        count: genCount,
        topicFocus: genTopicFocus.trim() || undefined,
        onProgress: (update) => setGenProgress(update),
      });
      setGenResult(res);
    } catch (err) {
      setGenProgress(null);
      setGenError(
        err instanceof Error ? err.message : "Failed to generate grounded MCQs."
      );
    } finally {
      setGenLoading(false);
    }
  }

  function handleStartPractice(docId: string, preferredMode?: PracticeMode) {
    setPracticePreset(
      {
        docId,
        mode: preferredMode,
        targetedQuestionIds: undefined,
        topicLabel: undefined,
        autoStart: false,
      },
      true
    );
    router.push("/practice");
  }

  const hasAiKeyReady =
    activeProvider === "ollama"
      ? ollamaEndpoint.trim().length > 0 && ollamaModel.trim().length > 0
      : geminiApiKey.trim().length > 0;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-[28px] font-bold leading-[1.1] tracking-[-0.035em] text-[#161618] sm:text-[36px]">
            Study Library
          </h1>
          <p className="mt-1 text-[13.5px] font-medium text-[#63656d]">
            Extract real PDF, PPTX, DOCX, TXT, and MD notes directly in your browser into IndexedDB.
          </p>
        </div>

        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#161618]">
          <span className="pw-num rounded-full bg-white px-3.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {documents.length} {documents.length === 1 ? "Material" : "Materials"} •{" "}
            {mcqs.length} Grounded MCQs
          </span>
        </div>
      </div>

      {/* A. Real Client-Side Upload Area with AnimatedUploadButton */}
      <section
        ref={dropzoneRef}
        aria-labelledby="upload-dropzone-heading"
        onDragEnter={handleDropzoneDragEnter}
        onDragOver={handleDropzoneDragOver}
        onDragLeave={handleDropzoneDragLeave}
        onDropCapture={handleDropzoneDropCapture}
        onDrop={handleDropzoneDrop}
        className={`rounded-[24px] px-5 py-6 transition-colors duration-150 sm:px-8 sm:py-7 ${
          isDragOver
            ? "border-2 border-dashed border-[#d4f160] bg-[#fafde8] shadow-[0_8px_28px_rgba(212,241,96,0.22)]"
            : uploadPromptSignal > 0
              ? "border-2 border-transparent bg-white ring-2 ring-[#d4f160]"
              : "border-2 border-transparent bg-white shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <h2
              id="upload-dropzone-heading"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#161618]"
            >
              {isUploadingFiles
                ? uploadStageLabel || "Extracting pages and slides locally…"
                : isDragOver
                  ? "Drop to upload your study material"
                  : "Upload Course Material"}
            </h2>
            <span className="rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#63656d]">
              Max 25 MB • Browser-Only
            </span>
          </div>

          <p className="mt-1.5 max-w-xl text-[13px] text-[#63656d]">
            {isDragOver
              ? "Release your mouse to extract pages, slides, or sections directly into IndexedDB."
              : "Text is extracted per page, slide, or section inside your browser and stored privately in IndexedDB."}
          </p>

          <div className="mt-3">
            <AnimatedUploadButton
              ref={uploadButtonRef}
              onFilesSelected={handleAnimatedUpload}
              progress={uploadProgress}
              disabled={isUploadingFiles}
            />
          </div>

          <div
            className="mt-4 flex flex-wrap items-center justify-center gap-1.5"
            aria-label="Supported file formats"
          >
            {FORMAT_BADGES.map((fmt) => (
              <span
                key={fmt.label}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-tight ${fmt.className}`}
              >
                {fmt.label}
              </span>
            ))}
          </div>
        </div>

        {/* Inline Extraction Errors */}
        {lastUploadErrors.length > 0 ? (
          <div
            role="alert"
            className="mt-4 space-y-2 rounded-[18px] bg-[#19191b] p-4 text-white"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#fca5a5]">
                <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                <span>Extraction could not complete</span>
              </div>
              <button
                type="button"
                onClick={clearUploadErrors}
                aria-label="Dismiss extraction errors"
                className="pw-focus-dark rounded-full px-2 py-0.5 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white"
              >
                Dismiss
              </button>
            </div>
            {lastUploadErrors.map((err, i) => (
              <p key={`${err.fileName}-${i}`} className="text-[12.5px] leading-[1.45] text-white/85">
                <strong className="text-white">{err.fileName}:</strong> {err.message}
              </p>
            ))}
          </div>
        ) : null}
      </section>

      {/* B. Interactive Filter Pills + Active Search Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter study documents by format"
        >
          {FILTER_OPTIONS.map((filter) => {
            const active = activeFilter === filter;
            const count = documents.filter((d) => {
              const upper = d.fileType.toUpperCase();
              return filter === "All"
                ? true
                : filter === "TXT/MD"
                  ? upper === "TXT" || upper === "MD"
                  : upper === filter;
            }).length;

            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(filter)}
                className={`pw-focus inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors duration-150 ${
                  active
                    ? "bg-[#161618] text-white shadow-sm"
                    : "bg-white text-[#161618] hover:bg-white/80"
                }`}
              >
                <span>{filter}</span>
                <span
                  className={`pw-num flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                    active
                      ? "bg-[#d4f160] text-[#161618]"
                      : "bg-[#eff0f3] text-[#5c5e66]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {searchQuery.trim() ? (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="pw-focus inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#b8b2f3]/45 px-3.5 py-1.5 text-[12px] font-semibold text-[#161618]"
          >
            <span>Filtered by “{searchQuery}”</span>
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* C. Two-Column Grid of Rounded White Study Cards */}
      {!isHydrated ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:gap-5">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-[270px] animate-pulse rounded-[24px] bg-white p-6"
            />
          ))}
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="rounded-[24px] bg-white p-10 text-center shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
            <FolderOpen className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-[17px] font-bold text-[#161618]">
            {documents.length === 0
              ? "No study materials stored in IndexedDB yet"
              : `No documents match ${activeFilter}${searchQuery ? ` and “${searchQuery}”` : ""}`}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[#666870]">
            {documents.length === 0
              ? "Drop or choose a real PDF, PPTX, DOCX, TXT, or MD file above to extract its pages locally into IndexedDB."
              : "Upload a matching file above or clear your active filter."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            {documents.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("All");
                  setSearchQuery("");
                }}
                className="pw-focus min-h-[40px] rounded-full bg-[#161618] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#27272b]"
              >
                Show All Materials
              </button>
            ) : (
              <button
                type="button"
                onClick={() => uploadButtonRef.current?.openFilePicker()}
                className="pw-focus min-h-[40px] rounded-full bg-[#161618] px-5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#27272b]"
              >
                Upload Study File
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:gap-5">
          {filteredDocs.map((doc) => {
            const isRenaming = renamingId === doc.id;
            const upperType = doc.fileType.toUpperCase();
            const docCounts = mcqCountsByDoc.get(doc.id) ?? {
              total: 0,
              practice: 0,
              exam: 0,
            };
            const docMcqCount = docCounts.total;
            const docMasteryStats = masteryByDoc.get(doc.id);
            const docMastery =
              docMasteryStats && docMasteryStats.total > 0
                ? Math.round((docMasteryStats.correct / docMasteryStats.total) * 100)
                : 0;

            const typePillTone =
              upperType === "PPTX"
                ? "bg-[#b8b2f3] text-[#161618]"
                : upperType === "PDF"
                  ? "bg-[#d4f160] text-[#161618]"
                  : "bg-white text-[#161618]";

            return (
              <article
                key={doc.id}
                className="flex flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-6"
              >
                <div>
                  {/* Dark Charcoal Header Accent Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#19191b] px-3.5 py-2.5 text-white">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${typePillTone}`}
                      >
                        {upperType}
                      </span>
                      <span className="truncate text-[12px] font-semibold text-white/85">
                        {doc.fileName}
                      </span>
                    </div>

                    <span className="pw-num shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
                      {doc.unitCount} {formatUnitLabel(doc.unitLabel, doc.unitCount)}
                    </span>
                  </div>

                  {/* Optional lightweight PDF page-1 thumbnail + Title */}
                  <div className="mt-4 flex items-start gap-3.5">
                    {doc.thumbnailDataUrl ? (
                      <img
                        src={doc.thumbnailDataUrl}
                        alt={`Page 1 preview of ${doc.title}`}
                        width={56}
                        height={72}
                        className="h-[72px] w-[56px] shrink-0 rounded-[12px] object-cover ring-1 ring-black/10"
                      />
                    ) : null}

                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void renameDocument(doc.id, renameDraft);
                            setRenamingId(null);
                          }}
                          className="flex items-center gap-2"
                        >
                          <label htmlFor={`rename-${doc.id}`} className="sr-only">
                            Rename {doc.title}
                          </label>
                          <input
                            id={`rename-${doc.id}`}
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="pw-focus h-10 min-w-0 flex-1 rounded-full bg-[#f2f3f5] px-4 text-[14px] font-semibold text-[#161618]"
                          />
                          <button
                            type="submit"
                            aria-label="Save new title"
                            className="pw-focus flex size-10 items-center justify-center rounded-full bg-[#d4f160] text-[#161618]"
                          >
                            <Check className="size-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            aria-label="Cancel rename"
                            className="pw-focus flex size-10 items-center justify-center rounded-full bg-[#f2f3f5] text-[#161618]"
                          >
                            <X className="size-4" aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-balance text-[19px] font-bold leading-[1.22] tracking-[-0.02em] text-[#161618]">
                            {doc.title}
                          </h3>
                        </div>
                      )}

                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.5] text-[#63656d]">
                        {doc.summary ?? "Indexed locally in IndexedDB."}
                      </p>
                    </div>
                  </div>

                  {/* Metadata Stats Row */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-[16px] bg-[#f4f5f7] p-3">
                    <div>
                      <p className="text-[11px] font-medium text-[#666870]">MCQ Bank</p>
                      <p className="pw-num mt-0.5 text-[14px] font-bold text-[#161618]">
                        {docCounts.practice}P • {docCounts.exam}E
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#666870]">Mastery</p>
                      <p className="pw-num mt-0.5 text-[15px] font-bold text-[#161618]">
                        {docMastery > 0 ? `${docMastery}%` : "Unpracticed"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#666870]">Updated</p>
                      <p className="mt-0.5 truncate text-[12.5px] font-semibold text-[#161618]">
                        {formatRelativeTime(doc.updatedAt)}
                      </p>
                    </div>
                  </div>

                  {/* Extracted Topics */}
                  {doc.topics && doc.topics.length > 0 ? (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {doc.topics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full bg-[#f1f2f5] px-2.5 py-1 text-[11.5px] font-medium text-[#4a4c54]"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Card Actions */}
                <div className="mt-5 space-y-2.5 border-t border-black/[0.05] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={docMcqCount === 0}
                      onClick={() => handleStartPractice(doc.id)}
                      className="pw-focus inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#161618] px-4 py-2 text-[13px] font-semibold text-white transition-transform duration-150 hover:bg-[#26262a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Play className="size-3.5 fill-[#d4f160] text-[#d4f160]" aria-hidden="true" />
                      <span>Start Practice</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openGenerateModal(doc.id)}
                      className="pw-focus inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#d4f160] px-4 py-2 text-[13px] font-bold text-[#161618] transition-transform duration-150 hover:bg-[#dcf574] active:scale-[0.98]"
                    >
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      <span>Generate MCQs</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOpenedDocId(doc.id)}
                        className="pw-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#f3f4f6] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#161618] transition-colors hover:bg-[#e6e8ec]"
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        <span>Open</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(doc.id);
                          setRenameDraft(doc.title);
                        }}
                        className="pw-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#f3f4f6] px-3 py-1.5 text-[12.5px] font-medium text-[#161618] transition-colors hover:bg-[#e6e8ec]"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        <span>Rename</span>
                      </button>
                    </div>

                    <HoldToDeleteButton
                      size="sm"
                      label="Hold to delete"
                      deletedLabel="Deleted"
                      ariaLabel={`Hold to delete ${doc.title}`}
                      onDelete={() => void deleteDocument(doc.id)}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Document Inspector Modal ("Open" action — displays real IndexedDB chunks + MCQs) */}
      {openedDoc ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-preview-modal-title"
        >
          <button
            type="button"
            aria-label="Close document preview"
            onClick={() => setOpenedDocId(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <div className="relative z-10 max-h-[88dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-[26px] bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#161618] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#d4f160]">
                    {openedDoc.fileType}
                  </span>
                  <span className="text-[12.5px] font-semibold text-[#63656d]">
                    {openedDoc.unitCount}{" "}
                    {formatUnitLabel(openedDoc.unitLabel, openedDoc.unitCount)} •{" "}
                    {formatBytes(openedDoc.fileSize)}
                  </span>
                </div>
                <h2
                  id="doc-preview-modal-title"
                  className="mt-2 text-[22px] font-bold tracking-[-0.025em] text-[#161618]"
                >
                  {openedDoc.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setOpenedDocId(null)}
                aria-label="Close modal"
                className="pw-focus flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Extracted Chunks Preview */}
            <div className="mt-5 rounded-[20px] bg-[#f4f5f7] p-4">
              <div className="flex items-center justify-between text-[12.5px] font-bold text-[#161618]">
                <span className="flex items-center gap-2">
                  <BookOpen className="size-4" aria-hidden="true" />
                  <span>Extracted Source Chunks ({openedChunks.length})</span>
                </span>
                <span className="text-[11px] font-medium text-[#666870]">
                  Stored in IndexedDB
                </span>
              </div>

              {loadingChunks ? (
                <div className="mt-3 h-24 animate-pulse rounded-[14px] bg-white/80" />
              ) : openedChunks.length === 0 ? (
                <p className="mt-2 text-[12.5px] text-[#666870]">
                  No extracted text chunks available for this document.
                </p>
              ) : (
                <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
                  {openedChunks.slice(0, 8).map((chunk) => (
                    <div
                      key={chunk.id}
                      className="rounded-[14px] bg-white p-3 text-[12.5px] shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#161618]">
                          {chunk.heading ??
                            formatUnitCitation(openedDoc.unitLabel, chunk.sourcePage)}
                        </span>
                        <span className="pw-num shrink-0 rounded-full bg-[#b8b2f3]/40 px-2 py-0.5 text-[10.5px] font-bold text-[#161618]">
                          {formatUnitCitation(openedDoc.unitLabel, chunk.sourcePage)}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-3 leading-[1.45] text-[#55575f]">
                        {chunk.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Grounded MCQs for this Document */}
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-bold text-[#161618]">
                  Verified Grounded MCQs ({openedDocQuestions.length})
                </h3>
              </div>

              {openedDocQuestions.length === 0 ? (
                <p className="mt-2 rounded-[16px] bg-[#f4f5f7] p-4 text-[12.5px] text-[#63656d]">
                  No MCQs generated yet for this file. Click “Generate MCQs” below to create source-grounded questions with Gemini.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2.5">
                  {openedDocQuestions.slice(0, 4).map((q) => (
                    <div
                      key={q.id}
                      className="rounded-[18px] bg-[#19191b] p-4 text-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="rounded-full bg-[#d4f160] px-2.5 py-0.5 font-bold text-[#161618]">
                          {formatUnitCitation(openedDoc.unitLabel, q.sourcePage)}
                        </span>
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold capitalize text-white/85">
                          {q.sessionMode} • {q.difficulty} • {q.topic}
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] font-medium leading-[1.45] text-white">
                        {q.question}
                      </p>
                      <p className="mt-2 border-l-2 border-[#b8b2f3] pl-2.5 text-[11.5px] text-white/70">
                        “{q.evidenceExcerpt}”
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-black/5 pt-4">
              <button
                type="button"
                onClick={() => {
                  const id = openedDoc.id;
                  setOpenedDocId(null);
                  openGenerateModal(id);
                }}
                className="pw-focus min-h-[42px] rounded-full bg-[#d4f160] px-4 py-2 text-[13px] font-bold text-[#161618] hover:bg-[#ddf673]"
              >
                Generate MCQs
              </button>
              <button
                type="button"
                disabled={openedDocQuestions.length === 0}
                onClick={() => {
                  const id = openedDoc.id;
                  setOpenedDocId(null);
                  handleStartPractice(id);
                }}
                className="pw-focus inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#161618] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#27272b] disabled:opacity-45"
              >
                <FileText className="size-4 text-[#d4f160]" aria-hidden="true" />
                <span>Practice This Material</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Real Generate MCQs Modal (Gemini Free Tier + Zod Quality Control) */}
      {genDoc ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="generate-mcq-modal-title"
        >
          <button
            type="button"
            aria-label="Close generate modal"
            disabled={genLoading}
            onClick={() => setGenDocId(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <div className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[26px] bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4f160] px-3 py-0.5 text-[11px] font-bold text-[#161618]">
                  <Sparkles className="size-3" aria-hidden="true" />
                  <span>Source-Grounded MCQ Generator</span>
                </span>
                <h2
                  id="generate-mcq-modal-title"
                  className="mt-2 text-[20px] font-bold tracking-[-0.025em] text-[#161618]"
                >
                  {genDoc.title}
                </h2>
              </div>

              <button
                type="button"
                disabled={genLoading}
                onClick={() => setGenDocId(null)}
                aria-label="Close modal"
                className="pw-focus flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb] disabled:opacity-40"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {!hasAiKeyReady ? (
              <div className="mt-4 rounded-[18px] bg-[#19191b] p-4 text-white">
                <div className="flex items-center gap-2 text-[13px] font-bold text-[#d4f160]">
                  <KeyRound className="size-4" aria-hidden="true" />
                  <span>No AI provider configured</span>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-[1.5] text-white/75">
                  Add your Google Gemini API key or select Local Ollama in Settings to generate source-grounded MCQs from your uploaded notes.
                </p>
                <Link
                  href="/settings"
                  onClick={() => setGenDocId(null)}
                  className="pw-focus-dark mt-3 inline-flex min-h-[38px] items-center rounded-full bg-[#d4f160] px-4 py-1.5 text-[12.5px] font-bold text-[#161618] hover:bg-[#ddf672]"
                >
                  Configure Key in Settings
                </Link>
              </div>
            ) : null}

            <form onSubmit={handleRunGeneration} className="mt-5 space-y-4">
              {/* Target Mode: Practice vs Exam (Separate Banks) */}
              <fieldset>
                <legend className="text-[12.5px] font-bold text-[#161618]">
                  Generate For Mode (Separate Question Banks)
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        mode: "practice" as PracticeMode,
                        title: "Practice",
                        desc: "Concept-building & guided explanations",
                      },
                      {
                        mode: "exam" as PracticeMode,
                        title: "Exam",
                        desc: "High-rigor scenarios & closer distractors",
                      },
                    ]
                  ).map((item) => {
                    const active = genSessionMode === item.mode;
                    return (
                      <button
                        key={item.mode}
                        type="button"
                        disabled={genLoading}
                        onClick={() => setGenSessionMode(item.mode)}
                        aria-pressed={active}
                        className={`pw-focus flex flex-col items-start rounded-[16px] p-3 text-left transition-colors ${
                          active
                            ? "bg-[#161618] text-white"
                            : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb]"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-[13.5px] font-bold">{item.title}</span>
                          <span
                            className={`size-2 rounded-full ${
                              active
                                ? item.mode === "practice"
                                  ? "bg-[#d4f160]"
                                  : "bg-[#b8b2f3]"
                                : "bg-[#c6c8d0]"
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                        <span
                          className={`mt-0.5 text-[11px] leading-[1.35] ${
                            active ? "text-white/70" : "text-[#63656d]"
                          }`}
                        >
                          {item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Student-Controlled Difficulty */}
              <fieldset>
                <legend className="text-[12.5px] font-bold text-[#161618]">
                  Difficulty (Student-Controlled)
                </legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(["easy", "medium", "hard"] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      disabled={genLoading}
                      onClick={() => setGenDifficulty(lvl)}
                      aria-pressed={genDifficulty === lvl}
                      className={`pw-focus h-10 rounded-full text-[13px] font-bold capitalize transition-colors ${
                        genDifficulty === lvl
                          ? "bg-[#161618] text-white"
                          : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb]"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Question Count */}
              <fieldset>
                <legend className="text-[12.5px] font-bold text-[#161618]">
                  Questions to Generate
                </legend>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {[3, 5, 8, 10].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      disabled={genLoading}
                      onClick={() => setGenCount(cnt)}
                      aria-pressed={genCount === cnt}
                      className={`pw-focus pw-num h-10 rounded-full text-[13px] font-bold transition-colors ${
                        genCount === cnt
                          ? "bg-[#d4f160] text-[#161618]"
                          : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb]"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Optional Topic Focus */}
              <div>
                <label
                  htmlFor="gen-topic-focus"
                  className="block text-[12.5px] font-bold text-[#161618]"
                >
                  Topic Focus (Optional)
                </label>
                <input
                  id="gen-topic-focus"
                  type="text"
                  disabled={genLoading}
                  value={genTopicFocus}
                  onChange={(e) => setGenTopicFocus(e.target.value)}
                  placeholder="e.g., Congestion control, AVL rotations, page tables…"
                  className="pw-focus mt-1.5 h-11 w-full rounded-full bg-[#f3f4f6] px-4 text-[13px] font-medium text-[#161618] placeholder:text-[#84868e]"
                />
              </div>

              {/* Live Staged Progress Bar & Completion Status */}
              {genProgress ? (
                <McqGenerationProgress
                  progress={genProgress}
                  startedAt={genStartedAt}
                />
              ) : null}

              {/* Error State */}
              {genError ? (
                <div
                  role="alert"
                  className="rounded-[16px] bg-[#fee2e2] p-3.5 text-[12.5px] font-medium text-[#991b1b]"
                >
                  {genError}
                </div>
              ) : null}

              {/* Success & Quality Control Report */}
              {genResult ? (
                <div
                  role="status"
                  className="rounded-[18px] bg-[#19191b] p-4 text-white"
                >
                  <div className="flex items-center gap-2 text-[13.5px] font-bold text-[#d4f160]">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    <span>
                      Saved {genResult.mcqs.length} verified MCQs ({genResult.modelUsed})
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-white/75">
                    Zod schema, exact {genDoc.unitLabel} verification, excerpt grounding, and deduplication passed.
                    {genResult.rejectedCount > 0
                      ? ` Filtered out ${genResult.rejectedCount} ungrounded or duplicate candidate(s).`
                      : ""}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const id = genDoc.id;
                      const m = genSessionMode;
                      setGenDocId(null);
                      handleStartPractice(id, m);
                    }}
                    className="pw-focus-dark mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#d4f160] px-4 py-1.5 text-[12.5px] font-bold text-[#161618]"
                  >
                    <Play className="size-3.5 fill-[#161618]" aria-hidden="true" />
                    <span>
                      Start {genSessionMode === "exam" ? "Exam" : "Practice"} Now
                    </span>
                  </button>
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 border-t border-black/5 pt-4">
                <button
                  type="button"
                  disabled={genLoading}
                  onClick={() => setGenDocId(null)}
                  className="pw-focus min-h-[42px] rounded-full bg-[#f2f3f5] px-4 py-2 text-[13px] font-semibold text-[#161618] hover:bg-[#e5e7eb] disabled:opacity-45"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={genLoading || !hasAiKeyReady}
                  className="pw-focus inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#161618] px-5 py-2 text-[13px] font-bold text-white transition-transform hover:bg-[#27272b] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {genLoading ? (
                    <>
                      <Loader2 className="size-4 animate-spin text-[#d4f160]" aria-hidden="true" />
                      <span>Generating &amp; Validating…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4 text-[#d4f160]" aria-hidden="true" />
                      <span>
                        Generate {genCount}{" "}
                        {genSessionMode === "exam" ? "Exam" : "Practice"} MCQs
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
