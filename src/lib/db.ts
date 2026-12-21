import Dexie, { type EntityTable } from "dexie";
import {
  DocumentChunkSchema,
  McqItemSchema,
  PracticeAttemptSchema,
  StudyDocumentSchema,
  type DocumentChunk,
  type McqItem,
  type PracticeAttempt,
  type StudyDocument,
} from "@/lib/schemas";

class PagewiseDatabase extends Dexie {
  documents!: EntityTable<StudyDocument, "id">;
  chunks!: EntityTable<DocumentChunk, "id">;
  mcqs!: EntityTable<McqItem, "id">;
  attempts!: EntityTable<PracticeAttempt, "id">;

  constructor() {
    super("PagewiseLocalDB");
    this.version(1).stores({
      documents: "id, fileType, status, createdAt, updatedAt",
      chunks: "id, documentId, sourcePage, [documentId+sourcePage]",
      mcqs: "id, documentId, topic, difficulty, sourcePage, createdAt",
      attempts: "id, documentId, mode, difficulty, completedAt",
    });

    this.version(2)
      .stores({
        documents: "id, fileType, status, createdAt, updatedAt",
        chunks: "id, documentId, sourcePage, [documentId+sourcePage]",
        mcqs: "id, documentId, sessionMode, topic, difficulty, sourcePage, createdAt, [documentId+sessionMode]",
        attempts: "id, documentId, mode, difficulty, completedAt",
      })
      .upgrade((tx) =>
        tx
          .table("mcqs")
          .toCollection()
          .modify((item: { sessionMode?: string }) => {
            if (!item.sessionMode) {
              item.sessionMode = "practice";
            }
          })
      );
  }
}

export const db = new PagewiseDatabase();

export async function getAllDocuments(): Promise<StudyDocument[]> {
  return db.documents.orderBy("createdAt").reverse().toArray();
}

export async function getDocumentById(id: string): Promise<StudyDocument | undefined> {
  return db.documents.get(id);
}

export async function saveDocumentWithChunks(
  doc: StudyDocument,
  chunks: DocumentChunk[]
): Promise<void> {
  const validDoc = StudyDocumentSchema.parse(doc);
  const validChunks = chunks.map((c) => DocumentChunkSchema.parse(c));

  await db.transaction("rw", db.documents, db.chunks, async () => {
    await db.documents.put(validDoc);
    if (validChunks.length > 0) {
      await db.chunks.bulkPut(validChunks);
    }
  });
}

export async function renameDocumentInDb(id: string, title: string): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;
  await db.documents.update(id, {
    title: trimmed,
    updatedAt: Date.now(),
  });
}

export async function updateDocumentInDb(
  id: string,
  patch: Partial<StudyDocument>
): Promise<void> {
  await db.documents.update(id, {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteDocumentCascade(documentId: string): Promise<void> {
  await db.transaction(
    "rw",
    db.documents,
    db.chunks,
    db.mcqs,
    db.attempts,
    async () => {
      const docMcqs = await db.mcqs.where("documentId").equals(documentId).toArray();
      const deletedMcqIds = new Set(docMcqs.map((m) => m.id));

      await db.documents.delete(documentId);
      await db.chunks.where("documentId").equals(documentId).delete();
      await db.mcqs.where("documentId").equals(documentId).delete();
      await db.attempts.where("documentId").equals(documentId).delete();

      // Remove orphaned question references from mixed-deck attempts
      if (deletedMcqIds.size > 0) {
        const remainingAttempts = await db.attempts.toArray();
        for (const att of remainingAttempts) {
          const filteredIncorrect = att.incorrectQuestionIds.filter(
            (qid) => !deletedMcqIds.has(qid)
          );
          if (filteredIncorrect.length !== att.incorrectQuestionIds.length) {
            await db.attempts.update(att.id, {
              incorrectQuestionIds: filteredIncorrect,
            });
          }
        }
      }
    }
  );
}

export async function getChunksByDocument(
  documentId: string
): Promise<DocumentChunk[]> {
  return db.chunks
    .where("documentId")
    .equals(documentId)
    .sortBy("sourcePage");
}

export async function getAllChunks(): Promise<DocumentChunk[]> {
  return db.chunks.toArray();
}

export async function getAllMcqs(): Promise<McqItem[]> {
  return db.mcqs.orderBy("createdAt").reverse().toArray();
}

export async function getMcqsByDocument(documentId: string): Promise<McqItem[]> {
  return db.mcqs.where("documentId").equals(documentId).toArray();
}

export async function saveMcqs(items: McqItem[]): Promise<void> {
  if (items.length === 0) return;
  const validated = items.map((item) => McqItemSchema.parse(item));
  await db.mcqs.bulkPut(validated);
}

export async function deleteMcq(id: string): Promise<void> {
  await db.mcqs.delete(id);
}

export async function getAllAttempts(): Promise<PracticeAttempt[]> {
  return db.attempts.orderBy("completedAt").reverse().toArray();
}

export async function saveAttempt(attempt: PracticeAttempt): Promise<void> {
  const valid = PracticeAttemptSchema.parse(attempt);
  await db.attempts.put(valid);
}

export async function deleteAttempt(id: string): Promise<void> {
  await db.attempts.delete(id);
}

export async function clearMcqBank(): Promise<void> {
  await db.mcqs.clear();
}

export async function clearAttemptHistory(): Promise<void> {
  await db.attempts.clear();
}

export async function clearDocumentsAndChunks(): Promise<void> {
  await db.transaction("rw", db.documents, db.chunks, db.mcqs, db.attempts, async () => {
    await db.documents.clear();
    await db.chunks.clear();
    await db.mcqs.clear();
    await db.attempts.clear();
  });
}

export async function clearAllLocalData(): Promise<void> {
  await clearDocumentsAndChunks();
}

export interface StorageFootprintBucket {
  id: "documents" | "mcqs" | "attempts";
  label: string;
  description: string;
  sizeBytes: number;
  itemCount: number;
  itemCountLabel: string;
}

export interface StorageFootprintSummary {
  buckets: StorageFootprintBucket[];
  totalBytes: number;
  quotaBytes: number;
}

function estimateJsonBytes(items: unknown[]): number {
  if (items.length === 0) return 0;
  try {
    return new Blob([JSON.stringify(items)]).size;
  } catch {
    return JSON.stringify(items).length * 2;
  }
}

export async function getStorageFootprint(): Promise<StorageFootprintSummary> {
  const [docs, chunks, mcqs, attempts] = await Promise.all([
    db.documents.toArray(),
    db.chunks.toArray(),
    db.mcqs.toArray(),
    db.attempts.toArray(),
  ]);

  const docsBytes = estimateJsonBytes(docs) + estimateJsonBytes(chunks);
  const mcqsBytes = estimateJsonBytes(mcqs);
  const attemptsBytes = estimateJsonBytes(attempts);

  let quotaBytes = 250 * 1024 * 1024;
  if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (est.quota && est.quota > 0) {
        quotaBytes = est.quota;
      }
    } catch {
      // keep fallback budget
    }
  }

  return {
    buckets: [
      {
        id: "documents",
        label: "Study Documents & Chunks",
        description: `${docs.length} indexed ${docs.length === 1 ? "file" : "files"} and ${chunks.length} extracted text chunks in IndexedDB`,
        sizeBytes: docsBytes,
        itemCount: docs.length,
        itemCountLabel: `${docs.length} ${docs.length === 1 ? "file" : "files"}`,
      },
      {
        id: "mcqs",
        label: "Grounded MCQ Bank",
        description: "Validated MCQs with citations, excerpts, and explanations",
        sizeBytes: mcqsBytes,
        itemCount: mcqs.length,
        itemCountLabel: `${mcqs.length} MCQs`,
      },
      {
        id: "attempts",
        label: "Practice & Exam Attempts",
        description: "Completed session scores, timing, and weak-topic diagnostics",
        sizeBytes: attemptsBytes,
        itemCount: attempts.length,
        itemCountLabel: `${attempts.length} ${attempts.length === 1 ? "round" : "rounds"}`,
      },
    ],
    totalBytes: docsBytes + mcqsBytes + attemptsBytes,
    quotaBytes,
  };
}
