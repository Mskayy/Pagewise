import type {
  DocumentChunk,
  FileType,
  StudyDocument,
  UnitLabel,
} from "@/lib/schemas";
import {
  chunkMarkdownOrText,
  deriveDocumentSummary,
  deriveDocumentTopics,
} from "@/lib/extractors/textChunker";
import { extractPdfFile } from "@/lib/extractors/pdfExtractor";
import { extractPptxFile } from "@/lib/extractors/pptxExtractor";
import { extractDocxFile } from "@/lib/extractors/docxExtractor";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB local browser limit

export interface ExtractionResult {
  document: StudyDocument;
  chunks: DocumentChunk[];
}

export function detectSupportedFileType(fileName: string): FileType | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf" || ext === "pptx" || ext === "docx" || ext === "txt" || ext === "md") {
    return ext;
  }
  return null;
}

function cleanDocumentTitle(fileName: string): string {
  const base = fileName.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base || "Untitled Study Material";
}

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export type ExtractionProgressCallback = (percent: number, stage?: string) => void;

export async function extractStudyFile(
  file: File,
  onProgress?: ExtractionProgressCallback
): Promise<ExtractionResult> {
  onProgress?.(15, "Validating file");
  const fileType = detectSupportedFileType(file.name);
  if (!fileType) {
    throw new Error(
      `Unsupported file format "${file.name}". Upload a PDF, PPTX, DOCX, TXT, or MD file.`
    );
  }

  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `"${file.name}" exceeds the 25 MB browser extraction limit. Split or compress the file first.`
    );
  }

  const documentId = generateId("doc");
  const now = Date.now();

  let chunks: DocumentChunk[] = [];
  let unitLabel: UnitLabel = "section";
  let unitCount = 0;
  let thumbnailDataUrl: string | undefined;

  onProgress?.(45, "Extracting pages and slides");

  if (fileType === "pdf") {
    const out = await extractPdfFile(file, documentId);
    chunks = out.chunks;
    unitLabel = "page";
    unitCount = out.pageCount;
    thumbnailDataUrl = out.thumbnailDataUrl;
  } else if (fileType === "pptx") {
    const out = await extractPptxFile(file, documentId);
    chunks = out.chunks;
    unitLabel = "slide";
    unitCount = out.slideCount;
  } else if (fileType === "docx") {
    const out = await extractDocxFile(file, documentId);
    chunks = out.chunks;
    unitLabel = "section";
    unitCount = out.sectionCount;
  } else {
    const rawText = await file.text();
    chunks = chunkMarkdownOrText(rawText, fileType, documentId);
    unitLabel = "section";
    unitCount = chunks.length;
  }

  onProgress?.(72, "Indexing study chunks");

  const document: StudyDocument = {
    id: documentId,
    title: cleanDocumentTitle(file.name),
    fileName: file.name,
    fileType,
    unitLabel,
    unitCount,
    fileSize: file.size,
    createdAt: now,
    updatedAt: now,
    thumbnailDataUrl,
    status: "ready",
    summary: deriveDocumentSummary(chunks),
    topics: deriveDocumentTopics(chunks),
  };

  return { document, chunks };
}
