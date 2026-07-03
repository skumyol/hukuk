import { unzipSync } from "node:zlib";

// SPEC-005 §5 — UDF parser contract (UYAP format)
// A .udf is a ZIP containing content.xml (+ meta.xml, styles).
// Based on UDF-Toolkit format docs and mertcelen/udf-okuyucu.
// License note: UDF-Toolkit has no published LICENSE — use format docs freely.

export type UdfMeta = Record<string, string>;

export type UdfParseResult = {
  text: string;
  pages: { page: number; text: string }[];
  meta: UdfMeta;
  malformed: boolean;
};

// Minimal ZIP reader — parses local file headers from a raw ZIP buffer.
// UDF files use standard ZIP format (no compression or deflate).

type ZipEntry = {
  name: string;
  data: Uint8Array;
};

function extractZipEntry(rawData: Uint8Array, compressionMethod: number): Uint8Array | null {
  if (compressionMethod === 0) {
    return rawData;
  }
  if (compressionMethod === 8) {
    try {
      const decompressed = unzipSync(Buffer.from(rawData));
      return new Uint8Array(decompressed);
    } catch {
      return null;
    }
  }
  return null;
}

function parseZip(bytes: Uint8Array): ZipEntry[] {
  const zipEntries: ZipEntry[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // ZIP local file header: bytes PK\x03\x04 = [0x50, 0x4b, 0x03, 0x04]
  // getUint32(offset, true) reads little-endian → 0x04034b50
  const LOCAL_HEADER_SIG = 0x04034b50;

  let offset = 0;
  while (offset < bytes.length - 4) {
    const sig = view.getUint32(offset, true);
    if (sig !== LOCAL_HEADER_SIG) break;

    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const filenameLength = view.getUint16(offset + 26, true);
    const extraFieldLength = view.getUint16(offset + 28, true);

    const filenameStart = offset + 30;
    const entryName = new TextDecoder("utf-8").decode(
      bytes.slice(filenameStart, filenameStart + filenameLength),
    );

    const dataStart = filenameStart + filenameLength + extraFieldLength;
    const dataEnd = dataStart + compressedSize;
    const rawData = bytes.slice(dataStart, dataEnd);

    const extractedData = extractZipEntry(rawData, compressionMethod);
    if (extractedData === null) {
      offset = dataEnd;
      continue;
    }

    if (extractedData.length >= uncompressedSize || uncompressedSize === 0) {
      zipEntries.push({ name: entryName, data: extractedData });
    }

    offset = dataEnd;
  }

  return zipEntries;
}

// Parse XML content from UDF content.xml
// UDF format: <content> element with <text> pool and element offsets
// The text is stored in a <text> element, and elements reference offsets
function parseContentXml(xmlBytes: Uint8Array): {
  text: string;
  pages: { page: number; text: string }[];
} {
  const xmlText = new TextDecoder("utf-8").decode(xmlBytes);

  // Extract text from the <text> element (UDF stores all text in a pool)
  const textMatch = xmlText.match(/<text[^>]*>([\s\S]*?)<\/text>/i);
  const textPool = textMatch ? decodeXmlEntities(textMatch[1]) : "";

  // If there's a text pool, try to reconstruct paragraphs from element references
  // UDF uses <e> elements with offset attributes to reference into the text pool
  const elementRegex = /<e\s+[^>]*o="(\d+)"[^>]*l="(\d+)"[^>]*\/?>/gi;
  const paragraphs: string[] = [];
  let elemMatch: RegExpExecArray | null = elementRegex.exec(xmlText);
  while (elemMatch !== null) {
    const offset = Number.parseInt(elemMatch[1], 10);
    const length = Number.parseInt(elemMatch[2], 10);
    if (offset >= 0 && length > 0 && offset + length <= textPool.length) {
      paragraphs.push(textPool.slice(offset, offset + length));
    }
    elemMatch = elementRegex.exec(xmlText);
  }

  // If no element references found, fall back to extracting text content from all elements
  if (paragraphs.length === 0) {
    // Try generic XML text extraction
    const genericTextRegex = />([^<]+)</g;
    const parts: string[] = [];
    let gMatch: RegExpExecArray | null = genericTextRegex.exec(xmlText);
    while (gMatch !== null) {
      const t = gMatch[1].trim();
      if (t && !t.startsWith("?xml")) {
        parts.push(decodeXmlEntities(t));
      }
      gMatch = genericTextRegex.exec(xmlText);
    }
    if (parts.length > 0) {
      return {
        text: parts.join("\n"),
        pages: [{ page: 1, text: parts.join("\n") }],
      };
    }
  }

  const fullText = paragraphs.join("\n") || textPool;

  // Try to detect page breaks (UDF may use <pb/> or page elements)
  const pageBreakRegex = /<pb\s*\/?>/gi;
  const pageBreaks = [...fullText.matchAll(pageBreakRegex)];
  let pages: { page: number; text: string }[];

  if (pageBreaks.length > 0) {
    // Split text by page break markers
    let lastIndex = 0;
    pages = [];
    for (let i = 0; i < pageBreaks.length; i++) {
      const breakIndex = pageBreaks[i].index ?? 0;
      const pageText = fullText.slice(lastIndex, breakIndex).trim();
      if (pageText) {
        pages.push({ page: pages.length + 1, text: pageText });
      }
      lastIndex = breakIndex + (pageBreaks[i][0]?.length ?? 0);
    }
    const lastPageText = fullText.slice(lastIndex).trim();
    if (lastPageText) {
      pages.push({ page: pages.length + 1, text: lastPageText });
    }
  } else {
    pages = [{ page: 1, text: fullText }];
  }

  return { text: fullText, pages };
}

// Parse meta.xml — extracts key-value metadata
function parseMetaXml(xmlBytes: Uint8Array): UdfMeta {
  const xmlText = new TextDecoder("utf-8").decode(xmlBytes);
  const meta: UdfMeta = {};

  // Try to extract key-value pairs from <property> or <meta> elements
  const propRegex = /<(?:property|meta|field)\s+name="([^"]+)"[^>]*>([^<]*)</gi;
  let match: RegExpExecArray | null = propRegex.exec(xmlText);
  while (match !== null) {
    meta[match[1]] = decodeXmlEntities(match[2].trim());
    match = propRegex.exec(xmlText);
  }

  // Also try attribute-style: <property name="x" value="y"/>
  const attrRegex = /<(?:property|meta|field)\s+name="([^"]+)"\s+value="([^"]*)"[^>]*\/?>/gi;
  let attrMatch: RegExpExecArray | null = attrRegex.exec(xmlText);
  while (attrMatch !== null) {
    if (!meta[attrMatch[1]]) {
      meta[attrMatch[1]] = decodeXmlEntities(attrMatch[2]);
    }
    attrMatch = attrRegex.exec(xmlText);
  }

  return meta;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

// Main UDF parser — implements the UdfParser interface from SPEC-005 §5
export function parseUdf(bytes: Uint8Array): UdfParseResult {
  const entries = parseZip(bytes);

  const contentEntry = entries.find((e) => e.name === "content.xml");
  const metaEntry = entries.find((e) => e.name === "meta.xml");

  if (!contentEntry) {
    return {
      text: "",
      pages: [],
      meta: {},
      malformed: true,
    };
  }

  let result: { text: string; pages: { page: number; text: string }[] };
  try {
    result = parseContentXml(contentEntry.data);
  } catch {
    return {
      text: "",
      pages: [],
      meta: {},
      malformed: true,
    };
  }

  let meta: UdfMeta = {};
  if (metaEntry) {
    try {
      meta = parseMetaXml(metaEntry.data);
    } catch {
      // Missing or malformed meta.xml is tolerated (SPEC-005 §5)
    }
  }

  return {
    text: result.text,
    pages: result.pages,
    meta,
    malformed: false,
  };
}
