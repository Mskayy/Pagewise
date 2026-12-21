import type { DocumentChunk } from "@/lib/schemas";

const MAX_SECTION_CHARS = 1600;
const MIN_MEANINGFUL_CHARS = 20;

export function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLongBlock(text: string, maxChars: number): string[] {
  const clean = text.trim();
  if (clean.length <= maxChars) return [clean];

  const parts: string[] = [];
  const paragraphs = clean.split(/\n{2,}/);
  let buffer = "";

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if (buffer && buffer.length + p.length + 2 > maxChars) {
      parts.push(buffer.trim());
      buffer = p;
    } else {
      buffer = buffer ? `${buffer}\n\n${p}` : p;
    }

    while (buffer.length > maxChars) {
      let splitAt = buffer.lastIndexOf(". ", maxChars);
      if (splitAt < maxChars * 0.5) {
        splitAt = buffer.lastIndexOf(" ", maxChars);
      }
      if (splitAt < maxChars * 0.4) {
        splitAt = maxChars;
      } else {
        splitAt += 1;
      }
      parts.push(buffer.slice(0, splitAt).trim());
      buffer = buffer.slice(splitAt).trim();
    }
  }

  if (buffer.trim()) {
    parts.push(buffer.trim());
  }

  return parts.filter((s) => s.length > 0);
}

export function chunkMarkdownOrText(
  rawText: string,
  fileType: "txt" | "md",
  documentId: string,
  maxChars = MAX_SECTION_CHARS
): DocumentChunk[] {
  const normalized = normalizeWhitespace(rawText);
  if (normalized.replace(/\s+/g, "").length < MIN_MEANINGFUL_CHARS) {
    throw new Error(
      `This ${fileType.toUpperCase()} file has too little readable text (minimum ${MIN_MEANINGFUL_CHARS} characters).`
    );
  }

  const rawSections: { heading?: string; body: string }[] = [];

  if (fileType === "md") {
    const lines = normalized.split("\n");
    let currentHeading: string | undefined;
    let currentLines: string[] = [];

    for (const line of lines) {
      const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const body = currentLines.join("\n").trim();
        if (body) {
          rawSections.push({ heading: currentHeading, body });
        }
        currentHeading = headingMatch[2].replace(/[*_`]/g, "").trim();
        currentLines = [];
      } else {
        currentLines.push(line);
      }
    }

    const trailing = currentLines.join("\n").trim();
    if (trailing) {
      rawSections.push({ heading: currentHeading, body: trailing });
    } else if (currentHeading && rawSections.length === 0) {
      rawSections.push({ heading: currentHeading, body: currentHeading });
    }
  } else {
    const blocks = splitLongBlock(normalized, maxChars);
    for (const block of blocks) {
      const firstLine = block.split("\n")[0]?.trim() ?? "";
      const hasShortTitle =
        firstLine.length >= 4 &&
        firstLine.length <= 72 &&
        !firstLine.endsWith(".") &&
        block.includes("\n");
      rawSections.push({
        heading: hasShortTitle ? firstLine : undefined,
        body: block,
      });
    }
  }

  const chunks: DocumentChunk[] = [];
  let pageNum = 1;

  for (const sec of rawSections) {
    const pieces = splitLongBlock(sec.body, maxChars);
    for (let i = 0; i < pieces.length; i++) {
      const text = pieces[i].trim();
      if (!text) continue;
      const heading =
        sec.heading && pieces.length > 1
          ? `${sec.heading} (${i + 1})`
          : sec.heading;
      chunks.push({
        id: `${documentId}-sec-${pageNum}`,
        documentId,
        sourcePage: pageNum,
        heading,
        text,
      });
      pageNum += 1;
    }
  }

  if (chunks.length === 0) {
    throw new Error("Could not extract any readable sections from this text file.");
  }

  return chunks;
}

export function chunkParagraphsIntoSections(
  paragraphs: { text: string; isHeading?: boolean }[],
  documentId: string,
  maxChars = MAX_SECTION_CHARS
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let pageNum = 1;
  let currentHeading: string | undefined;
  let buffer: string[] = [];
  let bufferLen = 0;

  function flush() {
    const joined = buffer.join("\n\n").trim();
    if (!joined) return;
    const pieces = splitLongBlock(joined, maxChars);
    for (let i = 0; i < pieces.length; i++) {
      const heading =
        currentHeading && pieces.length > 1
          ? `${currentHeading} (${i + 1})`
          : currentHeading;
      chunks.push({
        id: `${documentId}-sec-${pageNum}`,
        documentId,
        sourcePage: pageNum,
        heading,
        text: pieces[i],
      });
      pageNum += 1;
    }
    buffer = [];
    bufferLen = 0;
  }

  for (const para of paragraphs) {
    const text = normalizeWhitespace(para.text);
    if (!text) continue;

    if (para.isHeading) {
      flush();
      currentHeading = text.slice(0, 88);
      continue;
    }

    if (bufferLen > 0 && bufferLen + text.length + 2 > maxChars) {
      flush();
    }
    buffer.push(text);
    bufferLen += text.length + 2;
  }

  flush();
  return chunks;
}

export function deriveDocumentSummary(chunks: DocumentChunk[]): string {
  const firstMeaningful = chunks.find((c) => c.text.length >= 30) ?? chunks[0];
  if (!firstMeaningful) return "Extracted study notes stored locally in IndexedDB.";
  const flat = firstMeaningful.text.replace(/\s+/g, " ").trim();
  return flat.length > 180 ? `${flat.slice(0, 177).trim()}…` : flat;
}

export function deriveDocumentTopics(chunks: DocumentChunk[]): string[] {
  const seen = new Set<string>();
  const topics: string[] = [];

  for (const chunk of chunks) {
    if (chunk.heading) {
      const clean = chunk.heading.replace(/\s*\(\d+\)$/, "").trim();
      const key = clean.toLowerCase();
      if (clean.length >= 3 && !seen.has(key)) {
        seen.add(key);
        topics.push(clean.slice(0, 42));
      }
    }
    if (topics.length >= 5) break;
  }

  if (topics.length === 0) {
    return chunks.slice(0, 3).map((c) => `Section ${c.sourcePage}`);
  }
  return topics;
}
