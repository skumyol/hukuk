import { describe, expect, test } from "bun:test";
import { bindTemplate, validateTemplate, type TemplateVariable } from "./template-render";

describe("template-render", () => {
  const variables: TemplateVariable[] = [
    { name: "matter.title", type: "string", required: true },
    { name: "party[davaci].displayName", type: "string", required: true },
    { name: "court_file.esasNo", type: "string", required: true },
    { name: "amount", type: "money", required: true },
    { name: "deadline.dueAt", type: "date", required: false },
  ];

  test("binds all variables when provided", () => {
    const body = "Dava: {{matter.title}}, Davacı: {{party[davaci].displayName}}, Esas: {{court_file.esasNo}}, Tutar: {{amount}} TL";
    const result = bindTemplate(body, variables, {
      "matter.title": "Alacak Davası",
      "party[davaci].displayName": "Ahmet Yılmaz",
      "court_file.esasNo": "2023/1234",
      "amount": "150000", // 1500.00 TL
    });

    expect(result.missing).toHaveLength(0);
    expect(result.filled).toContain("Alacak Davası");
    expect(result.filled).toContain("Ahmet Yılmaz");
    expect(result.filled).toContain("2023/1234");
    expect(result.filled).toContain("1.500,00"); // Turkish formatted
  });

  test("reports missing required variables", () => {
    const body = "Dava: {{matter.title}}, Tutar: {{amount}}";
    const result = bindTemplate(body, variables, {
      "matter.title": "Test",
    });

    expect(result.missing).toContain("amount");
  });

  test("leaves optional missing placeholders as-is", () => {
    const body = "Vade: {{deadline.dueAt}}";
    const result = bindTemplate(body, variables, {});

    expect(result.missing).toHaveLength(0); // deadline.dueAt is optional
    expect(result.filled).toContain("{{deadline.dueAt}}");
  });

  test("formats money from kuruş to TL", () => {
    const body = "Tutar: {{amount}}";
    const result = bindTemplate(body, variables, { "amount": "150000" });
    expect(result.filled).toContain("1.500,00");
  });

  test("formats dates as DD.MM.YYYY", () => {
    const body = "Tarih: {{deadline.dueAt}}";
    const result = bindTemplate(body, variables, { "deadline.dueAt": "2024-03-15" });
    expect(result.filled).toContain("15.03.2024");
  });

  test("detects AI-draftable sections", () => {
    const body = "Giriş\n<!-- AI:olaylar -->\nOlaylar burada...\n<!-- AI:hukuki_sebepler -->\nHukuki sebepler...";
    const result = bindTemplate(body, variables, {});
    expect(result.aiSections).toContain("olaylar");
    expect(result.aiSections).toContain("hukuki_sebepler");
  });

  test("validateTemplate catches undeclared placeholders", () => {
    const body = "Test {{unknown_var}}";
    const errors = validateTemplate(body, []);
    expect(errors.some((e) => e.includes("unknown_var"))).toBe(true);
  });

  test("validateTemplate catches declared but unused variables", () => {
    const body = "No placeholders here";
    const vars: TemplateVariable[] = [
      { name: "unused", type: "string", required: false },
    ];
    const errors = validateTemplate(body, vars);
    expect(errors.some((e) => e.includes("unused"))).toBe(true);
  });

  test("validateTemplate passes for valid template", () => {
    const body = "Dava: {{matter.title}}";
    const vars: TemplateVariable[] = [
      { name: "matter.title", type: "string", required: true },
    ];
    const errors = validateTemplate(body, vars);
    expect(errors).toHaveLength(0);
  });
});
