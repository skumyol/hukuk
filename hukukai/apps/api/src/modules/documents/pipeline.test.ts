import { describe, expect, test } from "bun:test";
import { deflateRawSync } from "node:zlib";
import { computeSha256, detectType, extract, normalizeText } from "./pipeline";

function makeZip(files: { name: string; data: Uint8Array; compress?: boolean }[]): Uint8Array {
  const localHeaders: number[] = [];
  const centralDirEntries: number[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new TextEncoder().encode(file.name);
    const compressed = file.compress ? deflateRawSync(Buffer.from(file.data)) : file.data;
    const compressionMethod = file.compress ? 8 : 0;
    const compSize = compressed.length;
    const uncompSize = file.data.length;
    const localHeaderOffset = offset;

    const localHeader: number[] = [
      0x50,
      0x4b,
      0x03,
      0x04,
      0x14,
      0x00,
      0x00,
      0x00,
      compressionMethod & 0xff,
      (compressionMethod >> 8) & 0xff,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      compSize & 0xff,
      (compSize >> 8) & 0xff,
      (compSize >> 16) & 0xff,
      (compSize >> 24) & 0xff,
      uncompSize & 0xff,
      (uncompSize >> 8) & 0xff,
      (uncompSize >> 16) & 0xff,
      (uncompSize >> 24) & 0xff,
      nameBytes.length & 0xff,
      (nameBytes.length >> 8) & 0xff,
      0x00,
      0x00,
    ];
    localHeader.push(...nameBytes, ...compressed);
    localHeaders.push(...localHeader);
    offset += localHeader.length;

    const cd: number[] = [
      0x50,
      0x4b,
      0x01,
      0x02,
      0x14,
      0x00,
      0x14,
      0x00,
      0x00,
      0x00,
      compressionMethod & 0xff,
      (compressionMethod >> 8) & 0xff,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      compSize & 0xff,
      (compSize >> 8) & 0xff,
      (compSize >> 16) & 0xff,
      (compSize >> 24) & 0xff,
      uncompSize & 0xff,
      (uncompSize >> 8) & 0xff,
      (uncompSize >> 16) & 0xff,
      (uncompSize >> 24) & 0xff,
      nameBytes.length & 0xff,
      (nameBytes.length >> 8) & 0xff,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      localHeaderOffset & 0xff,
      (localHeaderOffset >> 8) & 0xff,
      (localHeaderOffset >> 16) & 0xff,
      (localHeaderOffset >> 24) & 0xff,
    ];
    cd.push(...nameBytes);
    centralDirEntries.push(...cd);
  }

  const cdOffset = offset;
  const cdSize = centralDirEntries.length;
  const eocd = [
    0x50,
    0x4b,
    0x05,
    0x06,
    0x00,
    0x00,
    0x00,
    0x00,
    files.length & 0xff,
    (files.length >> 8) & 0xff,
    files.length & 0xff,
    (files.length >> 8) & 0xff,
    cdSize & 0xff,
    (cdSize >> 8) & 0xff,
    (cdSize >> 16) & 0xff,
    (cdSize >> 24) & 0xff,
    cdOffset & 0xff,
    (cdOffset >> 8) & 0xff,
    (cdOffset >> 16) & 0xff,
    (cdOffset >> 24) & 0xff,
    0x00,
    0x00,
  ];

  return new Uint8Array([...localHeaders, ...centralDirEntries, ...eocd]);
}

describe("Document pipeline — detectType", () => {
  test("detects PDF by magic bytes", () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    expect(detectType(pdfBytes)).toBe("pdf");
  });

  test("detects PDF by mime type fallback", () => {
    expect(detectType(new Uint8Array([0, 0, 0, 0]), "application/pdf")).toBe("pdf");
  });

  test("detects DOCX by mime type", () => {
    const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    expect(
      detectType(
        zipBytes,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    ).toBe("docx");
  });

  test("detects UDF by mime type", () => {
    const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    expect(detectType(zipBytes, "application/x-udf")).toBe("udf");
  });

  test("detects txt by mime type", () => {
    expect(detectType(new Uint8Array([0x68, 0x69]), "text/plain")).toBe("txt");
  });

  test("returns unknown for unrecognized bytes", () => {
    expect(detectType(new Uint8Array([0xff, 0xd8, 0xff]))).toBe("unknown");
  });
});

describe("Document pipeline — extract", () => {
  test("extracts plain text", async () => {
    const text = "Hello, world!";
    const bytes = new TextEncoder().encode(text);
    const result = await extract(bytes, "txt");
    expect(result.text).toBe("Hello, world!");
    expect(result.needsOcr).toBe(false);
    expect(result.pageCount).toBe(1);
  });

  test("flags empty PDF as needing OCR", async () => {
    // Minimal PDF with no text content
    const pdfBytes = new Uint8Array([
      0x25,
      0x50,
      0x44,
      0x46,
      0x2d,
      0x31,
      0x2e,
      0x34,
      0x0a,
      ...new TextEncoder().encode("% no text here"),
    ]);
    const result = await extract(pdfBytes, "pdf");
    expect(result.needsOcr).toBe(true);
    expect(result.text).toBe("");
  });

  test("flags invalid PDF as needing OCR (pdf-parse fallback)", async () => {
    // This is not a valid PDF (no cross-reference table, no trailer)
    // pdf-parse will throw, and the fallback should flag needsOcr
    const pdfContent = `%PDF-1.4
BT
/F1 12 Tf
100 700 Td
(Hello World) Tj
ET`;
    const latin1Bytes = new Uint8Array(Buffer.from(pdfContent, "latin1"));
    const result = await extract(latin1Bytes, "pdf");
    expect(result.needsOcr).toBe(true);
  });

  test("carries UDF meta.xml through extraction", async () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Test content]]></content></template>`,
    );
    const metaXml = new TextEncoder().encode(
      `<?xml version="1.0"?><meta><property name="caseNo">2026/123</property><property name="referenceCode" value="M-42"/></meta>`,
    );
    const result = await extract(
      makeZip([
        { name: "content.xml", data: contentXml },
        { name: "meta.xml", data: metaXml },
      ]),
      "udf",
    );

    expect(result.text).toContain("Test content");
    expect(result.meta).toEqual({ caseNo: "2026/123", referenceCode: "M-42" });
    expect(result.malformed).toBe(false);
  });

  test("extracts text from DOCX fixture via mammoth", async () => {
    const file = Bun.file(
      new URL("./test-fixtures/talimat-talep-dilekcesi.docx", import.meta.url),
    );
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extract(bytes, "docx");
    expect(result.detectedType).toBe("docx");
    expect(result.needsOcr).toBe(false);
    expect(result.text.length).toBeGreaterThan(0);
  });
});

describe("Document pipeline — normalizeText", () => {
  test("normalizes whitespace", () => {
    expect(normalizeText("  hello   world  ")).toBe("hello world");
  });

  test("de-hyphenates across line breaks", () => {
    expect(normalizeText("ava-\nlanma")).toBe("avalanma");
  });

  test("collapses multiple newlines", () => {
    expect(normalizeText("line1\n\n\n\nline2")).toBe("line1\n\nline2");
  });

  test("fixes Turkish encoding artifacts", () => {
    expect(normalizeText("\u00C3\u00A7")).toBe("ç");
    expect(normalizeText("\u00C3\u00B6")).toBe("ö");
    expect(normalizeText("\u00C3\u00BC")).toBe("ü");
  });

  test("trims each line", () => {
    expect(normalizeText("  line1  \n  line2  ")).toBe("line1\nline2");
  });
});

describe("Document pipeline — computeSha256", () => {
  test("computes correct sha256", () => {
    const bytes = new TextEncoder().encode("test");
    const hash = computeSha256(bytes);
    expect(hash).toBe("9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08");
  });
});
