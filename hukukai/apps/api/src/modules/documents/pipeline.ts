import { createHash } from "node:crypto";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { parseUdf } from "./udf-parser";

// SPEC-005 §4 — Pipeline stages: detect, extract, normalize
// Each stage is idempotent and can resume from the last completed stage.

export type DetectedType = "pdf" | "docx" | "doc" | "udf" | "txt" | "unknown";

export type ExtractedPage = {
  page: number;
  text: string;
  confidence?: number;
};

export type ExtractionResult = {
  text: string;
  pages: ExtractedPage[];
  pageCount: number;
  detectedType: DetectedType;
  needsOcr: boolean;
  meta?: Record<string, string>;
  malformed?: boolean;
};

// --- Stage 1: Detect ---

export function detectType(bytes: Uint8Array, mimeType?: string): DetectedType {
  // Magic bytes check
  if (bytes.length >= 4) {
    // PDF: %PDF
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
      return "pdf";
    }
    // ZIP-based formats (DOCX, UDF): PK
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      // Check mimeType for UDF vs DOCX
      if (mimeType === "application/x-udf" || mimeType === "application/vnd.ufp") {
        return "udf";
      }
      // Try to distinguish by looking for word/ in the zip header
      const header = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.length, 200)));
      if (header.includes("word/")) return "docx";
      if (header.includes("content.xml") || header.includes("meta.xml")) return "udf";
      // Default ZIP to docx
      return "docx";
    }
    // OLE2 (old .doc): D0 CF 11 E0
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      return "doc";
    }
  }

  // Fallback to MIME type
  if (mimeType) {
    if (mimeType === "application/pdf") return "pdf";
    if (mimeType.includes("wordprocessingml")) return "docx";
    if (mimeType === "application/msword") return "doc";
    if (mimeType === "text/plain") return "txt";
    if (mimeType === "application/x-udf" || mimeType === "application/vnd.ufp") return "udf";
  }

  return "unknown";
}

// --- Stage 2: Extract ---

export async function extract(
  bytes: Uint8Array,
  detectedType: DetectedType,
  _mimeType?: string,
): Promise<ExtractionResult> {
  switch (detectedType) {
    case "txt":
      return extractTxt(bytes);
    case "pdf":
      return extractPdf(bytes);
    case "docx":
      return extractDocx(bytes);
    case "udf":
      return extractUdf(bytes);
    case "doc":
      // Legacy .doc — needs external tool (antiword/libreoffice)
      // For now, flag as needing OCR/manual handling
      return {
        text: "",
        pages: [],
        pageCount: 0,
        detectedType: "doc",
        needsOcr: true,
      };
    default:
      return {
        text: "",
        pages: [],
        pageCount: 0,
        detectedType: "unknown",
        needsOcr: true,
      };
  }
}

function extractTxt(bytes: Uint8Array): ExtractionResult {
  const text = new TextDecoder("utf-8").decode(bytes);
  return {
    text,
    pages: [{ page: 1, text }],
    pageCount: 1,
    detectedType: "txt",
    needsOcr: false,
  };
}

async function extractPdf(bytes: Uint8Array): Promise<ExtractionResult> {
  try {
    const parser = new PDFParse({ data: Buffer.from(bytes) });
    const result = await parser.getText();
    await parser.destroy();
    const text = result.text.trim();
    const hasText = text.length > 0;
    const pageCount = result.total;

    const pages = hasText
      ? result.pages.map((p) => ({ page: p.num, text: p.text.trim() }))
      : [];

    return {
      text,
      pages,
      pageCount,
      detectedType: "pdf",
      needsOcr: !hasText,
    };
  } catch {
    // Fallback: if pdf-parse fails, flag for OCR
    return {
      text: "",
      pages: [],
      pageCount: 0,
      detectedType: "pdf",
      needsOcr: true,
    };
  }
}

async function extractDocx(bytes: Uint8Array): Promise<ExtractionResult> {
  try {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    const text = result.value.trim();
    const hasText = text.length > 0;

    return {
      text,
      pages: hasText ? [{ page: 1, text }] : [],
      pageCount: hasText ? 1 : 0,
      detectedType: "docx",
      needsOcr: !hasText,
    };
  } catch {
    return {
      text: "",
      pages: [],
      pageCount: 0,
      detectedType: "docx",
      needsOcr: false,
    };
  }
}

function extractUdf(bytes: Uint8Array): ExtractionResult {
  const result = parseUdf(bytes);
  return {
    text: result.text,
    pages: result.pages,
    pageCount: result.pages.length,
    detectedType: "udf",
    needsOcr: false,
    meta: result.meta,
    malformed: result.malformed,
  };
}

// --- Stage 4: Normalize ---

export function normalizeText(text: string): string {
  return (
    text
      // Unicode NFC normalization
      .normalize("NFC")
      // Fix common encoding artifacts
      .replace(/\u00C2\u00A0/g, "\u00A0") // Â + NBSP → NBSP
      .replace(/\u00C3\u00A7/g, "ç")
      .replace(/\u00C3\u00B6/g, "ö")
      .replace(/\u00C3\u00BC/g, "ü")
      .replace(/\u00C4\u00B1/g, "ı")
      .replace(/\u00C5\u009F/g, "ş")
      .replace(/\u00C4\u009F/g, "ğ")
      // De-hyphenate: join words split across lines (word-\n → word)
      .replace(/(\w)-\n(\w)/g, "$1$2")
      // Normalize whitespace: collapse multiple spaces, but preserve paragraph breaks
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      // Trim each line
      .split("\n")
      .map((line) => line.trim())
      .join("\n")
      .trim()
  );
}

// --- Utility: sha256 ---

export function computeSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
