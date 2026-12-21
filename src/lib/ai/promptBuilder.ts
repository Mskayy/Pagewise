import type { DocumentChunk } from "@/lib/schemas";
import type { GenerateMcqInput } from "@/lib/ai/types";
import type { StudentProfile } from "@/lib/profile";

const MAX_PROMPT_SOURCE_CHARS = 24_000;

export function selectSourceChunks(
  chunks: DocumentChunk[],
  topicFocus?: string
): DocumentChunk[] {
  const focus = topicFocus?.trim().toLowerCase();
  const prioritized = focus
    ? [
        ...chunks.filter(
          (c) =>
            c.text.toLowerCase().includes(focus) ||
            (c.heading?.toLowerCase().includes(focus) ?? false)
        ),
        ...chunks.filter(
          (c) =>
            !c.text.toLowerCase().includes(focus) &&
            !(c.heading?.toLowerCase().includes(focus) ?? false)
        ),
      ]
    : chunks;

  const selected: DocumentChunk[] = [];
  let charBudget = 0;

  for (const ch of prioritized) {
    if (charBudget + ch.text.length > MAX_PROMPT_SOURCE_CHARS && selected.length > 0) {
      break;
    }
    selected.push(ch);
    charBudget += ch.text.length;
  }
  return selected;
}

export function buildLearnerCalibrationInstruction(
  profile?: StudentProfile | null
): string {
  if (!profile) {
    return "LEARNER CALIBRATION: Write clear, rigorous study questions tailored for self-directed learners.";
  }

  if (profile.inUniversity) {
    const details = [
      profile.semester?.trim() ? `in ${profile.semester.trim()}` : "",
      profile.major?.trim() ? `studying ${profile.major.trim()}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    return `LEARNER CALIBRATION: Calibrate conceptual depth, technical phrasing, and applied examples for a university student (${profile.name}${details ? `, ${details}` : ""}). Match authentic undergraduate exam expectations for their level and discipline without inventing facts outside the source.`;
  }

  return `LEARNER CALIBRATION: Calibrate phrasing and explanations for an independent self-study learner (${profile.name}, not currently in university). Keep wording crisp, practical, and accessible without unnecessary institutional jargon, while staying 100% faithful to the source.`;
}

export function buildModeStyleInstruction(mode: "practice" | "exam"): string {
  if (mode === "exam") {
    return [
      "SESSION MODE: EXAM (High-Rigor Assessment)",
      "- Design strict, assessment-grade, scenario/application-based questions that test transfer, edge cases, and subtle distinctions from the source.",
      "- Craft close, highly plausible distractors reflecting realistic student misconceptions.",
      "- Keep explanations concise, precise, and grading-rubric focused.",
    ].join("\n");
  }

  return [
    "SESSION MODE: PRACTICE (Concept-Building & Guided Learning)",
    "- Design understanding-focused questions that reinforce core principles, cause-and-effect relationships, and foundational mental models.",
    "- Write clear, student-friendly explanations that actively teach why the verified answer holds and why distractors fail.",
    "- Pick crisp, directly instructive evidenceExcerpt cues that help the learner connect the concept back to the notes.",
  ].join("\n");
}

export function buildGroundedMcqPrompt(
  input: GenerateMcqInput,
  selectedChunks: DocumentChunk[]
): string {
  const unitCap =
    input.unitLabel.charAt(0).toUpperCase() + input.unitLabel.slice(1);
  const difficultyGuide =
    input.difficulty === "easy"
      ? "Direct recall, definitions, or explicitly stated facts."
      : input.difficulty === "medium"
        ? "Comprehension, relationships, or applying a concept from a single section."
        : "Analysis, comparison, edge cases, or scenario-based reasoning grounded strictly in the text.";

  const existingStems = input.existingMcqs
    .slice(0, 30)
    .map((q) => `- [${q.sessionMode}] ${q.question}`)
    .join("\n");

  const sourcePayload = selectedChunks
    .map(
      (c) =>
        `[${unitCap} ${c.sourcePage}${c.heading ? ` — ${c.heading}` : ""}]\n${c.text}`
    )
    .join("\n\n---\n\n");

  return [
    `You are a strict exam and study question author for "${input.documentTitle}".`,
    `Generate exactly ${input.count} brand-new, source-grounded multiple-choice questions for "${input.sessionMode.toUpperCase()}" mode at "${input.difficulty}" difficulty.`,
    `Difficulty criteria (${input.difficulty}): ${difficultyGuide}`,
    buildLearnerCalibrationInstruction(input.learnerProfile),
    buildModeStyleInstruction(input.sessionMode),
    input.topicFocus?.trim()
      ? `Prioritize this learner topic focus where supported by the source: "${input.topicFocus.trim()}".`
      : "",
    "",
    "NON-NEGOTIABLE QUALITY RULES:",
    "1. Ground EVERY question strictly in the provided source chunks below. Never invent facts or inject outside knowledge.",
    "2. Each item must have exactly 4 plausible, distinct, domain-relevant options and exactly 1 unambiguously correct answer (correctIndex: 0, 1, 2, or 3).",
    '3. NEVER use "All of the above", "None of the above", or "Both A and B".',
    `4. sourcePage MUST be an exact integer ${input.unitLabel} number from the bracketed source chunks below.`,
    "5. evidenceExcerpt MUST be a short VERBATIM quote copied directly from that exact sourcePage chunk supporting the correct answer.",
    "6. explanation must tie the correct option directly to the evidenceExcerpt.",
    existingStems
      ? `7. Do NOT repeat, recycle, or paraphrase ANY of these existing questions (from either Practice or Exam banks):\n${existingStems}`
      : "",
    "",
    "Return ONLY a raw JSON array matching this exact schema:",
    `[
  {
    "topic": "Short topic name",
    "difficulty": "${input.difficulty}",
    "question": "Clear question stem?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "sourcePage": 1,
    "evidenceExcerpt": "Verbatim quote from that exact chunk",
    "explanation": "Concise reasoning tying the correct option to the excerpt."
  }
]`,
    "",
    "SOURCE CHUNKS:",
    sourcePayload,
  ]
    .filter(Boolean)
    .join("\n");
}
