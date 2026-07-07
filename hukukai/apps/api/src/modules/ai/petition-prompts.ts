// SPEC-014 §5 — 3-layer prompt architecture for petition drafting
// Layer A: Master system prompt (static, global rules)
// Layer B: Template-specific prompt (dynamic from schema + variables)
// Layer C: User-data extraction prompt (fixed, JSON extraction)
// draftPetition() orchestrates all three layers with risk-level routing.

import type { TemplateVariable } from "./template-render";

// --- Risk levels ---

export type RiskLevel = "low" | "medium" | "high";

// --- Template schema (from SPEC-014 §3, stored in document_template.schema JSONB) ---

export type TemplateSchema = {
  sections?: Array<{
    name: string;
    label: string;
    aiDraftable?: boolean;
    instructions?: string;
  }>;
  recipientType?: string;
  tone?: string;
  legalReviewRequired?: boolean;
};

// --- Layer A: Master system prompt (static) ---

export const LAYER_A_MASTER_PROMPT = `Sen bir Türk hukuk dilekçe taslak yazarısın. Aşağıdaki kurallara harfiyen uy:

1. Resmi Türkçe kullan, tarafsız ve profesyonel ton.
2. Yasa, karar numarası, tarih, delil, adres, kurum veya kişisel bilgi uydurma.
3. Eksik zorunlu bilgiler için yer tutucu kullan: [AD SOYAD], [TARİH], [ESAS NO] gibi.
4. Yüksek riskli hukuki belgeler için avukat onayı notu ekle.
5. Çıktı temiz olmalı ve DOCX/PDF'ye aktarılmaya hazır olmalı.
6. Matematiksel hesaplama yapma — faiz, harç, gider avansı, AAÜT tutarları için kullanıcı girişi veya hesap makinesi gereklidir.
7. Her hukuki iddia için kaynak belirt (dava dosyası, karar, mevzuat).
8. Çıktı formatı: JSON olarak { "sections": [{ "name": "...", "content": "..." }] }`;

// --- Layer B: Template-specific prompt (dynamic) ---

export function buildLayerBPrompt(params: {
  templateName: string;
  category: string;
  riskLevel?: RiskLevel;
  schema?: TemplateSchema;
  variables: TemplateVariable[];
}): string {
  const { templateName, category, riskLevel, schema, variables } = params;

  const lines: string[] = [
    `Şablon: ${templateName}`,
    `Kategori: ${category}`,
  ];

  if (riskLevel) {
    lines.push(`Risk seviyesi: ${riskLevel}`);
    if (riskLevel === "high") {
      lines.push("UYARI: Yüksek riskli şablon — çıktı avukat onayı olmadan kesinleştirilemez.");
    } else if (riskLevel === "medium") {
      lines.push("UYARI: Orta riskli şablon — avukat incelemesi gereklidir.");
    }
  }

  if (schema?.recipientType) {
    lines.push(`Alıcı türü: ${schema.recipientType}`);
  }

  if (schema?.tone) {
    lines.push(`Ton: ${schema.tone}`);
  }

  if (schema?.legalReviewRequired) {
    lines.push("Hukuki inceleme: ZORUNLU");
  }

  // Variable list
  if (variables.length > 0) {
    lines.push("\nDeğişkenler:");
    for (const v of variables) {
      const req = v.required ? "zorunlu" : "opsiyonel";
      const desc = v.description ? ` — ${v.description}` : "";
      lines.push(`  - {{${v.name}}} (${v.type}, ${req})${desc}`);
    }
  }

  // Section structure
  if (schema?.sections && schema.sections.length > 0) {
    lines.push("\nBölüm yapısı (sıralı):");
    for (const section of schema.sections) {
      const ai = section.aiDraftable ? " [AI]" : "";
      const instr = section.instructions ? ` — ${section.instructions}` : "";
      lines.push(`  ${section.label}${ai}${instr}`);
    }
  }

  return lines.join("\n");
}

// --- Layer C: User-data extraction prompt (fixed) ---

export const LAYER_C_EXTRACTION_PROMPT = `Aşağıdaki serbest metinden yapılandırılmış veri çıkar.

Kurallar:
1. Sadece JSON döndür, başka metin ekleme.
2. Metinde olmayan bilgileri tahmin etme veya çıkarım yapma.
3. Eksik zorunlu alanları "missing_required_fields" dizisinde listele.

Çıktı formatı:
{
  "extracted": { "variable_name": "value", ... },
  "missing_required_fields": ["variable_name", ...]
}

Değişken listesi (şablondan gelen):
{{VARIABLES_LIST}}`;

// --- Risk-level routing ---

export type PetitionRoutingDecision = {
  provider: "external_masked" | "local_only";
  requiresLawyerReview: boolean;
  reason: string;
};

export function routeByRiskLevel(
  riskLevel: RiskLevel,
  hasValidBasis: boolean,
): PetitionRoutingDecision {
  switch (riskLevel) {
    case "high":
      return {
        provider: "local_only",
        requiresLawyerReview: true,
        reason: "high risk → local/sensitive path only, lawyer review mandatory",
      };
    case "medium":
      return {
        provider: hasValidBasis ? "external_masked" : "local_only",
        requiresLawyerReview: true,
        reason: hasValidBasis
          ? "medium risk → external masked with valid basis, lawyer review mandatory"
          : "medium risk → no valid basis, local-only fallback, lawyer review mandatory",
      };
    case "low":
      return {
        provider: hasValidBasis ? "external_masked" : "local_only",
        requiresLawyerReview: false,
        reason: hasValidBasis
          ? "low risk → external masked with valid basis"
          : "low risk → no valid basis, local-only fallback",
      };
  }
}

// --- Full prompt assembly ---

export function assemblePetitionPrompt(params: {
  templateName: string;
  category: string;
  riskLevel?: RiskLevel;
  schema?: TemplateSchema;
  variables: TemplateVariable[];
  userInput: string;
}): {
  systemPrompt: string;
  userPrompt: string;
  extractionPrompt: string;
} {
  const layerB = buildLayerBPrompt({
    templateName: params.templateName,
    category: params.category,
    riskLevel: params.riskLevel,
    schema: params.schema,
    variables: params.variables,
  });

  const systemPrompt = `${LAYER_A_MASTER_PROMPT}\n\n---\n\n${layerB}`;

  const variablesList = params.variables
    .map((v) => `  - {{${v.name}}} (${v.type}, ${v.required ? "zorunlu" : "opsiyonel"})`)
    .join("\n");

  const extractionPrompt = LAYER_C_EXTRACTION_PROMPT.replace(
    "{{VARIABLES_LIST}}",
    variablesList,
  );

  const userPrompt = `Kullanıcı girişi:\n${params.userInput}\n\nBu girişten dilekçe taslağı oluştur.`;

  return { systemPrompt, userPrompt, extractionPrompt };
}
