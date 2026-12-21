import { describe, expect, it } from "vitest";
import {
  chunkMarkdownOrText,
  chunkParagraphsIntoSections,
  deriveDocumentTopics,
} from "@/lib/extractors/textChunker";

describe("TXT / MD / DOCX Section Chunking", () => {
  it("splits Markdown by headings with 1-indexed sourcePage and preserves headings", () => {
    const md = [
      "# Operating Systems Notes",
      "Process control blocks store register context, state, and open file descriptors.",
      "",
      "## Deadlock Conditions",
      "Mutual exclusion, hold and wait, no preemption, and circular wait must hold simultaneously.",
      "",
      "## Page Replacement",
      "LRU satisfies the stack inclusion property and avoids Belady's anomaly.",
    ].join("\n");

    const chunks = chunkMarkdownOrText(md, "md", "doc-md-1");
    expect(chunks).toHaveLength(3);
    expect(chunks[0].sourcePage).toBe(1);
    expect(chunks[0].heading).toBe("Operating Systems Notes");
    expect(chunks[1].sourcePage).toBe(2);
    expect(chunks[1].heading).toBe("Deadlock Conditions");
    expect(chunks[2].sourcePage).toBe(3);
    expect(chunks[2].heading).toBe("Page Replacement");

    expect(deriveDocumentTopics(chunks)).toEqual([
      "Operating Systems Notes",
      "Deadlock Conditions",
      "Page Replacement",
    ]);
  });

  it("splits long TXT content into bounded character windows with sequential sourcePage", () => {
    const longSentence =
      "Virtual memory maps logical pages to physical frames via hardware page tables. ";
    const txt = longSentence.repeat(35);

    const chunks = chunkMarkdownOrText(txt, "txt", "doc-txt-1", 600);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    expect(chunks[0].sourcePage).toBe(1);
    expect(chunks[chunks.length - 1].sourcePage).toBe(chunks.length);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(620);
    }
  });

  it("throws a clear error for empty or near-empty text files", () => {
    expect(() => chunkMarkdownOrText("   \n\n  hi ", "txt", "doc-empty")).toThrow(
      /too little readable text/i
    );
  });

  it("chunks DOCX heading + body paragraphs cleanly into logical sections", () => {
    const chunks = chunkParagraphsIntoSections(
      [
        { text: "Chapter 1: Graphs", isHeading: true },
        { text: "BFS explores vertices in non-decreasing distance from the source." },
        { text: "Chapter 2: Shortest Paths", isHeading: true },
        { text: "Bellman-Ford handles negative edge weights in O(VE) time." },
      ],
      "doc-docx-1"
    );

    expect(chunks).toHaveLength(2);
    expect(chunks[0].heading).toBe("Chapter 1: Graphs");
    expect(chunks[0].sourcePage).toBe(1);
    expect(chunks[1].heading).toBe("Chapter 2: Shortest Paths");
    expect(chunks[1].sourcePage).toBe(2);
  });
});
