import type { DocumentChunk } from "@/lib/schemas";
import { normalizeWhitespace } from "@/lib/extractors/textChunker";

export interface PdfExtractionOutput {
  chunks: DocumentChunk[];
  pageCount: number;
  thumbnailDataUrl?: string;
}

async function renderFirstPageThumbnail(
  page: {
    getViewport: (opts: { scale: number }) => { width: number; height: number };
    render: (opts: {
      canvasContext: CanvasRenderingContext2D;
      viewport: { width: number; height: number };
      canvas: HTMLCanvasElement;
    }) => { promise: Promise<void> };
  }
): Promise<string | undefined> {
  if (typeof document === "undefined") return undefined;
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 360;
    const scale = Math.min(1.2, targetWidth / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return undefined;
  }
}

export async function extractPdfFile(
  file: File,
  documentId: string
): Promise<PdfExtractionOutput> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  if (pageCount === 0) {
    throw new Error("This PDF contains 0 pages.");
  }

  const chunks: DocumentChunk[] = [];
  let totalNonSpaceChars = 0;
  let thumbnailDataUrl: string | undefined;

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdf.getPage(pageNum);

    if (pageNum === 1) {
      thumbnailDataUrl = await renderFirstPageThumbnail(
        page as unknown as Parameters<typeof renderFirstPageThumbnail>[0]
      );
    }

    const textContent = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = "";

    for (const rawItem of textContent.items) {
      if (!("str" in rawItem)) continue;
      const str = rawItem.str;
      if (str) {
        currentLine = currentLine ? `${currentLine} ${str}` : str;
      }
      if ("hasEOL" in rawItem && rawItem.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = "";
      }
    }
    if (currentLine.trim()) {
      lines.push(currentLine.trim());
    }

    const cleaned = normalizeWhitespace(lines.join("\n"));
    const nonSpaceLen = cleaned.replace(/\s+/g, "").length;
    totalNonSpaceChars += nonSpaceLen;

    if (nonSpaceLen >= 10) {
      const firstLine = cleaned.split("\n")[0]?.trim() ?? "";
      const heading =
        firstLine.length >= 4 && firstLine.length <= 76 && !firstLine.endsWith(".")
          ? firstLine
          : `Page ${pageNum}`;
      chunks.push({
        id: `${documentId}-page-${pageNum}`,
        documentId,
        sourcePage: pageNum,
        heading,
        text: cleaned,
      });
    }
  }

  // Scanned / image-only PDF detection
  const avgCharsPerPage = totalNonSpaceChars / pageCount;
  if (totalNonSpaceChars < 40 || (pageCount >= 2 && avgCharsPerPage < 15) || chunks.length === 0) {
    throw new Error(
      "This PDF appears to be scanned or image-only (near-zero selectable text). Pagewise runs 100% locally without cloud OCR—please upload a text-selectable PDF, PPTX, DOCX, or Markdown file."
    );
  }

  return { chunks, pageCount, thumbnailDataUrl };
}
