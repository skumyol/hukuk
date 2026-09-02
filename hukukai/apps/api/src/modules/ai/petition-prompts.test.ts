import { describe, expect, test } from "bun:test";
import {
  assemblePetitionPrompt,
  buildLayerBPrompt,
  LAYER_A_MASTER_PROMPT,
  LAYER_C_EXTRACTION_PROMPT,
  routeByRiskLevel,
  type TemplateSchema,
} from "./petition-prompts";
import type { TemplateVariable } from "./template-render";

const sampleVariables: TemplateVariable[] = [
  { name: "avukat_ad", type: "string", required: true, description: "Avukat adı soyadı" },
  { name: "dava_konusu", type: "text", required: true },
  { name: "tutar", type: "money", required: false },
];

const sampleSchema: TemplateSchema = {
  sections: [
    { name: "baslik", label: "Dilekçe Başlığı", aiDraftable: false },
    {
      name: "olaylar",
      label: "Olayların Anlatımı",
      aiDraftable: true,
      instructions: "Kronolojik sıra",
    },
    { name: "hukuki_sebepler", label: "Hukuki Sebepler", aiDraftable: true },
    { name: "netice", label: "Netice-i Talep", aiDraftable: false },
  ],
  recipientType: "Mahkeme",
  tone: "formal",
  legalReviewRequired: true,
};

describe("LAYER_A_MASTER_PROMPT", () => {
  test("contains core petition drafting rules", () => {
    expect(LAYER_A_MASTER_PROMPT).toContain("Resmi Türkçe");
    expect(LAYER_A_MASTER_PROMPT).toContain("uydurma");
    expect(LAYER_A_MASTER_PROMPT).toContain("yer tutucu");
    expect(LAYER_A_MASTER_PROMPT).toContain("DOCX/PDF");
    expect(LAYER_A_MASTER_PROMPT).toContain("Matematiksel hesaplama yapma");
  });
});

describe("buildLayerBPrompt", () => {
  test("includes template name and category", () => {
    const prompt = buildLayerBPrompt({
      templateName: "Genel Dava Dilekçesi",
      category: "dilekçe",
      variables: sampleVariables,
    });
    expect(prompt).toContain("Genel Dava Dilekçesi");
    expect(prompt).toContain("dilekçe");
  });

  test("includes risk level warnings", () => {
    const high = buildLayerBPrompt({
      templateName: "Test",
      category: "dilekçe",
      riskLevel: "high",
      variables: [],
    });
    expect(high).toContain("Yüksek riskli");
    expect(high).toContain("avukat onayı");

    const medium = buildLayerBPrompt({
      templateName: "Test",
      category: "dilekçe",
      riskLevel: "medium",
      variables: [],
    });
    expect(medium).toContain("Orta riskli");
  });

  test("includes schema sections in order", () => {
    const prompt = buildLayerBPrompt({
      templateName: "Test",
      category: "dilekçe",
      schema: sampleSchema,
      variables: sampleVariables,
    });
    expect(prompt).toContain("Dilekçe Başlığı");
    expect(prompt).toContain("Olayların Anlatımı");
    expect(prompt).toContain("[AI]");
    expect(prompt).toContain("Kronolojik sıra");
  });

  test("includes variables with type and required status", () => {
    const prompt = buildLayerBPrompt({
      templateName: "Test",
      category: "dilekçe",
      variables: sampleVariables,
    });
    expect(prompt).toContain("{{avukat_ad}}");
    expect(prompt).toContain("zorunlu");
    expect(prompt).toContain("opsiyonel");
    expect(prompt).toContain("Avukat adı soyadı");
  });
});

describe("LAYER_C_EXTRACTION_PROMPT", () => {
  test("contains JSON extraction instructions", () => {
    expect(LAYER_C_EXTRACTION_PROMPT).toContain("JSON");
    expect(LAYER_C_EXTRACTION_PROMPT).toContain("missing_required_fields");
    expect(LAYER_C_EXTRACTION_PROMPT).toContain("{{VARIABLES_LIST}}");
  });
});

describe("routeByRiskLevel", () => {
  test("high risk → local only, lawyer review required", () => {
    const decision = routeByRiskLevel("high", true);
    expect(decision.provider).toBe("local_only");
    expect(decision.requiresLawyerReview).toBe(true);
  });

  test("medium risk with basis → external masked, lawyer review required", () => {
    const decision = routeByRiskLevel("medium", true);
    expect(decision.provider).toBe("external_masked");
    expect(decision.requiresLawyerReview).toBe(true);
  });

  test("medium risk without basis → local only, lawyer review required", () => {
    const decision = routeByRiskLevel("medium", false);
    expect(decision.provider).toBe("local_only");
    expect(decision.requiresLawyerReview).toBe(true);
  });

  test("low risk with basis → external masked, no lawyer review required", () => {
    const decision = routeByRiskLevel("low", true);
    expect(decision.provider).toBe("external_masked");
    expect(decision.requiresLawyerReview).toBe(false);
  });

  test("low risk without basis → local only fallback", () => {
    const decision = routeByRiskLevel("low", false);
    expect(decision.provider).toBe("local_only");
    expect(decision.requiresLawyerReview).toBe(false);
  });
});

describe("assemblePetitionPrompt", () => {
  test("combines Layer A + Layer B in system prompt", () => {
    const { systemPrompt, userPrompt, extractionPrompt } = assemblePetitionPrompt({
      templateName: "Genel Dava Dilekçesi",
      category: "dilekçe",
      riskLevel: "medium",
      schema: sampleSchema,
      variables: sampleVariables,
      userInput: "Müvekkil Ahmet Yılmaz aleyhine alacak davası açmak istiyorum.",
    });

    expect(systemPrompt).toContain("Türk hukuk dilekçe taslak yazarısın");
    expect(systemPrompt).toContain("Genel Dava Dilekçesi");
    expect(systemPrompt).toContain("Orta riskli");

    expect(userPrompt).toContain("Ahmet Yılmaz");
    expect(userPrompt).toContain("dilekçe taslağı oluştur");

    expect(extractionPrompt).toContain("JSON");
    expect(extractionPrompt).toContain("{{avukat_ad}}");
    expect(extractionPrompt).toContain("missing_required_fields");
  });
});
