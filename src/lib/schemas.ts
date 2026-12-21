import { z } from "zod";

export const FileTypeSchema = z.enum(["pdf", "pptx", "docx", "txt", "md"]);
export type FileType = z.infer<typeof FileTypeSchema>;

export const UnitLabelSchema = z.enum(["page", "slide", "section"]);
export type UnitLabel = z.infer<typeof UnitLabelSchema>;

export const DocumentStatusSchema = z.enum(["ready", "processing", "error"]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const DifficultySchema = z.enum(["easy", "medium", "hard"]);
export type DifficultyLevel = z.infer<typeof DifficultySchema>;

export const PracticeModeSchema = z.enum(["practice", "exam"]);
export type PracticeMode = z.infer<typeof PracticeModeSchema>;

export const StudyDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  fileName: z.string().min(1),
  fileType: FileTypeSchema,
  unitLabel: UnitLabelSchema,
  unitCount: z.number().int().nonnegative(),
  fileSize: z.number().int().nonnegative(),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  thumbnailDataUrl: z.string().optional(),
  status: DocumentStatusSchema,
  errorMessage: z.string().optional(),
  summary: z.string().optional(),
  topics: z.array(z.string()).optional(),
});
export type StudyDocument = z.infer<typeof StudyDocumentSchema>;

export const DocumentChunkSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().min(1),
  sourcePage: z.number().int().min(1),
  heading: z.string().optional(),
  text: z.string().min(1),
});
export type DocumentChunk = z.infer<typeof DocumentChunkSchema>;

const BANNED_OPTION_PATTERNS = [
  /^all of the above\.?$/i,
  /^none of the above\.?$/i,
  /^both [a-d] and [a-d]\.?$/i,
];

function validateDistinctOptions(options: [string, string, string, string]) {
  const normalized = options.map((opt) =>
    opt.trim().toLowerCase().replace(/\s+/g, " ")
  );
  if (new Set(normalized).size !== 4) return false;
  return !normalized.some((opt) =>
    BANNED_OPTION_PATTERNS.some((pattern) => pattern.test(opt))
  );
}

export const McqOptionsSchema = z
  .tuple([
    z.string().trim().min(1),
    z.string().trim().min(1),
    z.string().trim().min(1),
    z.string().trim().min(1),
  ])
  .refine(validateDistinctOptions, {
    message:
      "Options must be 4 distinct non-empty strings without 'all/none of the above'.",
  });

export const RawAiMcqSchema = z.object({
  topic: z.string().trim().min(2),
  difficulty: DifficultySchema,
  question: z.string().trim().min(10),
  options: McqOptionsSchema,
  correctIndex: z.number().int().min(0).max(3),
  sourcePage: z.number().int().min(1),
  evidenceExcerpt: z.string().trim().min(10),
  explanation: z.string().trim().min(10),
});
export type RawAiMcq = z.infer<typeof RawAiMcqSchema>;

export const McqItemSchema = RawAiMcqSchema.extend({
  id: z.string().min(1),
  documentId: z.string().min(1),
  sessionMode: PracticeModeSchema.default("practice"),
  createdAt: z.number().int().positive(),
});
export type McqItem = z.infer<typeof McqItemSchema>;

export const TopicBreakdownEntrySchema = z.object({
  correct: z.number().int().nonnegative(),
  total: z.number().int().positive(),
});
export type TopicBreakdownEntry = z.infer<typeof TopicBreakdownEntrySchema>;

export const AttemptQuestionRecordSchema = z.object({
  questionId: z.string().min(1),
  topic: z.string().min(1),
  difficulty: DifficultySchema,
  question: z.string().min(1),
  selectedIndex: z.number().int().min(-1).max(3),
  selectedOption: z.string(),
  correctIndex: z.number().int().min(0).max(3),
  correctOption: z.string().min(1),
  isCorrect: z.boolean(),
  sourcePage: z.number().int().min(1),
  unitLabel: UnitLabelSchema,
  evidenceExcerpt: z.string().min(1),
  explanation: z.string().min(1),
});
export type AttemptQuestionRecord = z.infer<typeof AttemptQuestionRecordSchema>;

export const PracticeAttemptSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().optional(),
  mode: PracticeModeSchema,
  difficulty: DifficultySchema,
  totalQuestions: z.number().int().positive(),
  correctCount: z.number().int().nonnegative(),
  incorrectQuestionIds: z.array(z.string()),
  topicBreakdown: z.record(z.string(), TopicBreakdownEntrySchema),
  durationSeconds: z.number().int().nonnegative(),
  completedAt: z.number().int().positive(),
  title: z.string().optional(),
  records: z.array(AttemptQuestionRecordSchema).optional(),
});
export type PracticeAttempt = z.infer<typeof PracticeAttemptSchema>;

export function formatUnitLabel(unit: UnitLabel, count: number): string {
  return count === 1 ? unit : `${unit}s`;
}

export function formatUnitCitation(unit: UnitLabel, page: number): string {
  const cap = unit.charAt(0).toUpperCase() + unit.slice(1);
  return `${cap} ${page}`;
}

export function formatDifficultyLabel(diff: DifficultyLevel): string {
  return diff.charAt(0).toUpperCase() + diff.slice(1);
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatRelativeTime(timestampMs: number): string {
  const diffMs = Date.now() - timestampMs;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(timestampMs));
}
