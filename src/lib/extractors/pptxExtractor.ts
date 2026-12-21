import JSZip from "jszip";
import type { DocumentChunk } from "@/lib/schemas";
import { normalizeWhitespace } from "@/lib/extractors/textChunker";

export interface PptxExtractionOutput {
  chunks: DocumentChunk[];
  slideCount: number;
}

export async function extractPptxFile(
  file: File,
  documentId: string
): Promise<PptxExtractionOutput> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideEntries: { slideNum: number; path: string }[] = [];

  zip.forEach((relativePath) => {
    const match = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (match) {
      slideEntries.push({
        slideNum: Number(match[1]),
        path: relativePath,
      });
    }
  });

  if (slideEntries.length === 0) {
    throw new Error("No slides found inside this PPTX deck (missing ppt/slides/slide*.xml).");
  }

  // Sort strictly numerically (slide2 before slide10)
  slideEntries.sort((a, b) => a.slideNum - b.slideNum);

  const parser = new DOMParser();
  const chunks: DocumentChunk[] = [];

  for (const entry of slideEntries) {
    const xmlStr = await zip.file(entry.path)?.async("string");
    if (!xmlStr) continue;

    const xmlDoc = parser.parseFromString(xmlStr, "application/xml");
    const paragraphs = Array.from(xmlDoc.getElementsByTagName("a:p"));
    const lines: string[] = [];

    if (paragraphs.length > 0) {
      for (const p of paragraphs) {
        const textNodes = Array.from(p.getElementsByTagName("a:t"));
        const line = textNodes
          .map((node) => node.textContent ?? "")
          .join("")
          .trim();
        if (line) lines.push(line);
      }
    } else {
      const textNodes = Array.from(xmlDoc.getElementsByTagName("a:t"));
      const fallback = textNodes
        .map((node) => node.textContent ?? "")
        .join(" ")
        .trim();
      if (fallback) lines.push(fallback);
    }

    const text = normalizeWhitespace(lines.join("\n"));
    if (text.replace(/\s+/g, "").length >= 8) {
      const firstLine = lines[0]?.trim();
      const heading =
        firstLine && firstLine.length <= 84 ? firstLine : `Slide ${entry.slideNum}`;
      chunks.push({
        id: `${documentId}-slide-${entry.slideNum}`,
        documentId,
        sourcePage: entry.slideNum,
        heading,
        text,
      });
    }
  }

  if (chunks.length === 0) {
    throw new Error(
      "This PPTX file has no readable slide text (slides may contain only flattened images)."
    );
  }

  return { chunks, slideCount: slideEntries.length };
}
