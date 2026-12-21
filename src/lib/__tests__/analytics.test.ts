import { describe, expect, it } from "vitest";
import {
  computeActivitySeries,
  computeDashboardMetrics,
  computeTopicDiagnostics,
  getActiveMissedQuestionIds,
} from "@/lib/analytics";
import type { McqItem, PracticeAttempt, StudyDocument } from "@/lib/schemas";

const NOW = 1_760_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

const DOCS: StudyDocument[] = [
  {
    id: "doc-net",
    title: "Computer Networks",
    fileName: "networks.pptx",
    fileType: "pptx",
    unitLabel: "slide",
    unitCount: 20,
    fileSize: 2048,
    createdAt: NOW - 2 * DAY,
    updatedAt: NOW - 2 * DAY,
    status: "ready",
  },
];

const MCQS: McqItem[] = [
  {
    id: "q1",
    documentId: "doc-net",
    sessionMode: "practice",
    topic: "Congestion Control",
    difficulty: "hard",
    question: "How does TCP Reno react to triple duplicate ACKs?",
    options: ["Fast Recovery", "Slow Start", "Reset", "Drop"],
    correctIndex: 0,
    sourcePage: 10,
    evidenceExcerpt: "TCP Reno enters Fast Recovery on triple duplicate ACKs.",
    explanation: "Reno halves ssthresh and enters Fast Recovery.",
    createdAt: NOW - 2 * DAY,
  },
  {
    id: "q2",
    documentId: "doc-net",
    sessionMode: "exam",
    topic: "UDP Header",
    difficulty: "easy",
    question: "How large is the fixed UDP header?",
    options: ["8 bytes", "16 bytes", "20 bytes", "32 bytes"],
    correctIndex: 0,
    sourcePage: 3,
    evidenceExcerpt: "The UDP header is fixed at 8 bytes.",
    explanation: "Four 16-bit fields equal 8 bytes.",
    createdAt: NOW - 2 * DAY,
  },
];

describe("Analytics: Scores, Weak Topics, and Missed Queue", () => {
  it("isolates weak topics below 75% and strong benchmarks >= 75%", () => {
    const attempts: PracticeAttempt[] = [
      {
        id: "a1",
        documentId: "doc-net",
        mode: "practice",
        difficulty: "hard",
        totalQuestions: 4,
        correctCount: 2,
        incorrectQuestionIds: ["q1"],
        topicBreakdown: {
          "Congestion Control": { correct: 1, total: 3 },
          "UDP Header": { correct: 1, total: 1 },
        },
        durationSeconds: 180,
        completedAt: NOW - 3600_000,
      },
    ];

    const { weakTopics, strongTopics } = computeTopicDiagnostics(
      attempts,
      DOCS,
      MCQS,
      75
    );

    expect(weakTopics).toHaveLength(1);
    expect(weakTopics[0].topic).toBe("Congestion Control");
    expect(weakTopics[0].accuracy).toBe(33);
    expect(weakTopics[0].missedCount).toBe(2);

    expect(strongTopics).toHaveLength(1);
    expect(strongTopics[0].topic).toBe("UDP Header");
    expect(strongTopics[0].accuracy).toBe(100);
  });

  it("clears previously missed questions once answered correctly in a newer attempt", () => {
    const attempts: PracticeAttempt[] = [
      {
        id: "a-old",
        documentId: "doc-net",
        mode: "exam",
        difficulty: "hard",
        totalQuestions: 2,
        correctCount: 1,
        incorrectQuestionIds: ["q1"],
        topicBreakdown: { "Congestion Control": { correct: 0, total: 1 } },
        durationSeconds: 120,
        completedAt: NOW - DAY,
        records: [
          {
            questionId: "q1",
            topic: "Congestion Control",
            difficulty: "hard",
            question: MCQS[0].question,
            selectedIndex: 1,
            selectedOption: "Slow Start",
            correctIndex: 0,
            correctOption: "Fast Recovery",
            isCorrect: false,
            sourcePage: 10,
            unitLabel: "slide",
            evidenceExcerpt: MCQS[0].evidenceExcerpt,
            explanation: MCQS[0].explanation,
          },
        ],
      },
      {
        id: "a-new",
        documentId: "doc-net",
        mode: "practice",
        difficulty: "hard",
        totalQuestions: 1,
        correctCount: 1,
        incorrectQuestionIds: [],
        topicBreakdown: { "Congestion Control": { correct: 1, total: 1 } },
        durationSeconds: 45,
        completedAt: NOW - 10_000,
        records: [
          {
            questionId: "q1",
            topic: "Congestion Control",
            difficulty: "hard",
            question: MCQS[0].question,
            selectedIndex: 0,
            selectedOption: "Fast Recovery",
            correctIndex: 0,
            correctOption: "Fast Recovery",
            isCorrect: true,
            sourcePage: 10,
            unitLabel: "slide",
            evidenceExcerpt: MCQS[0].evidenceExcerpt,
            explanation: MCQS[0].explanation,
          },
        ],
      },
    ];

    expect(getActiveMissedQuestionIds(attempts)).toEqual([]);
  });

  it("computes dashboard metrics and activity series accurately", () => {
    const attempts: PracticeAttempt[] = [
      {
        id: "a1",
        documentId: "doc-net",
        mode: "practice",
        difficulty: "medium",
        totalQuestions: 5,
        correctCount: 4,
        incorrectQuestionIds: ["q1"],
        topicBreakdown: { "UDP Header": { correct: 4, total: 5 } },
        durationSeconds: 300,
        completedAt: NOW - 60_000,
      },
    ];

    const metrics = computeDashboardMetrics(DOCS, MCQS, attempts, "Today", NOW);
    expect(metrics.questionsPracticed).toBe(5);
    expect(metrics.bubbles.correct).toBe(4);
    expect(metrics.bubbles.incorrect).toBe(1);
    expect(metrics.overallAccuracy).toBe(80);
    expect(metrics.studySessions).toBe(1);
    expect(metrics.dotMatrix).toHaveLength(11);

    const weekly = computeActivitySeries(attempts, "Weekly", NOW);
    expect(weekly.bars).toHaveLength(7);
    expect(weekly.accuracyHeadline).toBe("80%");
  });
});
