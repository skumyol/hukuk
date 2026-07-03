import { createHash } from "node:crypto";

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

function extractPdf(bytes: Uint8Array): ExtractionResult {
  // MVP: extract text from PDF by finding text streams
  // A production implementation would use pdf-parse or unpdf
  // For now, we do a basic text extraction from PDF content streams
  const text = extractPdfText(bytes);
  const hasText = text.trim().length > 0;

  return {
    text,
    pages: hasText ? [{ page: 1, text }] : [],
    pageCount: hasText ? 1 : 0,
    detectedType: "pdf",
    needsOcr: !hasText,
  };
}

function extractPdfText(bytes: Uint8Array): string {
  // Basic PDF text extraction: find text in BT...ET blocks
  const decoder = new TextDecoder("latin1");
  const raw = decoder.decode(bytes);
  const textParts: string[] = [];

  // Match text in parentheses within BT/ET blocks (Tj and TJ operators)
  const btEtRegex = /BT\s*(.*?)\s*ET/gs;
  let btMatch: RegExpExecArray | null = btEtRegex.exec(raw);
  while (btMatch !== null) {
    const block = btMatch[1];
    // Extract text from Tj operator: (text) Tj
    const tjRegex = /\(([^)]*)\)\s*Tj/g;
    let tjMatch: RegExpExecArray | null = tjRegex.exec(block);
    while (tjMatch !== null) {
      textParts.push(tjMatch[1]);
      tjMatch = tjRegex.exec(block);
    }
    // Extract text from TJ operator: [(text1) -100 (text2)] TJ
    const tjArrayRegex = /\[([^\]]*)\]\s*TJ/g;
    let tjArrayMatch: RegExpExecArray | null = tjArrayRegex.exec(block);
    while (tjArrayMatch !== null) {
      const arrayContent = tjArrayMatch[1];
      const textRegex = /\(([^)]*)\)/g;
      let textMatch: RegExpExecArray | null = textRegex.exec(arrayContent);
      while (textMatch !== null) {
        textParts.push(textMatch[1]);
        textMatch = textRegex.exec(arrayContent);
      }
      tjArrayMatch = tjArrayRegex.exec(block);
    }
    btMatch = btEtRegex.exec(raw);
  }

  return textParts.join(" ");
}

function extractDocx(bytes: Uint8Array): ExtractionResult {
  // DOCX is a ZIP containing word/document.xml
  // MVP: we do a basic extraction by finding <w:t> elements in the XML
  // A production implementation would use mammoth or docx-parser
  const decoder = new TextDecoder("latin1");
  const raw = decoder.decode(bytes);

  // Find document.xml content in the ZIP
  const docXmlMarker = "word/document.xml";
  const markerIdx = raw.indexOf(docXmlMarker);
  if (markerIdx === -1) {
    return {
      text: "",
      pages: [],
      pageCount: 0,
      detectedType: "docx",
      needsOcr: false,
    };
  }

  // Find XML content after the ZIP local header
  // This is a simplified approach — production should use a proper ZIP parser
  const xmlStart = raw.indexOf("<?xml", markerIdx);
  if (xmlStart === -1) {
    return {
      text: "",
      pages: [],
      pageCount: 0,
      detectedType: "docx",
      needsOcr: false,
    };
  }

  // Extract text from <w:t> elements
  const wtRegex = /<w:t[^>]*>([^<]*)<\/w:t>/g;
  const textParts: string[] = [];
  const xmlChunk = raw.slice(xmlStart, xmlStart + 500000); // limit to 500KB
  let match: RegExpExecArray | null = wtRegex.exec(xmlChunk);
  while (match !== null) {
    textParts.push(match[1]);
    match = wtRegex.exec(xmlChunk);
  }

  // Add paragraph breaks
  const text = textParts.join("");

  return {
    text,
    pages: [{ page: 1, text }],
    pageCount: 1,
    detectedType: "docx",
    needsOcr: false,
  };
}

function extractUdf(bytes: Uint8Array): ExtractionResult {
  // UDF is a ZIP containing content.xml and optionally meta.xml
  // MVP: basic text extraction from content.xml
  // A production implementation would use the UDF-Toolkit parser
  const decoder = new TextDecoder("latin1");
  const raw = decoder.decode(bytes);

  const contentMarker = "content.xml";
  const markerIdx = raw.indexOf(contentMarker);
  if (markerIdx === -1) {
    return {
      text: "",
      pages: [],
      pageCount: 0,
      detectedType: "udf",
      needsOcr: false,
    };
  }

  const xmlStart = raw.indexOf("<?xml", markerIdx);
  if (xmlStart === -1) {
    return {
      text: "",
      pages: [],
      pageCount: 0,
      detectedType: "udf",
      needsOcr: false,
    };
  }

  // Extract text from XML content — UDF content.xml uses <text> elements
  const xmlChunk = raw.slice(xmlStart, xmlStart + 500000);
  const textRegex = />([^<]+)</g;
  const textParts: string[] = [];
  let match: RegExpExecArray | null = textRegex.exec(xmlChunk);
  while (match !== null) {
    const text = match[1].trim();
    if (text && !text.startsWith("?xml")) {
      textParts.push(text);
    }
    match = textRegex.exec(xmlChunk);
  }

  const text = textParts.join("\n");

  return {
    text,
    pages: [{ page: 1, text }],
    pageCount: 1,
    detectedType: "udf",
    needsOcr: false,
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
