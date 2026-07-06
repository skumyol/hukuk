import { describe, expect, test } from "bun:test";
import { bindTemplate, validateTemplate, type TemplateVariable } from "../ai/template-render";

describe("bindTemplate", () => {
  const variables: TemplateVariable[] = [
    { name: "avukat_ad", type: "string", required: true },
    { name: "dava_no", type: "string", required: true },
    { name: "tutar", type: "money", required: false },
    { name: "tarih", type: "date", required: false },
  ];

  test("binds all provided variables", () => {
    const body = "Avukat: {{avukat_ad}}, Dava No: {{dava_no}}, Tutar: {{tutar}}, Tarih: {{tarih}}";
    const result = bindTemplate(body, variables, {
      avukat_ad: "Ahmet Yılmaz",
      dava_no: "2024/123",
      tutar: "150000",
      tarih: "2024-01-15",
    });
    expect(result.missing).toEqual([]);
    expect(result.filled).toContain("Ahmet Yılmaz");
    expect(result.filled).toContain("2024/123");
    expect(result.filled).toContain("1.500,00");
    expect(result.filled).toContain("15.01.2024");
  });

  test("reports missing required variables", () => {
    const body = "Avukat: {{avukat_ad}}, Dava No: {{dava_no}}";
    const result = bindTemplate(body, variables, {});
    expect(result.missing).toContain("avukat_ad");
    expect(result.missing).toContain("dava_no");
  });

  test("leaves optional missing variables as placeholders", () => {
    const body = "Tutar: {{tutar}}";
    const result = bindTemplate(body, variables, {});
    expect(result.missing).toEqual([]);
    expect(result.filled).toContain("{{tutar}}");
  });

  test("detects AI sections", () => {
    const body = "Some text\n<!-- AI:genel_dava -->\nMore text\n<!-- AI:deliller -->";
    const result = bindTemplate(body, variables, {});
    expect(result.aiSections).toContain("genel_dava");
    expect(result.aiSections).toContain("deliller");
  });
});

describe("validateTemplate", () => {
  test("passes when all variables have placeholders and vice versa", () => {
    const body = "Avukat: {{ad}}, No: {{no}}";
    const variables: TemplateVariable[] = [
      { name: "ad", type: "string", required: true },
      { name: "no", type: "string", required: true },
    ];
    expect(validateTemplate(body, variables)).toEqual([]);
  });

  test("reports undeclared placeholders", () => {
    const body = "Avukat: {{ad}}, Extra: {{ek}}";
    const variables: TemplateVariable[] = [
      { name: "ad", type: "string", required: true },
    ];
    const errors = validateTemplate(body, variables);
    expect(errors.some((e) => e.includes("ek"))).toBe(true);
  });

  test("reports declared variables without placeholders", () => {
    const body = "Avukat: {{ad}}";
    const variables: TemplateVariable[] = [
      { name: "ad", type: "string", required: true },
      { name: "no", type: "string", required: true },
    ];
    const errors = validateTemplate(body, variables);
    expect(errors.some((e) => e.includes("no"))).toBe(true);
  });
});
