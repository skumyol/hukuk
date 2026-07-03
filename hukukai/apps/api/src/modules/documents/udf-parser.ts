import { inflateRawSync } from "node:zlib";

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

// ZIP reader — uses central directory records (PK\x01\x02) for reliable
// size/offset info. Local file headers may have zero sizes when the data
// descriptor flag (bit 3) is set, which is common in UDF files.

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
      const decompressed = inflateRawSync(Buffer.from(rawData));
      return new Uint8Array(decompressed);
    } catch {
      return null;
    }
  }
  return null;
}

// Central directory signatures
const CENTRAL_DIR_SIG = 0x02014b50;
const END_CENTRAL_DIR_SIG = 0x06054b50;

function parseZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Find End of Central Directory record (search from end)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === END_CENTRAL_DIR_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return [];

  const centralDirCount = view.getUint16(eocdOffset + 10, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  const zipEntries: ZipEntry[] = [];
  let cdOffset = centralDirOffset;

  for (let i = 0; i < centralDirCount; i++) {
    if (view.getUint32(cdOffset, true) !== CENTRAL_DIR_SIG) break;

    const compressionMethod = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const _uncompressedSize = view.getUint32(cdOffset + 24, true);
    const filenameLength = view.getUint16(cdOffset + 28, true);
    const extraFieldLength = view.getUint16(cdOffset + 30, true);
    const commentLength = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const filenameStart = cdOffset + 46;
    const entryName = new TextDecoder("utf-8").decode(
      bytes.slice(filenameStart, filenameStart + filenameLength),
    );

    // Read local file header to find actual data offset
    const localFilenameLength = view.getUint16(localHeaderOffset + 26, true);
    const localExtraFieldLength = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localFilenameLength + localExtraFieldLength;
    const dataEnd = dataStart + compressedSize;
    const rawData = bytes.slice(dataStart, dataEnd);

    const extractedData = extractZipEntry(rawData, compressionMethod);
    if (extractedData !== null) {
      zipEntries.push({ name: entryName, data: extractedData });
    }

    cdOffset = filenameStart + filenameLength + extraFieldLength + commentLength;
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

  // Real UDF format: <content><![CDATA[...text...]]></content>
  // Elements reference text via startOffset/length attributes
  const cdataMatch = xmlText.match(/<content[^>]*><!\[CDATA\[([\s\S]*?)\]\]><\/content>/i);
  const textPool = cdataMatch ? cdataMatch[1] : "";

  // If CDATA found, try to reconstruct paragraphs from element references
  // Real UDF uses <content startOffset="N" length="N"/> inside <paragraph> elements
  if (textPool) {
    const elementRegex = /<content\s+[^>]*startOffset="(\d+)"[^>]*length="(\d+)"[^>]*\/?>/gi;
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

    // If element references found, use them; otherwise use full CDATA text
    const fullText = paragraphs.length > 0 ? paragraphs.join("\n") : textPool;

    // Detect page breaks (UDF may use <pb/> or page elements)
    const pageBreakRegex = /<pb\s*\/?>/gi;
    const pageBreaks = [...fullText.matchAll(pageBreakRegex)];
    let pages: { page: number; text: string }[];

    if (pageBreaks.length > 0) {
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

  // Fallback: try <text> element (older UDF format)
  const textMatch = xmlText.match(/<text[^>]*>([\s\S]*?)<\/text>/i);
  const legacyTextPool = textMatch ? decodeXmlEntities(textMatch[1]) : "";

  // Try <e> elements with o/l attributes (legacy format)
  const legacyRegex = /<e\s+[^>]*o="(\d+)"[^>]*l="(\d+)"[^>]*\/?>/gi;
  const legacyParagraphs: string[] = [];
  let legacyMatch: RegExpExecArray | null = legacyRegex.exec(xmlText);
  while (legacyMatch !== null) {
    const offset = Number.parseInt(legacyMatch[1], 10);
    const length = Number.parseInt(legacyMatch[2], 10);
    if (offset >= 0 && length > 0 && offset + length <= legacyTextPool.length) {
      legacyParagraphs.push(legacyTextPool.slice(offset, offset + length));
    }
    legacyMatch = legacyRegex.exec(xmlText);
  }

  if (legacyParagraphs.length > 0) {
    return {
      text: legacyParagraphs.join("\n"),
      pages: [{ page: 1, text: legacyParagraphs.join("\n") }],
    };
  }

  // Last resort: generic XML text extraction
  const genericTextRegex = />([^<]+)</g;
  const parts: string[] = [];
  let gMatch: RegExpExecArray | null = genericTextRegex.exec(xmlText);
  while (gMatch !== null) {
    const t = gMatch[1].trim();
    if (t && !t.startsWith("?xml") && !t.startsWith("![CDATA")) {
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

  return { text: "", pages: [] };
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
  const metaEntry = entries.find(
    (e) => e.name === "meta.xml" || e.name === "documentproperties.xml",
  );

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
