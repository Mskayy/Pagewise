"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "framer-motion";
import { AlertCircle, UploadCloud } from "lucide-react";

export type UploadButtonStage =
  | "idle"
  | "dragging"
  | "uploading"
  | "complete"
  | "error";

export interface AnimatedUploadButtonHandle {
  openFilePicker: () => void;
  submitFiles: (files: File[]) => Promise<void>;
}

export interface AnimatedUploadButtonProps {
  onFilesSelected?: (files: File[]) => Promise<void>;
  onUploadFile?: (file: File) => Promise<void>;
  accept?: string;
  progress?: number;
  disabled?: boolean;
  multiple?: boolean;
  variant?: "default" | "sidebar";
  externalDragOver?: boolean;
  className?: string;
}

interface FileBadgeMeta {
  label: string;
  bg: string;
  text: string;
  accent: string;
}

const DEFAULT_ACCEPT = ".pdf,.pptx,.docx,.txt,.md";
const COMPLETE_COMPACT_MS = 380;
const COMPLETE_RESET_MS = 1850;
const ERROR_RESET_MS = 2500;
const MIN_UPLOAD_VISUAL_MS = 420;

const BADGE_PRESETS: Record<string, FileBadgeMeta> = {
  PDF: {
    label: "PDF",
    bg: "#ef4444",
    text: "#ffffff",
    accent: "#fca5a5",
  },
  PPTX: {
    label: "PPTX",
    bg: "#f97316",
    text: "#ffffff",
    accent: "#fdba74",
  },
  DOCX: {
    label: "DOCX",
    bg: "#3b82f6",
    text: "#ffffff",
    accent: "#93c5fd",
  },
  TXT: {
    label: "TXT",
    bg: "#b8b2f3",
    text: "#161618",
    accent: "#dcd8fb",
  },
  MD: {
    label: "MD",
    bg: "#b8b2f3",
    text: "#161618",
    accent: "#dcd8fb",
  },
};

function getBadgeFromFileName(fileName: string): FileBadgeMeta {
  const ext = fileName.split(".").pop()?.toUpperCase() ?? "";
  if (ext && BADGE_PRESETS[ext]) return BADGE_PRESETS[ext];
  if (ext === "PPT") return BADGE_PRESETS.PPTX;
  if (ext === "DOC") return BADGE_PRESETS.DOCX;
  if (ext === "MARKDOWN") return BADGE_PRESETS.MD;
  return {
    label: ext ? ext.slice(0, 4) : "FILE",
    bg: "#161618",
    text: "#d4f160",
    accent: "#4b4d55",
  };
}

function getBadgeFromDataTransfer(dt: DataTransfer | null): FileBadgeMeta {
  if (!dt) return BADGE_PRESETS.PDF;

  if (dt.files && dt.files.length > 0 && dt.files[0]?.name) {
    return getBadgeFromFileName(dt.files[0].name);
  }

  const items = Array.from(dt.items ?? []);
  for (const item of items) {
    if (item.kind !== "file") continue;
    const mime = item.type.toLowerCase();
    if (mime.includes("pdf")) return BADGE_PRESETS.PDF;
    if (mime.includes("presentation") || mime.includes("powerpoint")) {
      return BADGE_PRESETS.PPTX;
    }
    if (mime.includes("wordprocessingml") || mime.includes("msword")) {
      return BADGE_PRESETS.DOCX;
    }
    if (mime.includes("markdown")) return BADGE_PRESETS.MD;
    if (mime.includes("text/plain")) return BADGE_PRESETS.TXT;
  }

  return BADGE_PRESETS.PDF;
}

function truncateFileName(name: string, maxLen = 19): string {
  const cleaned = name.replace(/\.[^/.]+$/, "").trim() || name;
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function summarizeErrorMessage(raw: string): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (/unsupported/i.test(clean)) return "Unsupported file type";
  if (/scanned|image-only|no selectable text/i.test(clean)) {
    return "Scanned PDF — no text found";
  }
  if (/empty|0 bytes/i.test(clean)) return "File is empty";
  if (/25 mb|exceeds/i.test(clean)) return "File exceeds 25 MB limit";
  if (clean.length <= 28) return clean;
  return `${clean.slice(0, 27).trimEnd()}…`;
}

function MiniFileBadge({
  meta,
  compact = false,
  tiny = false,
  layoutId,
  floating = false,
  lifted = false,
  reducedMotion = false,
}: {
  meta: FileBadgeMeta;
  compact?: boolean;
  tiny?: boolean;
  layoutId: string;
  floating?: boolean;
  lifted?: boolean;
  reducedMotion?: boolean;
}) {
  const sizeClass = tiny
    ? "h-[24px] w-[21px] p-[2px]"
    : compact
      ? "h-[30px] w-[26px] p-[3px]"
      : "h-[38px] w-[32px] p-[4px]";
  const labelFontSize = tiny ? "5.5px" : compact ? "6.5px" : "7.5px";

  return (
    <motion.div
      layoutId={layoutId}
      aria-hidden="true"
      animate={
        floating
          ? {
              y: lifted
                ? tiny
                  ? -7
                  : -11
                : reducedMotion
                  ? 0
                  : [0, tiny ? -2.5 : -3.5, 0],
              rotate: lifted ? -5 : -11,
              scale: lifted ? 1.08 : 1,
            }
          : {
              y: 0,
              rotate: 0,
              scale: 1,
            }
      }
      transition={
        floating && !lifted && !reducedMotion
          ? {
              layout: { type: "spring", stiffness: 420, damping: 32 },
              y: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
              rotate: { type: "spring", stiffness: 360, damping: 26 },
              scale: { type: "spring", stiffness: 360, damping: 26 },
            }
          : {
              type: "spring",
              stiffness: 420,
              damping: 30,
            }
      }
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden rounded-[6px] border border-[#161618]/12 bg-white shadow-[0_6px_14px_rgba(22,22,24,0.16)] ${sizeClass}`}
    >
      {/* Top dog-ear fold */}
      <span
        className="pointer-events-none absolute right-0 top-0 h-[7px] w-[7px] rounded-bl-[3px] bg-[#eceef2]"
        style={{
          clipPath: "polygon(0 0, 100% 100%, 0 100%)",
        }}
      />

      {/* Micro document lines */}
      <div className="mt-[2px] flex flex-col gap-[2px] pr-[5px]">
        <span className="h-[1.8px] w-full rounded-full bg-[#d4d6dc]" />
        <span className="h-[1.8px] w-[72%] rounded-full bg-[#e2e4ea]" />
      </div>

      {/* Colored extension ribbon */}
      <span
        className="flex w-full items-center justify-center rounded-[3px] py-[1.5px] text-center font-extrabold leading-none tracking-[0.02em]"
        style={{
          backgroundColor: meta.bg,
          color: meta.text,
          fontSize: labelFontSize,
        }}
      >
        {meta.label}
      </span>
    </motion.div>
  );
}

function CircularArcLoader({
  reducedMotion,
  compact = false,
}: {
  reducedMotion: boolean;
  compact?: boolean;
}) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center rounded-full bg-[#161618]/[0.06] ${
        compact ? "size-7" : "size-9"
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        className={`${compact ? "size-7" : "size-9"} ${
          reducedMotion ? "" : "animate-spin"
        }`}
        style={{ animationDuration: "0.95s" }}
        fill="none"
      >
        <circle
          cx="18"
          cy="18"
          r="13.5"
          stroke="rgba(22,22,24,0.12)"
          strokeWidth="2.8"
        />
        <path
          d="M18 4.5 A13.5 13.5 0 0 1 31.5 18"
          stroke="#161618"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
      <UploadCloud
        className={`absolute text-[#161618] ${compact ? "size-[12px]" : "size-[15px]"}`}
        strokeWidth={2.1}
      />
    </span>
  );
}

function AnimatedCheckmark({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5 shrink-0 text-white"
      fill="none"
      aria-hidden="true"
    >
      <motion.path
        d="M5 12.75L9.75 17.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export const AnimatedUploadButton = forwardRef<
  AnimatedUploadButtonHandle,
  AnimatedUploadButtonProps
>(function AnimatedUploadButton(
  {
    onFilesSelected,
    onUploadFile,
    accept = DEFAULT_ACCEPT,
    progress,
    disabled = false,
    multiple = true,
    variant = "default",
    externalDragOver = false,
    className = "",
  },
  ref
) {
  const isSidebar = variant === "sidebar";
  const reducedMotion = useReducedMotion() ?? false;
  const layoutGroupId = useId();
  const badgeLayoutId = `${layoutGroupId}-file-badge`;

  const [stage, setStage] = useState<UploadButtonStage>("idle");
  const [completePhase, setCompletePhase] = useState<"compact" | "expanded">("compact");
  const [badgeMeta, setBadgeMeta] = useState<FileBadgeMeta>(BADGE_PRESETS.PDF);
  const [activeFileName, setActiveFileName] = useState<string>("");
  const [extraFileCount, setExtraFileCount] = useState<number>(0);
  const [internalProgress, setInternalProgress] = useState<number>(0);
  const [errorText, setErrorText] = useState<string>("Upload failed");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  // Keep internal progress synced smoothly with external progress when uploading
  useEffect(() => {
    if (stage !== "uploading") return;
    if (typeof progress === "number" && Number.isFinite(progress)) {
      const clamped = Math.max(4, Math.min(100, Math.round(progress)));
      setInternalProgress((prev) => Math.max(prev, clamped));
    }
  }, [progress, stage]);

  const displayProgress = useMemo(() => {
    if (stage === "complete") return 100;
    if (stage !== "uploading") return 0;
    if (typeof progress === "number" && Number.isFinite(progress)) {
      return Math.max(4, Math.min(100, Math.round(Math.max(internalProgress, progress))));
    }
    return Math.max(4, Math.min(99, internalProgress));
  }, [internalProgress, progress, stage]);

  const runUpload = useCallback(
    async (files: File[]) => {
      if (disabled || files.length === 0) return;
      if (stage === "uploading") return;

      clearScheduledTimers();

      const primary = files[0];
      setBadgeMeta(getBadgeFromFileName(primary.name));
      setActiveFileName(primary.name);
      setExtraFileCount(Math.max(0, files.length - 1));
      setInternalProgress(4);
      setErrorText("");
      setStage("uploading");

      const startedAt = Date.now();

      // Gentle upward tick only when caller does not supply external progress
      let fallbackInterval: number | null = null;
      if (typeof progress !== "number") {
        fallbackInterval = window.setInterval(() => {
          setInternalProgress((prev) => {
            if (prev >= 90) return prev;
            const step = prev < 40 ? 11 : prev < 75 ? 7 : 3;
            return Math.min(90, prev + step);
          });
        }, 160);
      }

      try {
        if (onFilesSelected) {
          await onFilesSelected(files);
        } else if (onUploadFile) {
          for (let i = 0; i < files.length; i += 1) {
            setActiveFileName(files[i].name);
            setBadgeMeta(getBadgeFromFileName(files[i].name));
            await onUploadFile(files[i]);
            if (typeof progress !== "number") {
              setInternalProgress(Math.round(((i + 1) / files.length) * 95));
            }
          }
        }

        if (fallbackInterval !== null) {
          window.clearInterval(fallbackInterval);
          fallbackInterval = null;
        }

        if (!mountedRef.current) return;

        // Ensure brief readable progress sweep even for very small local text files
        setInternalProgress(100);
        const elapsed = Date.now() - startedAt;
        const remaining = reducedMotion ? 0 : Math.max(0, MIN_UPLOAD_VISUAL_MS - elapsed);

        scheduleTimer(() => {
          setStage("complete");
          setCompletePhase(reducedMotion ? "expanded" : "compact");

          if (!reducedMotion) {
            scheduleTimer(() => {
              setCompletePhase("expanded");
            }, COMPLETE_COMPACT_MS);
          }

          scheduleTimer(() => {
            setStage("idle");
            setInternalProgress(0);
            setActiveFileName("");
            setExtraFileCount(0);
            setBadgeMeta(BADGE_PRESETS.PDF);
          }, COMPLETE_RESET_MS);
        }, remaining);
      } catch (err) {
        if (fallbackInterval !== null) {
          window.clearInterval(fallbackInterval);
        }
        if (!mountedRef.current) return;

        const message =
          err instanceof Error ? err.message : "Could not process file";
        setErrorText(summarizeErrorMessage(message));
        setStage("error");
        setInternalProgress(0);

        scheduleTimer(() => {
          setStage("idle");
          setErrorText("");
          setActiveFileName("");
          setExtraFileCount(0);
          setBadgeMeta(BADGE_PRESETS.PDF);
        }, ERROR_RESET_MS);
      }
    },
    [
      clearScheduledTimers,
      disabled,
      onFilesSelected,
      onUploadFile,
      progress,
      reducedMotion,
      scheduleTimer,
      stage,
    ]
  );

  const openFilePicker = useCallback(() => {
    if (disabled || stage === "uploading" || stage === "complete") return;
    fileInputRef.current?.click();
  }, [disabled, stage]);

  useImperativeHandle(
    ref,
    () => ({
      openFilePicker,
      submitFiles: runUpload,
    }),
    [openFilePicker, runUpload]
  );

  const handleDragEnter = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled || stage === "uploading" || stage === "complete") return;
    const dt = e.dataTransfer;
    const hasFiles =
      Boolean(dt?.types && Array.from(dt.types).includes("Files")) ||
      Boolean(dt?.items && Array.from(dt.items).some((item) => item.kind === "file"));
    if (!hasFiles) return;

    dragDepthRef.current += 1;
    setBadgeMeta(getBadgeFromDataTransfer(e.dataTransfer));
    setStage("dragging");
  };

  const handleDragOver = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0 && stage === "dragging") {
      setStage("idle");
      setBadgeMeta(BADGE_PRESETS.PDF);
    }
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;

    if (disabled || stage === "uploading" || stage === "complete") return;
    const dropped = Array.from(e.dataTransfer?.files ?? []);
    if (dropped.length === 0) {
      setStage("idle");
      setBadgeMeta(BADGE_PRESETS.PDF);
      return;
    }

    const toProcess = multiple ? dropped : [dropped[0]];
    void runUpload(toProcess);
  };

  const handleInputChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    void runUpload(multiple ? list : [list[0]]);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openFilePicker();
    }
  };

  const ariaAnnouncement = useMemo(() => {
    if (stage === "dragging") return "Release to upload study file.";
    if (stage === "uploading") {
      return `Uploading ${activeFileName || "file"}, ${displayProgress} percent.`;
    }
    if (stage === "complete") return "Uploaded successfully.";
    if (stage === "error") return `Upload error: ${errorText}`;
    return "";
  }, [activeFileName, displayProgress, errorText, stage]);

  const effectiveStage: UploadButtonStage =
    stage === "idle" && externalDragOver && !disabled ? "dragging" : stage;

  const isCompactComplete =
    effectiveStage === "complete" && completePhase === "compact";
  const showFloatingBadge =
    effectiveStage === "idle" || effectiveStage === "dragging";

  const pillClasses = isSidebar
    ? effectiveStage === "complete"
      ? isCompactComplete
        ? "h-[46px] w-[52px] border border-[#059669] bg-[#059669] px-0 text-white shadow-[0_10px_22px_rgba(5,150,105,0.34)]"
        : "h-[46px] w-full border border-[#059669] bg-[#059669] px-4 text-white shadow-[0_10px_22px_rgba(5,150,105,0.34)]"
      : effectiveStage === "error"
        ? "h-[46px] w-full border border-[#dc2626] bg-[#dc2626] px-3 text-white shadow-[0_10px_20px_rgba(220,38,38,0.28)]"
        : effectiveStage === "dragging"
          ? "h-[46px] w-full border-2 border-dashed border-[#161618]/65 bg-white px-2 pr-3 text-[#161618] shadow-[0_10px_22px_rgba(22,22,24,0.16)]"
          : effectiveStage === "uploading"
            ? "h-[46px] w-full border border-[#161618]/15 bg-white px-2 pr-3 text-[#161618] shadow-[0_8px_20px_rgba(22,22,24,0.14)]"
            : "h-[46px] w-full border border-[#161618]/12 bg-white px-2 pr-3.5 text-[#161618] shadow-[0_6px_18px_rgba(22,22,24,0.12)] hover:border-[#161618]/25 hover:shadow-[0_10px_22px_rgba(22,22,24,0.16)]"
    : effectiveStage === "complete"
      ? isCompactComplete
        ? "h-[58px] w-[66px] border border-[#059669] bg-[#059669] px-0 text-white shadow-[0_14px_30px_rgba(5,150,105,0.34)]"
        : "h-[58px] min-w-[184px] border border-[#059669] bg-[#059669] px-6 text-white shadow-[0_14px_30px_rgba(5,150,105,0.34)]"
      : effectiveStage === "error"
        ? "h-[58px] min-w-[264px] max-w-[330px] border border-[#dc2626] bg-[#dc2626] px-4 text-white shadow-[0_12px_28px_rgba(220,38,38,0.28)]"
        : effectiveStage === "dragging"
          ? "h-[58px] min-w-[272px] sm:min-w-[296px] border-2 border-dashed border-[#161618]/55 bg-[#fafde8] px-3 pr-6 text-[#161618] shadow-[0_14px_34px_rgba(212,241,96,0.28)]"
          : effectiveStage === "uploading"
            ? "h-[58px] min-w-[280px] sm:min-w-[310px] border border-[#161618]/[0.1] bg-white px-3 pr-5 text-[#161618] shadow-[0_10px_28px_rgba(22,22,24,0.09)]"
            : "h-[58px] min-w-[272px] sm:min-w-[296px] border border-[#161618]/[0.09] bg-white px-3 pr-6 text-[#161618] shadow-[0_10px_28px_rgba(22,22,24,0.08),0_2px_6px_rgba(22,22,24,0.04)] hover:border-[#161618]/20 hover:shadow-[0_14px_32px_rgba(22,22,24,0.11)]";

  return (
    <LayoutGroup id={layoutGroupId}>
      <div
        className={`relative flex flex-col items-center ${
          isSidebar ? "w-full pt-5" : "inline-flex pt-7"
        } ${className}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple={multiple}
          accept={accept}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => handleInputChange(e.target.files)}
          className="sr-only"
        />

        {/* Screen-reader live region */}
        <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {ariaAnnouncement}
        </span>

        {/* Floating mini file-badge card above the pill in idle & dragging */}
        <div className="pointer-events-none relative flex w-full justify-center">
          <div
            className={`relative flex items-center justify-center ${
              isSidebar ? "w-full" : "inline-flex"
            }`}
          >
            {showFloatingBadge ? (
              <div
                className={`pointer-events-none absolute z-20 ${
                  isSidebar ? "-top-4 left-7" : "-top-6 left-11"
                }`}
              >
                <MiniFileBadge
                  meta={badgeMeta}
                  compact={isSidebar}
                  layoutId={badgeLayoutId}
                  floating
                  lifted={effectiveStage === "dragging"}
                  reducedMotion={reducedMotion}
                />
              </div>
            ) : null}

            {/* Floating percentage readout above top-right edge while uploading */}
            <AnimatePresence>
              {effectiveStage === "uploading" ? (
                <motion.span
                  key="upload-pct-pill"
                  initial={{ opacity: 0, y: 6, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.92 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18 }}
                  className={`pw-num pointer-events-none absolute z-20 rounded-full bg-[#161618] font-bold tracking-tight text-[#d4f160] shadow-[0_6px_14px_rgba(22,22,24,0.22)] ${
                    isSidebar
                      ? "-top-6 right-1.5 px-2 py-0.5 text-[10.5px]"
                      : "-top-7 right-3 px-2.5 py-0.5 text-[11.5px]"
                  }`}
                >
                  {displayProgress}%
                </motion.span>
              ) : null}
            </AnimatePresence>

            {/* Primary Morphing Pill Button */}
            <motion.button
              type="button"
              layout
              disabled={disabled}
              onClick={openFilePicker}
              onKeyDown={handleKeyDown}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              aria-label={
                effectiveStage === "uploading"
                  ? `Uploading ${activeFileName}, ${displayProgress}%`
                  : effectiveStage === "complete"
                    ? "Uploaded"
                    : effectiveStage === "error"
                      ? `Upload failed: ${errorText}`
                      : "Drop file to upload or press Enter to choose a study file"
              }
              animate={
                effectiveStage === "error" && !reducedMotion
                  ? { x: [0, -6, 6, -4, 4, -2, 0] }
                  : { x: 0 }
              }
              whileHover={
                effectiveStage === "idle" && !disabled && !reducedMotion
                  ? { y: -1.5, scale: 1.01 }
                  : undefined
              }
              whileTap={
                effectiveStage === "idle" && !disabled && !reducedMotion
                  ? { scale: 0.985 }
                  : undefined
              }
              transition={{
                layout: {
                  type: "spring",
                  stiffness: 420,
                  damping: 34,
                },
                x: { duration: 0.42, ease: "easeInOut" },
              }}
              className={`pw-focus pointer-events-auto relative inline-flex select-none items-center justify-center overflow-hidden rounded-full font-semibold tracking-[-0.015em] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                isSidebar ? "text-[13px]" : "text-[15px]"
              } ${pillClasses}`}
            >
              {/* Soft inner left-to-right progress fill sweep while uploading */}
              <AnimatePresence>
                {effectiveStage === "uploading" ? (
                  <motion.span
                    key="inner-progress-fill"
                    aria-hidden="true"
                    initial={{ width: "4%", opacity: 0.7 }}
                    animate={{ width: `${displayProgress}%`, opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{
                      width: {
                        duration: reducedMotion ? 0 : 0.32,
                        ease: [0.22, 1, 0.36, 1],
                      },
                      opacity: { duration: 0.18 },
                    }}
                    className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#d4f160]/45 via-[#d4f160]/65 to-[#b8b2f3]/40"
                  />
                ) : null}
              </AnimatePresence>

              {/* Emerald green sweep overlay on complete */}
              <AnimatePresence>
                {effectiveStage === "complete" ? (
                  <motion.span
                    key="emerald-complete-sweep"
                    aria-hidden="true"
                    initial={reducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    exit={{ opacity: 0 }}
                    style={{ transformOrigin: "0% 50%" }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.3,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0f9d58] to-[#059669]"
                  />
                ) : null}
              </AnimatePresence>

              {/* Pill Foreground Content */}
              <div
                className={`relative z-10 flex w-full items-center justify-center ${
                  isSidebar ? "gap-2" : "gap-3"
                }`}
              >
                {effectiveStage === "idle" || effectiveStage === "dragging" ? (
                  <>
                    <span
                      className={`flex shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                        isSidebar ? "size-8" : "size-10"
                      } ${
                        effectiveStage === "dragging"
                          ? "bg-[#d4f160] text-[#161618]"
                          : isSidebar
                            ? "bg-[#161618] text-[#d4f160]"
                            : "bg-[#f3f4f6] text-[#161618]"
                      }`}
                    >
                      <UploadCloud
                        className={isSidebar ? "size-[15px]" : "size-[19px]"}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </span>

                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={effectiveStage}
                        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -5 }}
                        transition={{ duration: reducedMotion ? 0 : 0.16 }}
                        className={`truncate whitespace-nowrap font-semibold text-[#161618] ${
                          isSidebar ? "text-[13px]" : "text-[15px]"
                        }`}
                      >
                        {effectiveStage === "dragging"
                          ? isSidebar
                            ? "Release file"
                            : "Release to upload"
                          : isSidebar
                            ? "Drop or upload"
                            : "Drop file to upload"}
                      </motion.span>
                    </AnimatePresence>
                  </>
                ) : null}

                {effectiveStage === "uploading" ? (
                  <div
                    className={`flex w-full min-w-0 items-center ${
                      isSidebar ? "gap-1.5" : "gap-2.5"
                    }`}
                  >
                    <CircularArcLoader
                      reducedMotion={reducedMotion}
                      compact={isSidebar}
                    />

                    {/* Floating badge lands smoothly right inside the pill */}
                    <MiniFileBadge
                      meta={badgeMeta}
                      compact={!isSidebar}
                      tiny={isSidebar}
                      layoutId={badgeLayoutId}
                      reducedMotion={reducedMotion}
                    />

                    <div className="min-w-0 flex-1 text-left">
                      <p
                        className={`truncate font-semibold leading-tight text-[#161618] ${
                          isSidebar ? "text-[12px]" : "text-[14px]"
                        }`}
                      >
                        {truncateFileName(
                          activeFileName || "Study Material",
                          isSidebar ? 11 : 19
                        )}
                        {extraFileCount > 0 ? ` +${extraFileCount}` : ""}
                      </p>
                      {!isSidebar ? (
                        <p className="mt-0.5 text-[11px] font-medium leading-none text-[#555863]">
                          Extracting locally…
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {effectiveStage === "complete" ? (
                  <div className="flex items-center justify-center gap-1.5">
                    <AnimatedCheckmark reducedMotion={reducedMotion} />
                    <AnimatePresence initial={false}>
                      {!isCompactComplete ? (
                        <motion.span
                          key="uploaded-label"
                          initial={
                            reducedMotion
                              ? { opacity: 1, width: "auto" }
                              : { opacity: 0, width: 0, x: -4 }
                          }
                          animate={{ opacity: 1, width: "auto", x: 0 }}
                          exit={{ opacity: 0, width: 0 }}
                          transition={{
                            duration: reducedMotion ? 0 : 0.24,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className={`overflow-hidden whitespace-nowrap font-bold tracking-[-0.01em] text-white ${
                            isSidebar ? "text-[13.5px]" : "text-[15px]"
                          }`}
                        >
                          Uploaded
                        </motion.span>
                      ) : null}
                    </AnimatePresence>
                  </div>
                ) : null}

                {effectiveStage === "error" ? (
                  <div className="flex min-w-0 items-center justify-center gap-1.5">
                    <AlertCircle
                      className={`${
                        isSidebar ? "size-4" : "size-[19px]"
                      } shrink-0 text-white`}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span
                      className={`truncate font-semibold text-white ${
                        isSidebar ? "text-[12px]" : "text-[13.5px]"
                      }`}
                    >
                      {errorText || "Upload failed"}
                    </span>
                  </div>
                ) : null}
              </div>
            </motion.button>
          </div>
        </div>
      </div>
    </LayoutGroup>
  );
});
