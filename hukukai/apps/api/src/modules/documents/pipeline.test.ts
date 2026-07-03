import { describe, expect, test } from "bun:test";
import { computeSha256, detectType, extract, normalizeText } from "./pipeline";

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

  test("extracts text from PDF with Tj operators", async () => {
    const pdfContent = `%PDF-1.4
BT
/F1 12 Tf
100 700 Td
(Hello World) Tj
ET`;
    const _bytes = new TextEncoder().encode(pdfContent);
    // Need to use latin1 to preserve the %PDF header
    const latin1Bytes = new Uint8Array(Buffer.from(pdfContent, "latin1"));
    const result = await extract(latin1Bytes, "pdf");
    expect(result.text).toContain("Hello World");
    expect(result.needsOcr).toBe(false);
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
