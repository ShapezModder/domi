import { parseResumeWithOcr } from "./ocrClient";
import type { ContextSection, SessionContextJSON } from "./types";

const MAX_SECTIONS = 40;
const MAX_RAW_EXCERPT = 16000;
const MAX_KEY_TERMS = 32;

const STOP_WORDS = new Set([
  "about", "above", "after", "again", "against", "almost", "alone", "along", "already", "also",
  "although", "always", "among", "another", "around", "because", "become", "before", "behind",
  "being", "below", "between", "beyond", "cannot", "could", "doing", "during", "each", "either",
  "enough", "every", "first", "following", "found", "from", "further", "given", "having", "hence",
  "however", "including", "into", "itself", "just", "large", "later", "least", "less", "like",
  "likely", "made", "make", "many", "might", "more", "most", "much", "must", "neither", "never",
  "none", "nothing", "often", "only", "other", "others", "otherwise", "ought", "ours", "over",
  "perhaps", "possible", "rather", "really", "regarding", "same", "several", "shall", "should",
  "since", "some", "someone", "something", "sometimes", "still", "such", "than", "that", "their",
  "theirs", "them", "themselves", "then", "there", "these", "they", "thing", "things", "think",
  "this", "those", "though", "through", "thus", "together", "toward", "towards", "under", "until",
  "upon", "using", "very", "want", "well", "were", "what", "whatever", "when", "where", "whether",
  "which", "while", "whose", "will", "with", "within", "without", "would", "your", "yours",
]);

interface ZipEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function findEocdOffset(view: DataView): number {
  const minOffset = Math.max(0, view.byteLength - 65557);
  for (let i = view.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      return i;
    }
  }
  return -1;
}

function readZipDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEocdOffset(view);
  if (eocdOffset < 0) {
    throw new Error("Invalid Office OpenXML archive (missing central directory).");
  }
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder("utf-8");
  const entries: ZipEntry[] = [];
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries && ptr + 46 <= bytes.length; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    entries.push({ name, compressionMethod, compressedSize, localHeaderOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function extractZipEntryText(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = entry.localHeaderOffset;
  if (lh + 30 > bytes.length || view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error(`Corrupt zip entry: ${entry.name}`);
  }
  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + nameLen + extraLen;
  const compressed = bytes.subarray(dataStart, dataStart + entry.compressedSize);

  let rawBytes: Uint8Array;
  if (entry.compressionMethod === 0) {
    rawBytes = compressed;
  } else if (entry.compressionMethod === 8) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Your browser does not support native Deflate decompression.");
    }
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    writer.write(copy);
    writer.close();
    const outBuf = await new Response(ds.readable).arrayBuffer();
    rawBytes = new Uint8Array(outBuf);
  } else {
    throw new Error(`Unsupported zip compression method (${entry.compressionMethod}) in ${entry.name}`);
  }
  return new TextDecoder("utf-8").decode(rawBytes);
}

function extractKeyTerms(text: string): string[] {
  const counts = new Map<string, number>();
  const matches = text.match(/\b[A-Za-z][A-Za-z0-9._-]{2,28}\b/g) || [];
  for (const raw of matches) {
    const lower = raw.toLowerCase();
    if (STOP_WORDS.has(lower) || /^\d+$/.test(raw)) continue;
    counts.set(raw, (counts.get(raw) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_KEY_TERMS)
    .map(([term]) => term);
}

function buildSummaryFromSections(sections: ContextSection[], fallbackText: string): string {
  const combined = sections
    .map((s) => (s.heading ? `${s.heading}: ${s.content}` : s.content))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const base = combined || fallbackText.replace(/\s+/g, " ").trim();
  return base.slice(0, 1200);
}

function parsePlainOrMarkdownToSections(text: string, defaultTitle: string): ContextSection[] {
  const lines = text.split(/\r?\n/);
  const sections: ContextSection[] = [];
  let currentHeading = defaultTitle;
  let contentLines: string[] = [];
  let keyPoints: string[] = [];

  const flush = () => {
    const content = contentLines.join("\n").trim();
    if (content || keyPoints.length > 0) {
      sections.push({
        heading: currentHeading.slice(0, 180),
        content: content.slice(0, 5500),
        key_points: keyPoints.slice(0, 20),
      });
    }
    contentLines = [];
    keyPoints = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const mdHeading = line.match(/^#{1,4}\s+(.+)$/);
    if (mdHeading) {
      flush();
      currentHeading = mdHeading[1].trim();
      continue;
    }
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      keyPoints.push(bulletMatch[1].trim().slice(0, 280));
    }
    contentLines.push(line);
  }
  flush();

  if (sections.length === 0 && text.trim()) {
    sections.push({
      heading: defaultTitle.slice(0, 180),
      content: text.trim().slice(0, 5500),
      key_points: [],
    });
  }
  return sections.slice(0, MAX_SECTIONS);
}

async function parseDocxToSections(bytes: Uint8Array, fileName: string): Promise<ContextSection[]> {
  const entries = readZipDirectory(bytes);
  const docEntry = entries.find((e) => e.name === "word/document.xml");
  if (!docEntry) {
    throw new Error("Could not find word/document.xml inside .docx file.");
  }
  const xmlText = await extractZipEntryText(bytes, docEntry);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "application/xml");
  const paragraphs = Array.from(doc.getElementsByTagNameNS("*", "p"));

  const sections: ContextSection[] = [];
  let currentHeading = fileName.replace(/\.docx$/i, "");
  let contentLines: string[] = [];
  let keyPoints: string[] = [];

  const flush = () => {
    const content = contentLines.join("\n").trim();
    if (content || keyPoints.length > 0) {
      sections.push({
        heading: currentHeading.slice(0, 180),
        content: content.slice(0, 5500),
        key_points: keyPoints.slice(0, 20),
      });
    }
    contentLines = [];
    keyPoints = [];
  };

  for (const p of paragraphs) {
    const textNodes = Array.from(p.getElementsByTagNameNS("*", "t"));
    const line = textNodes.map((n) => n.textContent || "").join("").trim();
    if (!line) continue;

    const pStyle = p.getElementsByTagNameNS("*", "pStyle")[0];
    const styleVal = pStyle?.getAttribute("w:val") || pStyle?.getAttribute("val") || "";
    const isHeading = /heading|title|subtitle/i.test(styleVal);
    const hasNumPr = p.getElementsByTagNameNS("*", "numPr").length > 0;

    if (isHeading && line.length <= 160) {
      flush();
      currentHeading = line;
    } else {
      if (hasNumPr || /^[•\-*]/.test(line)) {
        keyPoints.push(line.replace(/^[•\-*\s]+/, "").slice(0, 280));
      }
      contentLines.push(line);
    }
  }
  flush();
  return sections.slice(0, MAX_SECTIONS);
}

function slideNumberFromPath(path: string): number {
  const match = path.match(/(\d+)\.xml$/);
  return match ? Number(match[1]) : 0;
}

async function parsePptxToSections(bytes: Uint8Array): Promise<ContextSection[]> {
  const entries = readZipDirectory(bytes);
  const slideEntries = entries
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.name))
    .sort((a, b) => slideNumberFromPath(a.name) - slideNumberFromPath(b.name));

  if (slideEntries.length === 0) {
    throw new Error("No slides found inside .pptx file.");
  }

  const parser = new DOMParser();
  const sections: ContextSection[] = [];

  for (const slideEntry of slideEntries.slice(0, MAX_SECTIONS)) {
    const slideNum = slideNumberFromPath(slideEntry.name);
    const xmlText = await extractZipEntryText(bytes, slideEntry);
    const doc = parser.parseFromString(xmlText, "application/xml");
    const paragraphs = Array.from(doc.getElementsByTagNameNS("*", "p"));
    const lines = paragraphs
      .map((p) =>
        Array.from(p.getElementsByTagNameNS("*", "t"))
          .map((t) => t.textContent || "")
          .join("")
          .trim()
      )
      .filter(Boolean);

    const notesEntry = entries.find((e) => e.name === `ppt/notesSlides/notesSlide${slideNum}.xml`);
    let notesText = "";
    if (notesEntry) {
      const notesXml = await extractZipEntryText(bytes, notesEntry);
      const notesDoc = parser.parseFromString(notesXml, "application/xml");
      const notesLines = Array.from(notesDoc.getElementsByTagNameNS("*", "p"))
        .map((p) =>
          Array.from(p.getElementsByTagNameNS("*", "t"))
            .map((t) => t.textContent || "")
            .join("")
            .trim()
        )
        .filter((l) => Boolean(l) && !/^\d+$/.test(l));
      if (notesLines.length > 0) {
        notesText = `Speaker Notes: ${notesLines.join(" ")}`;
      }
    }

    if (lines.length === 0 && !notesText) continue;
    const heading = lines[0] ? `Slide ${slideNum}: ${lines[0]}` : `Slide ${slideNum}`;
    const bodyLines = lines.slice(1);
    const contentParts = [...bodyLines];
    if (notesText) contentParts.push(notesText);

    sections.push({
      heading: heading.slice(0, 180),
      content: contentParts.join("\n").slice(0, 5500),
      key_points: bodyLines.slice(0, 20).map((b) => b.slice(0, 280)),
    });
  }
  return sections;
}

function extractReadableStringsFromLegacyBinary(bytes: Uint8Array): string {
  const chunks: string[] = [];
  // UTF-16LE runs (common in legacy .doc/.ppt)
  let current16 = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if ((code >= 32 && code <= 126) || code === 10 || code === 13) {
      current16 += String.fromCharCode(code);
    } else {
      if (current16.trim().length >= 24) chunks.push(current16.trim());
      current16 = "";
    }
  }
  if (current16.trim().length >= 24) chunks.push(current16.trim());

  // Fallback ASCII runs if UTF-16LE yielded little
  if (chunks.join(" ").length < 120) {
    let currentAscii = "";
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
        currentAscii += String.fromCharCode(b);
      } else {
        if (currentAscii.trim().length >= 24) chunks.push(currentAscii.trim());
        currentAscii = "";
      }
    }
    if (currentAscii.trim().length >= 24) chunks.push(currentAscii.trim());
  }

  return chunks
    .filter((c) => !/^(Root Entry|WordDocument|PowerPoint Document|SummaryInformation|DocumentSummaryInformation|Microsoft)/i.test(c))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function parseContextFileLocally(file: File): Promise<SessionContextJSON> {
  const lowerName = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.[^.]+$/, "");
  let sections: ContextSection[] = [];
  let rawText = "";

  if (lowerName.endsWith(".md") || lowerName.endsWith(".markdown") || lowerName.endsWith(".txt")) {
    rawText = await file.text();
    sections = parsePlainOrMarkdownToSections(rawText, baseTitle);
  } else if (lowerName.endsWith(".docx")) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    sections = await parseDocxToSections(bytes, file.name);
    rawText = sections.map((s) => `${s.heading}\n${s.content}`).join("\n\n");
  } else if (lowerName.endsWith(".pptx")) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    sections = await parsePptxToSections(bytes);
    rawText = sections.map((s) => `${s.heading}\n${s.content}`).join("\n\n");
  } else if (lowerName.endsWith(".doc") || lowerName.endsWith(".ppt")) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    rawText = extractReadableStringsFromLegacyBinary(bytes);
    if (!rawText || rawText.length < 30) {
      throw new Error(
        `Could not extract readable text from legacy ${lowerName.endsWith(".doc") ? ".doc" : ".ppt"} binary. Please save as .docx, .pptx, .pdf, or .md.`
      );
    }
    sections = parsePlainOrMarkdownToSections(rawText, baseTitle);
  } else if (lowerName.endsWith(".pdf")) {
    const buf = await file.arrayBuffer();
    rawText = await parseResumeWithOcr(buf);
    sections = parsePlainOrMarkdownToSections(rawText, baseTitle);
  } else {
    throw new Error("Unsupported file type. Upload Word (.docx/.doc), PowerPoint (.pptx/.ppt), Markdown (.md), Text (.txt), or PDF (.pdf).");
  }

  if (sections.length === 0 && !rawText.trim()) {
    throw new Error(`No readable text found in ${file.name}.`);
  }

  return {
    title: sections[0]?.heading || baseTitle,
    source_files: [file.name],
    summary: buildSummaryFromSections(sections, rawText),
    sections,
    key_terms: extractKeyTerms(rawText),
    raw_excerpt: rawText.slice(0, MAX_RAW_EXCERPT),
  };
}

export function mergeContextDocuments(
  existing: SessionContextJSON | null,
  incoming: SessionContextJSON
): SessionContextJSON {
  if (!existing || (!existing.sections.length && !existing.raw_excerpt)) {
    return incoming;
  }
  const mergedSections = [...existing.sections, ...incoming.sections].slice(0, MAX_SECTIONS);
  const mergedFiles = Array.from(new Set([...existing.source_files, ...incoming.source_files])).slice(0, 10);
  const mergedTerms = Array.from(new Set([...existing.key_terms, ...incoming.key_terms])).slice(0, MAX_KEY_TERMS);
  const mergedExcerpt = [existing.raw_excerpt, incoming.raw_excerpt]
    .filter(Boolean)
    .join("\n\n---\n\n")
    .slice(0, MAX_RAW_EXCERPT);

  return {
    title: existing.title || incoming.title,
    source_files: mergedFiles,
    summary: buildSummaryFromSections(mergedSections, mergedExcerpt),
    sections: mergedSections,
    key_terms: mergedTerms,
    raw_excerpt: mergedExcerpt,
  };
}
