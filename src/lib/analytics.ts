import type {
  DifficultyLevel,
  McqItem,
  PracticeAttempt,
  StudyDocument,
} from "@/lib/schemas";
import { formatDuration } from "@/lib/schemas";

export type TimeframeKey = "Today" | "This Week" | "All Time";
export type ActivityPeriodKey = "Weekly" | "Monthly" | "Semester";

export interface WeakTopicDiagnostic {
  id: string;
  topic: string;
  documentId?: string;
  documentTitle: string;
  accuracy: number;
  correctCount: number;
  missedCount: number;
  totalTested: number;
  recommendedDifficulty: DifficultyLevel;
}

export interface TopicBenchmark {
  topic: string;
  documentTitle: string;
  accuracy: number;
  totalTested: number;
}

export interface DashboardMetrics {
  questionsPracticed: number;
  questionsDelta: string;
  bubbles: {
    correct: number;
    incorrect: number;
    review: number;
  };
  subjectShares: {
    subject: string;
    share: number;
    tone: "lavender" | "charcoal" | "lime";
  }[];
  overallAccuracy: number;
  averageAccuracy: number;
  studySessions: number;
  activeMinutesLabel: string;
  readinessIndex: number;
  readinessDelta: string;
  dotMatrix: {
    label: string;
    level: number;
    mastery: number;
  }[];
}

export interface ActivitySeries {
  accuracyHeadline: string;
  focusedHeadline: string;
  activeIndex: number;
  bars: {
    label: string;
    accuracyHeight: number;
    focusHeight: number;
    accuracyValue: string;
    focusedValue: string;
  }[];
}

export function filterAttemptsByTimeframe(
  attempts: PracticeAttempt[],
  timeframe: TimeframeKey,
  nowMs = Date.now()
): PracticeAttempt[] {
  if (timeframe === "All Time") return attempts;
  const windowMs =
    timeframe === "Today" ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
  const cutoff = nowMs - windowMs;
  const inWindow = attempts.filter((a) => a.completedAt >= cutoff);
  return inWindow;
}

export function getActiveMissedQuestionIds(attempts: PracticeAttempt[]): string[] {
  // Sort oldest -> newest so newer correct answers clear earlier misses
  const chronological = [...attempts].sort((a, b) => a.completedAt - b.completedAt);
  const missedSet = new Set<string>();

  for (const att of chronological) {
    if (att.records && att.records.length > 0) {
      for (const rec of att.records) {
        if (rec.isCorrect) {
          missedSet.delete(rec.questionId);
        } else {
          missedSet.add(rec.questionId);
        }
      }
    } else {
      for (const qid of att.incorrectQuestionIds) {
        missedSet.add(qid);
      }
    }
  }

  return Array.from(missedSet);
}

export function computeTopicDiagnostics(
  attempts: PracticeAttempt[],
  documents: StudyDocument[],
  mcqs: McqItem[],
  weakThreshold = 75
): {
  weakTopics: WeakTopicDiagnostic[];
  strongTopics: TopicBenchmark[];
  allTopics: TopicBenchmark[];
} {
  const docMap = new Map(documents.map((d) => [d.id, d]));
  const topicDocMap = new Map<string, { documentId?: string; documentTitle: string }>();

  for (const q of mcqs) {
    if (!topicDocMap.has(q.topic)) {
      const doc = docMap.get(q.documentId);
      topicDocMap.set(q.topic, {
        documentId: q.documentId,
        documentTitle: doc?.title ?? "Study Pack",
      });
    }
  }

  const agg = new Map<
    string,
    { correct: number; total: number; documentId?: string; documentTitle: string }
  >();

  for (const att of attempts) {
    const attDoc = att.documentId ? docMap.get(att.documentId) : undefined;
    for (const [topic, stats] of Object.entries(att.topicBreakdown)) {
      const existing = agg.get(topic) ?? {
        correct: 0,
        total: 0,
        documentId: att.documentId ?? topicDocMap.get(topic)?.documentId,
        documentTitle:
          attDoc?.title ?? topicDocMap.get(topic)?.documentTitle ?? "Study Pack",
      };
      existing.correct += stats.correct;
      existing.total += stats.total;
      agg.set(topic, existing);
    }
  }

  const weakTopics: WeakTopicDiagnostic[] = [];
  const strongTopics: TopicBenchmark[] = [];
  const allTopics: TopicBenchmark[] = [];

  for (const [topic, stats] of agg.entries()) {
    const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
    const missedCount = Math.max(0, stats.total - stats.correct);

    allTopics.push({
      topic,
      documentTitle: stats.documentTitle,
      accuracy,
      totalTested: stats.total,
    });

    if (accuracy < weakThreshold) {
      weakTopics.push({
        id: `weak-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        topic,
        documentId: stats.documentId,
        documentTitle: stats.documentTitle,
        accuracy,
        correctCount: stats.correct,
        missedCount,
        totalTested: stats.total,
        recommendedDifficulty: accuracy < 55 ? "medium" : "hard",
      });
    } else {
      strongTopics.push({
        topic,
        documentTitle: stats.documentTitle,
        accuracy,
        totalTested: stats.total,
      });
    }
  }

  weakTopics.sort((a, b) => a.accuracy - b.accuracy || b.missedCount - a.missedCount);
  strongTopics.sort((a, b) => b.accuracy - a.accuracy);
  allTopics.sort((a, b) => b.totalTested - a.totalTested);

  return { weakTopics, strongTopics, allTopics };
}

export function computeDashboardMetrics(
  documents: StudyDocument[],
  mcqs: McqItem[],
  attempts: PracticeAttempt[],
  timeframe: TimeframeKey,
  nowMs = Date.now()
): DashboardMetrics {
  const scoped = filterAttemptsByTimeframe(attempts, timeframe, nowMs);
  const totalPracticed = scoped.reduce((sum, a) => sum + a.totalQuestions, 0);
  const totalCorrect = scoped.reduce((sum, a) => sum + a.correctCount, 0);
  const totalIncorrect = Math.max(0, totalPracticed - totalCorrect);

  // Pending/Review = MCQs in bank not yet answered correctly or currently missed
  const answeredCorrectIds = new Set<string>();
  for (const att of attempts) {
    if (att.records) {
      for (const r of att.records) {
        if (r.isCorrect) answeredCorrectIds.add(r.questionId);
      }
    }
  }
  const pendingReview = Math.max(
    0,
    mcqs.filter((q) => !answeredCorrectIds.has(q.id)).length
  );

  const overallAccuracy =
    totalPracticed > 0 ? Math.round((totalCorrect / totalPracticed) * 100) : 0;

  const allTotalQ = attempts.reduce((sum, a) => sum + a.totalQuestions, 0);
  const allCorrectQ = attempts.reduce((sum, a) => sum + a.correctCount, 0);
  const averageAccuracy =
    allTotalQ > 0 ? Math.round((allCorrectQ / allTotalQ) * 100) : 0;

  const totalDurationSec = scoped.reduce((sum, a) => sum + a.durationSeconds, 0);
  const activeMinutesLabel =
    totalDurationSec > 0 ? formatDuration(totalDurationSec) : "0m";

  // Delta compared to all-time baseline
  const deltaDiff = overallAccuracy - averageAccuracy;
  const questionsDelta =
    totalPracticed === 0
      ? "0%"
      : `${deltaDiff >= 0 ? "+" : ""}${deltaDiff}%`;

  // Subject shares across top 3 documents (by MCQ count or attempt volume)
  const docSharesRaw = documents.map((doc) => {
    const docAttempts = scoped.filter((a) => a.documentId === doc.id);
    const weight =
      docAttempts.reduce((s, a) => s + a.totalQuestions, 0) +
      mcqs.filter((m) => m.documentId === doc.id).length;
    const shortName =
      doc.title.length > 18 ? `${doc.title.slice(0, 16).trim()}…` : doc.title;
    return { subject: shortName, weight: Math.max(1, weight) };
  });
  docSharesRaw.sort((a, b) => b.weight - a.weight);
  const topThree = docSharesRaw.slice(0, 3);
  const topWeightSum = topThree.reduce((s, d) => s + d.weight, 0);
  const tones: ("lavender" | "charcoal" | "lime")[] = [
    "lavender",
    "charcoal",
    "lime",
  ];

  const subjectShares =
    topThree.length > 0 && topWeightSum > 0
      ? topThree.map((item, idx) => ({
          subject: item.subject,
          share: Math.round((item.weight / topWeightSum) * 100),
          tone: tones[idx],
        }))
      : [
          { subject: "Upload PDF", share: 0, tone: "lavender" as const },
          { subject: "Upload PPTX", share: 0, tone: "charcoal" as const },
          { subject: "Upload Notes", share: 0, tone: "lime" as const },
        ];

  // Readiness index combines accuracy (70%) and MCQ bank coverage (30%)
  const coverageRatio =
    mcqs.length > 0 ? Math.min(1, answeredCorrectIds.size / mcqs.length) : 0;
  const readinessIndex =
    totalPracticed > 0
      ? Math.round(overallAccuracy * 0.75 + coverageRatio * 100 * 0.25)
      : 0;
  const readinessDelta =
    readinessIndex > 0 ? `+${Math.max(2, Math.round(coverageRatio * 15))}%` : "0%";

  // Dot-matrix topic mastery (up to 11 syllabus units)
  const { allTopics } = computeTopicDiagnostics(attempts, documents, mcqs);
  const uniqueMcqTopics = Array.from(new Set(mcqs.map((m) => m.topic)));
  const topicLookup = new Map(allTopics.map((t) => [t.topic, t.accuracy]));

  const dotSource =
    uniqueMcqTopics.length > 0
      ? uniqueMcqTopics.slice(0, 11).map((topic) => {
          const mastery = topicLookup.get(topic) ?? 0;
          const level = mastery > 0 ? Math.max(1, Math.min(6, Math.round(mastery / 16.6))) : 1;
          return {
            label: topic.length > 14 ? `${topic.slice(0, 12).trim()}…` : topic,
            level,
            mastery,
          };
        })
      : Array.from({ length: 11 }, (_, i) => ({
          label: `Unit ${i + 1}`,
          level: 1,
          mastery: 0,
        }));

  // Pad to 11 columns cleanly for visual alignment
  while (dotSource.length < 11) {
    dotSource.push({
      label: `Unit ${dotSource.length + 1}`,
      level: 1,
      mastery: 0,
    });
  }

  return {
    questionsPracticed: totalPracticed,
    questionsDelta,
    bubbles: {
      correct: totalCorrect,
      incorrect: totalIncorrect,
      review: pendingReview,
    },
    subjectShares,
    overallAccuracy,
    averageAccuracy,
    studySessions: scoped.length,
    activeMinutesLabel,
    readinessIndex,
    readinessDelta,
    dotMatrix: dotSource,
  };
}

export function computeActivitySeries(
  attempts: PracticeAttempt[],
  period: ActivityPeriodKey,
  nowMs = Date.now()
): ActivitySeries {
  const bucketCount = 7;
  const labels: string[] = [];
  const buckets: { correct: number; total: number; seconds: number }[] = Array.from(
    { length: bucketCount },
    () => ({ correct: 0, total: 0, seconds: 0 })
  );

  const now = new Date(nowMs);

  if (period === "Weekly") {
    const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short" });
    for (let i = bucketCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      labels.push(dayFmt.format(d));
    }

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    for (const att of attempts) {
      const attDate = new Date(att.completedAt);
      attDate.setHours(0, 0, 0, 0);
      const daysAgo = Math.round(
        (startOfToday.getTime() - attDate.getTime()) / (24 * 60 * 60 * 1000)
      );
      if (daysAgo >= 0 && daysAgo < bucketCount) {
        const idx = bucketCount - 1 - daysAgo;
        buckets[idx].correct += att.correctCount;
        buckets[idx].total += att.totalQuestions;
        buckets[idx].seconds += att.durationSeconds;
      }
    }
  } else if (period === "Monthly") {
    const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short" });
    for (let i = bucketCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      labels.push(monthFmt.format(d));
    }

    for (const att of attempts) {
      const d = new Date(att.completedAt);
      const monthsDiff =
        (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
      if (monthsDiff >= 0 && monthsDiff < bucketCount) {
        const idx = bucketCount - 1 - monthsDiff;
        buckets[idx].correct += att.correctCount;
        buckets[idx].total += att.totalQuestions;
        buckets[idx].seconds += att.durationSeconds;
      }
    }
  } else {
    // Semester: 7 recent attempts / weeks
    for (let i = 1; i <= bucketCount; i++) {
      labels.push(`R${i}`);
    }
    const recent = [...attempts]
      .sort((a, b) => a.completedAt - b.completedAt)
      .slice(-bucketCount);
    recent.forEach((att, idx) => {
      const targetIdx = bucketCount - recent.length + idx;
      buckets[targetIdx].correct += att.correctCount;
      buckets[targetIdx].total += att.totalQuestions;
      buckets[targetIdx].seconds += att.durationSeconds;
    });
  }

  const maxSeconds = Math.max(60, ...buckets.map((b) => b.seconds));
  const totalQ = buckets.reduce((s, b) => s + b.total, 0);
  const totalC = buckets.reduce((s, b) => s + b.correct, 0);
  const totalSec = buckets.reduce((s, b) => s + b.seconds, 0);

  let activeIndex = bucketCount - 1;
  for (let i = bucketCount - 1; i >= 0; i--) {
    if (buckets[i].total > 0) {
      activeIndex = i;
      break;
    }
  }

  const bars = buckets.map((b, idx) => {
    const acc = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
    const accuracyHeight = b.total > 0 ? Math.max(24, Math.min(96, acc)) : 18;
    const focusHeight =
      b.seconds > 0
        ? Math.max(22, Math.min(92, Math.round((b.seconds / maxSeconds) * 86)))
        : 14;
    return {
      label: labels[idx],
      accuracyHeight,
      focusHeight,
      accuracyValue: `${acc}%`,
      focusedValue: formatDuration(b.seconds),
    };
  });

  return {
    accuracyHeadline: totalQ > 0 ? `${Math.round((totalC / totalQ) * 100)}%` : "0%",
    focusedHeadline: formatDuration(totalSec),
    activeIndex,
    bars,
  };
}
