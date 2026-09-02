import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type ExportJobPayload, generateDocx, generateUdf, processExport } from "./export";

const originalPdfMode = process.env.HUKUKAI_EXPORT_PDF_MODE;

beforeEach(() => {
  process.env.HUKUKAI_EXPORT_PDF_MODE = "placeholder";
});

afterEach(() => {
  if (originalPdfMode === undefined) delete process.env.HUKUKAI_EXPORT_PDF_MODE;
  else process.env.HUKUKAI_EXPORT_PDF_MODE = originalPdfMode;
});

const sampleTemplate = {
  name: "Genel Dava Dilekçesi",
  category: "dilekçe",
  body: "Sayın Mahkeme,\n\nAşağıdaki konuda dava açmak istiyorum.\n\nDava konusu: {{dava_konusu}}\n\nSaygılarımla,\n{{avukat_ad}}",
  variables: [
    { name: "dava_konusu", type: "text", required: true },
    { name: "avukat_ad", type: "string", required: true },
  ],
};

describe("generateDocx", () => {
  test("produces a valid DOCX buffer", async () => {
    const body = "Test content line 1\nTest content line 2";
    const buffer = await generateDocx(body, { templateName: "Test", category: "dilekçe" });
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    // DOCX files start with PK (ZIP format)
    expect(buffer[0]).toBe(0x50); // 'P'
    expect(buffer[1]).toBe(0x4b); // 'K'
  });
});

describe("generateUdf", () => {
  test("produces valid UDF XML", () => {
    const body = "Dava konusu: Test davası\nAvukat: Ahmet Yılmaz";
    const buffer = generateUdf(body, { templateName: "Test Dilekçe", category: "dilekçe" });
    const xml = buffer.toString("utf-8");

    expect(xml).toContain("<?xml");
    expect(xml).toContain("<UDF>");
    expect(xml).toContain("<DocumentType>dilekçe</DocumentType>");
    expect(xml).toContain("<DocumentName>Test Dilekçe</DocumentName>");
    expect(xml).toContain("<Content>");
    expect(xml).toContain("Test davası");
    expect(xml).toContain("</UDF>");
  });

  test("escapes XML special characters", () => {
    const body = 'Test "quoted" & <tagged> content';
    const buffer = generateUdf(body, { templateName: "Test", category: "dilekçe" });
    const xml = buffer.toString("utf-8");

    expect(xml).toContain("&amp;");
    expect(xml).toContain("&lt;");
    expect(xml).toContain("&gt;");
    expect(xml).toContain("&quot;");
    expect(xml).not.toContain("<tagged>");
  });
});

describe("processExport", () => {
  test("DOCX export with all bindings", async () => {
    const payload: ExportJobPayload = {
      templateId: "test-1",
      format: "docx",
      bindings: {
        dava_konusu: "Alacak davası",
        avukat_ad: "Ahmet Yılmaz",
      },
    };

    const result = await processExport(payload, sampleTemplate);
    expect(result.format).toBe("docx");
    expect(result.filename).toContain("genel_dava_dilekçesi");
    expect(result.filename).toContain(".docx");
    expect(result.buffer[0]).toBe(0x50); // PK
  });

  test("UDF export with all bindings", async () => {
    const payload: ExportJobPayload = {
      templateId: "test-1",
      format: "udf",
      bindings: {
        dava_konusu: "Alacak davası",
        avukat_ad: "Ahmet Yılmaz",
      },
    };

    const result = await processExport(payload, sampleTemplate);
    expect(result.format).toBe("udf");
    expect(result.filename).toContain(".udf");
    const xml = result.buffer.toString("utf-8");
    expect(xml).toContain("Alacak davası");
    expect(xml).toContain("Ahmet Yılmaz");
  });

  test("throws on missing required variables", async () => {
    const payload: ExportJobPayload = {
      templateId: "test-1",
      format: "docx",
      bindings: {}, // Missing both required variables
    };

    await expect(processExport(payload, sampleTemplate)).rejects.toThrow(
      "missing required variables",
    );
  });

  test("PDF export produces a buffer (may be placeholder if no LibreOffice)", async () => {
    const payload: ExportJobPayload = {
      templateId: "test-1",
      format: "pdf",
      bindings: {
        dava_konusu: "Alacak davası",
        avukat_ad: "Ahmet Yılmaz",
      },
    };

    const result = await processExport(payload, sampleTemplate);
    expect(result.format).toBe("pdf");
    expect(result.filename).toContain(".pdf");
    expect(result.buffer.length).toBeGreaterThan(0);
  });
});
