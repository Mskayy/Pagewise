import JSZip from "jszip";
import type { DocumentChunk } from "@/lib/schemas";
import { chunkParagraphsIntoSections } from "@/lib/extractors/textChunker";

export interface DocxExtractionOutput {
  chunks: DocumentChunk[];
  sectionCount: number;
}

export async function extractDocxFile(
  file: File,
  documentId: string
): Promise<DocxExtractionOutput> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    throw new Error("Invalid DOCX archive: missing word/document.xml.");
  }

  const xmlStr = await docFile.async("string");
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlStr, "application/xml");

  const paragraphNodes = Array.from(xmlDoc.getElementsByTagName("w:p"));
  const paragraphs: { text: string; isHeading?: boolean }[] = [];

  for (const p of paragraphNodes) {
    const styleEl = p.getElementsByTagName("w:pStyle")[0];
    const styleVal =
      styleEl?.getAttribute("w:val") ?? styleEl?.getAttribute("val") ?? "";
    const isHeading = /^heading[1-4]|title$/i.test(styleVal);

    const textNodes = Array.from(p.getElementsByTagName("w:t"));
    const line = textNodes
      .map((node) => node.textContent ?? "")
      .join("")
      .trim();

    if (line) {
      paragraphs.push({ text: line, isHeading });
    }
  }

  const chunks = chunkParagraphsIntoSections(paragraphs, documentId);
  if (chunks.length === 0) {
    throw new Error("This DOCX file contains no extractable text paragraphs.");
  }

  return { chunks, sectionCount: chunks.length };
}
