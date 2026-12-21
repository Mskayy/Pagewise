import { describe, expect, it } from "vitest";
import {
  isDuplicateQuestion,
  parseJsonArrayFromModelText,
  validateAndFilterMcqs,
} from "@/lib/ai/qualityControl";
import {
  isTransientGeminiError,
  rankFallbackGeminiModels,
} from "@/lib/ai/geminiProvider";
import { buildGroundedMcqPrompt } from "@/lib/ai/promptBuilder";
import type { DocumentChunk, McqItem } from "@/lib/schemas";

const SAMPLE_CHUNKS: DocumentChunk[] = [
  {
    id: "doc-1-slide-6",
    documentId: "doc-1",
    sourcePage: 6,
    heading: "UDP Header",
    text: "The UDP header adds exactly 8 bytes of overhead, consisting of four 16-bit fields: source port, destination port, length, and checksum.",
  },
  {
    id: "doc-1-slide-19",
    documentId: "doc-1",
    sourcePage: 19,
    heading: "TCP Reno Fast Recovery",
    text: "On triple duplicate ACK, TCP Reno avoids Slow Start: it sets ssthresh = cwnd / 2, sets cwnd = ssthresh + 3 MSS, and enters Fast Recovery.",
  },
];

describe("MCQ Quality Control & Zod Validation", () => {
  it("accepts a valid source-grounded MCQ and locks requested difficulty", () => {
    const raw = [
      {
        topic: "UDP Header",
        difficulty: "easy",
        question: "How many bytes make up the fixed UDP segment header?",
        options: ["8 bytes", "16 bytes", "20 bytes", "32 bytes"],
        correctIndex: 0,
        sourcePage: 6,
        evidenceExcerpt:
          "The UDP header adds exactly 8 bytes of overhead, consisting of four 16-bit fields.",
        explanation:
          "Four 16-bit header fields total 8 bytes of fixed UDP overhead.",
      },
    ];

    const report = validateAndFilterMcqs(raw, {
      documentId: "doc-1",
      chunks: SAMPLE_CHUNKS,
      existingQuestions: [],
      requestedDifficulty: "medium",
      requestedSessionMode: "exam",
      nowMs: 1_700_000_000_000,
    });

    expect(report.accepted).toHaveLength(1);
    expect(report.rejectedCount).toBe(0);
    expect(report.accepted[0].difficulty).toBe("medium");
    expect(report.accepted[0].sessionMode).toBe("exam");
    expect(report.accepted[0].sourcePage).toBe(6);
  });

  it("rejects banned options, duplicate options, invalid correctIndex, and bad sourcePage", () => {
    const raw = [
      {
        topic: "UDP Header",
        difficulty: "easy",
        question: "Which statement describes the UDP header fields accurately?",
        options: ["Source port", "Destination port", "Checksum", "All of the above"],
        correctIndex: 3,
        sourcePage: 6,
        evidenceExcerpt: "four 16-bit fields: source port, destination port, length, and checksum.",
        explanation: "Should be rejected due to All of the above.",
      },
      {
        topic: "UDP Header",
        difficulty: "easy",
        question: "What is the exact byte length of a standard UDP header?",
        options: ["8 bytes", "8 Bytes", "20 bytes", "32 bytes"],
        correctIndex: 0,
        sourcePage: 6,
        evidenceExcerpt: "The UDP header adds exactly 8 bytes of overhead.",
        explanation: "Should be rejected because option 1 and 2 are duplicates.",
      },
      {
        topic: "UDP Header",
        difficulty: "easy",
        question: "Which page describes the non-existent TCP Tahoe slide?",
        options: ["A", "B", "C", "D"],
        correctIndex: 1,
        sourcePage: 99,
        evidenceExcerpt: "The UDP header adds exactly 8 bytes of overhead.",
        explanation: "Should be rejected because sourcePage 99 does not exist.",
      },
      {
        topic: "TCP Reno",
        difficulty: "hard",
        question: "What does TCP Reno do upon receiving three duplicate ACKs?",
        options: [
          "Enters Fast Recovery with ssthresh = cwnd / 2",
          "Resets connection immediately",
          "Switches to UDP datagrams",
          "Doubles cwnd every millisecond",
        ],
        correctIndex: 0,
        sourcePage: 19,
        evidenceExcerpt:
          "Quantum neural transformers optimize optical routers in zero gravity.",
        explanation: "Should be rejected because evidenceExcerpt is completely ungrounded.",
      },
    ];

    const report = validateAndFilterMcqs(raw, {
      documentId: "doc-1",
      chunks: SAMPLE_CHUNKS,
      existingQuestions: [],
    });

    expect(report.accepted).toHaveLength(0);
    expect(report.rejectedCount).toBe(4);
  });

  it("deduplicates exact and near-duplicate stems across existing bank and batch", () => {
    const existing: McqItem[] = [
      {
        id: "mcq-existing-1",
        documentId: "doc-1",
        sessionMode: "practice",
        topic: "UDP Header",
        difficulty: "easy",
        question: "How many bytes make up the fixed UDP segment header?",
        options: ["8 bytes", "16 bytes", "20 bytes", "32 bytes"],
        correctIndex: 0,
        sourcePage: 6,
        evidenceExcerpt: "The UDP header adds exactly 8 bytes of overhead.",
        explanation: "Four 16-bit fields equal 8 bytes.",
        createdAt: 1_700_000_000_000,
      },
    ];

    expect(
      isDuplicateQuestion(
        "How many bytes make up the fixed UDP segment header",
        ["how many bytes make up the fixed udp segment header"]
      )
    ).toBe(true);

    const raw = [
      {
        topic: "UDP Header",
        difficulty: "easy",
        question: "How many bytes make up a fixed UDP segment header?",
        options: ["8 bytes", "12 bytes", "20 bytes", "40 bytes"],
        correctIndex: 0,
        sourcePage: 6,
        evidenceExcerpt: "The UDP header adds exactly 8 bytes of overhead.",
        explanation: "Near duplicate of existing question.",
      },
      {
        topic: "TCP Reno",
        difficulty: "hard",
        question: "In TCP Reno, what state follows triple duplicate ACKs?",
        options: [
          "Fast Recovery after halving ssthresh",
          "Slow Start from 1 MSS",
          "FIN_WAIT_2 shutdown",
          "Zero-window probe lock",
        ],
        correctIndex: 0,
        sourcePage: 19,
        evidenceExcerpt:
          "On triple duplicate ACK, TCP Reno avoids Slow Start: it sets ssthresh = cwnd / 2, sets cwnd = ssthresh + 3 MSS, and enters Fast Recovery.",
        explanation: "Triple duplicate ACKs trigger Fast Recovery in TCP Reno.",
      },
      {
        topic: "TCP Reno",
        difficulty: "hard",
        question: "In TCP Reno what state follows triple duplicate ACKs?",
        options: [
          "Fast Recovery after halving ssthresh",
          "Slow Start from 1 MSS",
          "FIN_WAIT_2 shutdown",
          "Zero-window probe lock",
        ],
        correctIndex: 0,
        sourcePage: 19,
        evidenceExcerpt:
          "On triple duplicate ACK, TCP Reno avoids Slow Start: it sets ssthresh = cwnd / 2, sets cwnd = ssthresh + 3 MSS, and enters Fast Recovery.",
        explanation: "Duplicate inside the same generation batch.",
      },
    ];

    const report = validateAndFilterMcqs(raw, {
      documentId: "doc-1",
      chunks: SAMPLE_CHUNKS,
      existingQuestions: existing,
    });

    expect(report.accepted).toHaveLength(1);
    expect(report.rejectedCount).toBe(2);
    expect(report.accepted[0].topic).toBe("TCP Reno");
  });

  it("extracts JSON arrays from fenced markdown or object wrappers", () => {
    const fenced = "```json\n[{\"topic\":\"AVL\"}]\n```";
    expect(parseJsonArrayFromModelText(fenced)).toEqual([{ topic: "AVL" }]);

    const wrapped = JSON.stringify({ mcqs: [{ topic: "TLB" }] });
    expect(parseJsonArrayFromModelText(wrapped)).toEqual([{ topic: "TLB" }]);
  });

  it("detects transient 503/429/high-demand Gemini errors and ranks Flash-Lite fallbacks first", () => {
    expect(isTransientGeminiError(503, "High demand")).toBe(true);
    expect(isTransientGeminiError(429, "Rate limit")).toBe(true);
    expect(
      isTransientGeminiError(
        400,
        "This model is currently experiencing high demand. Please try again later."
      )
    ).toBe(true);
    expect(isTransientGeminiError(401, "API key not valid")).toBe(false);

    const ranked = rankFallbackGeminiModels(
      [
        { name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.0-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
      ],
      ["gemini-3.8-flash"]
    );

    expect(ranked[0]).toBe("gemini-2.5-flash-lite");
    expect(ranked).toContain("gemini-2.5-flash");
    expect(ranked).not.toContain("gemini-2.0-flash");
    expect(ranked).not.toContain("gemini-3.8-flash");
  });

  it("calibrates prompts distinctly for university vs independent learners and practice vs exam modes", () => {
    const uniExamPrompt = buildGroundedMcqPrompt(
      {
        documentId: "doc-1",
        documentTitle: "Computer Networks",
        unitLabel: "slide",
        chunks: SAMPLE_CHUNKS,
        existingMcqs: [],
        sessionMode: "exam",
        difficulty: "hard",
        count: 3,
        learnerProfile: {
          name: "Mustufa",
          inUniversity: true,
          semester: "3rd Semester",
          major: "Software Engineering",
        },
      },
      SAMPLE_CHUNKS
    );
    expect(uniExamPrompt).toContain("3rd Semester");
    expect(uniExamPrompt).toContain("Software Engineering");
    expect(uniExamPrompt).toContain("SESSION MODE: EXAM");

    const selfPracticePrompt = buildGroundedMcqPrompt(
      {
        documentId: "doc-1",
        documentTitle: "Computer Networks",
        unitLabel: "slide",
        chunks: SAMPLE_CHUNKS,
        existingMcqs: [],
        sessionMode: "practice",
        difficulty: "easy",
        count: 3,
        learnerProfile: {
          name: "Sara",
          inUniversity: false,
        },
      },
      SAMPLE_CHUNKS
    );
    expect(selfPracticePrompt).toContain("independent self-study learner");
    expect(selfPracticePrompt).toContain("SESSION MODE: PRACTICE");
  });
});
