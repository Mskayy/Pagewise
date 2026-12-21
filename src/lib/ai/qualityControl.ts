import {
  McqItemSchema,
  RawAiMcqSchema,
  type DifficultyLevel,
  type DocumentChunk,
  type McqItem,
  type PracticeMode,
} from "@/lib/schemas";

const NEAR_DUPLICATE_JACCARD_THRESHOLD = 0.72;
const MIN_EXCERPT_OVERLAP_RATIO = 0.45;

export function normalizeTextForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeQuestionStem(question: string): string {
  return normalizeTextForMatch(question);
}

function tokenize(normalized: string): Set<string> {
  return new Set(normalized.split(" ").filter((tok) => tok.length >= 2));
}

export function jaccardSimilarity(a: string, b: string): number {
  const tokensA = tokenize(normalizeTextForMatch(a));
  const tokensB = tokenize(normalizeTextForMatch(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function isDuplicateQuestion(
  candidateQuestion: string,
  existingStems: string[]
): boolean {
  const normCandidate = normalizeQuestionStem(candidateQuestion);
  if (!normCandidate) return true;

  for (const stem of existingStems) {
    if (stem === normCandidate) return true;
    if (jaccardSimilarity(normCandidate, stem) >= NEAR_DUPLICATE_JACCARD_THRESHOLD) {
      return true;
    }
  }
  return false;
}

export function isExcerptGroundedInChunk(
  excerpt: string,
  chunkText: string
): boolean {
  const normExcerpt = normalizeTextForMatch(excerpt);
  const normChunk = normalizeTextForMatch(chunkText);
  if (!normExcerpt || !normChunk) return false;
  if (normChunk.includes(normExcerpt)) return true;

  const excerptTokens = Array.from(tokenize(normExcerpt));
  if (excerptTokens.length === 0) return false;

  const chunkTokenSet = tokenize(normChunk);
  let matched = 0;
  for (const tok of excerptTokens) {
    if (chunkTokenSet.has(tok)) matched += 1;
  }
  return matched / excerptTokens.length >= MIN_EXCERPT_OVERLAP_RATIO;
}

export function parseJsonArrayFromModelText(rawText: string): unknown[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Model returned an empty response.");
  }

  // Strip optional markdown code fences
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(unfenced);
  } catch {
    // Attempt extracting the outermost JSON array
    const startIdx = unfenced.indexOf("[");
    const endIdx = unfenced.lastIndexOf("]");
    if (startIdx === -1 || endIdx <= startIdx) {
      throw new Error("Model response did not contain a valid JSON array.");
    }
    parsed = JSON.parse(unfenced.slice(startIdx, endIdx + 1));
  }

  if (Array.isArray(parsed)) return parsed;
  if (
    parsed &&
    typeof parsed === "object" &&
    "mcqs" in parsed &&
    Array.isArray((parsed as { mcqs: unknown }).mcqs)
  ) {
    return (parsed as { mcqs: unknown[] }).mcqs;
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    "questions" in parsed &&
    Array.isArray((parsed as { questions: unknown }).questions)
  ) {
    return (parsed as { questions: unknown[] }).questions;
  }

  throw new Error("Parsed JSON payload did not contain an array of MCQs.");
}

export interface ValidationContext {
  documentId: string;
  chunks: DocumentChunk[];
  existingQuestions: McqItem[];
  requestedDifficulty?: DifficultyLevel;
  requestedSessionMode?: PracticeMode;
  nowMs?: number;
}

export interface ValidationReport {
  accepted: McqItem[];
  rejectedCount: number;
  rejectionReasons: string[];
}

export function validateAndFilterMcqs(
  rawItems: unknown[],
  context: ValidationContext
): ValidationReport {
  const {
    documentId,
    chunks,
    existingQuestions,
    requestedDifficulty,
    requestedSessionMode = "practice",
  } = context;
  const now = context.nowMs ?? Date.now();

  const chunkByPage = new Map<number, string>();
  for (const ch of chunks) {
    const prev = chunkByPage.get(ch.sourcePage);
    chunkByPage.set(ch.sourcePage, prev ? `${prev}\n${ch.text}` : ch.text);
  }

  const seenStems: string[] = existingQuestions
    .filter((q) => q.documentId === documentId)
    .map((q) => normalizeQuestionStem(q.question));

  const accepted: McqItem[] = [];
  const rejectionReasons: string[] = [];

  rawItems.forEach((candidate, idx) => {
    const parsed = RawAiMcqSchema.safeParse(candidate);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Failed schema validation";
      rejectionReasons.push(`Item #${idx + 1}: ${firstIssue}`);
      return;
    }

    const data = parsed.data;
    const chunkText = chunkByPage.get(data.sourcePage);
    if (!chunkText) {
      rejectionReasons.push(
        `Item #${idx + 1}: sourcePage ${data.sourcePage} does not exist in document`
      );
      return;
    }

    if (!isExcerptGroundedInChunk(data.evidenceExcerpt, chunkText)) {
      rejectionReasons.push(
        `Item #${idx + 1}: evidenceExcerpt is not grounded in sourcePage ${data.sourcePage}`
      );
      return;
    }

    if (isDuplicateQuestion(data.question, seenStems)) {
      rejectionReasons.push(`Item #${idx + 1}: duplicate or near-duplicate question stem`);
      return;
    }

    // Student-controlled difficulty lock: preserve requested difficulty if set
    const finalDifficulty = requestedDifficulty ?? data.difficulty;

    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `mcq-${crypto.randomUUID()}`
        : `mcq-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`;

    const complete = McqItemSchema.safeParse({
      ...data,
      difficulty: finalDifficulty,
      sessionMode: requestedSessionMode,
      id,
      documentId,
      createdAt: now + idx,
    });

    if (!complete.success) {
      rejectionReasons.push(`Item #${idx + 1}: final MCQ validation failed`);
      return;
    }

    seenStems.push(normalizeQuestionStem(complete.data.question));
    accepted.push(complete.data);
  });

  return {
    accepted,
    rejectedCount: rejectionReasons.length,
    rejectionReasons,
  };
}
