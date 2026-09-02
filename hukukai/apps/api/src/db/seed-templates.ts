import { sql } from "drizzle-orm";
import { db } from "./index";
import { documentTemplate } from "./schema/templates";

// SPEC-014 §3 — Seed 5 MVP system templates
// All templates: tenant_id=null (system), riskLevel="high", status="lawyer_review_pending",
// isActive=false (not active until lawyer-approved per activation gate)
// Source: docs/product/dilekce-sablonlari.md — Avukat draft MVP seti

type SeedTemplate = {
  name: string;
  category: string;
  body: string;
  variables: Record<string, unknown>;
  jurisdiction: string;
  schema: Record<string, unknown>;
};

const commonSchema = {
  tone: "formal_neutral_turkish",
  legalReviewRequired: true,
  exportGates: ["required_fields", "deterministic_fields_verified", "lawyer_review_confirmed"],
};

const mvpTemplates: SeedTemplate[] = [
  {
    name: "Genel Dava Dilekçesi",
    category: "dilekce",
    jurisdiction: "HMK",
    schema: {
      ...commonSchema,
      recipientType: "court",
      sections: [
        { name: "recipient", label: "Mahkeme/Alıcı", aiDraftable: false },
        { name: "applicant_info", label: "Davacı Bilgileri", aiDraftable: false },
        { name: "defendant_info", label: "Davalı Bilgileri", aiDraftable: false },
        { name: "subject", label: "Konu", aiDraftable: false },
        {
          name: "explanations",
          label: "Açıklamalar",
          aiDraftable: true,
          instructions: "Olay özeti ve dava konusu faktler",
        },
        {
          name: "legal_grounds",
          label: "Hukuki Sebepler",
          aiDraftable: true,
          instructions: "İlgili kanun maddeleri ve hukuki dayanak",
        },
        { name: "evidence", label: "Deliller", aiDraftable: false },
        {
          name: "request",
          label: "Sonuç ve Talep",
          aiDraftable: true,
          instructions: "Talep edilen hukuki sonuç",
        },
        { name: "attachments", label: "Ekler", aiDraftable: false },
        { name: "date_signature", label: "Tarih ve İmza", aiDraftable: false },
      ],
    },
    variables: {
      items: [
        { name: "mahkeme", type: "text", required: true, description: "Mahkeme adı" },
        { name: "davaci_ad", type: "text", required: true, description: "Davacı ad soyad" },
        { name: "davaci_tc", type: "text", required: true, description: "Davacı TCKN" },
        { name: "davaci_adres", type: "text", required: true, description: "Davacı adres" },
        { name: "davali_ad", type: "text", required: true, description: "Davalı ad soyad" },
        { name: "davali_adres", type: "text", required: true, description: "Davalı adres" },
        { name: "konu", type: "text", required: true, description: "Dava konusu" },
        { name: "esas_no", type: "text", required: false, description: "Esas no (varsa)" },
        { name: "dava_degeri", type: "text", required: true, description: "Dava değeri (TL)" },
      ],
    },
    body: `{{mahkeme}}

DAVACI: {{davaci_ad}}
T.C. Kimlik No: {{davaci_tc}}
Adres: {{davaci_adres}}

DAVALI: {{davali_ad}}
Adres: {{davali_adres}}

KONU: {{konu}}

AÇIKLAMALAR:
[AI tarafından taslak önerilir — avukat düzenler]

HUKUKİ SEBEPLER:
[AI tarafından taslak önerilir — avukat düzenler]

DELİLLER:
[Delil listesi]

SONUÇ VE TALEP:
[AI tarafından taslak önerilir — avukat onayı zorunlu]

EKLER:
1. [Ek listesi]

İmza
Av. [Vekil Ad Soyad]`,
  },
  {
    name: "Cevap Dilekçesi",
    category: "dilekce",
    jurisdiction: "HMK",
    schema: {
      ...commonSchema,
      recipientType: "court",
      sections: [
        { name: "recipient", label: "Mahkeme", aiDraftable: false },
        { name: "applicant_info", label: "Davalı Bilgileri", aiDraftable: false },
        { name: "plaintiff_info", label: "Davacı Bilgileri", aiDraftable: false },
        { name: "subject", label: "Konu", aiDraftable: false },
        {
          name: "explanations",
          label: "Açıklamalar / İlk İtirazlar",
          aiDraftable: true,
          instructions: "Usuli itirazlar, savunma stratejisi",
        },
        {
          name: "legal_grounds",
          label: "Hukuki Sebepler",
          aiDraftable: true,
          instructions: "Savunmanın hukuki dayanağı",
        },
        { name: "evidence", label: "Deliller", aiDraftable: false },
        {
          name: "request",
          label: "Sonuç ve Talep",
          aiDraftable: true,
          instructions: "Reddi talebi ve hukuki sonuç",
        },
        { name: "attachments", label: "Ekler", aiDraftable: false },
        { name: "date_signature", label: "Tarih ve İmza", aiDraftable: false },
      ],
    },
    variables: {
      items: [
        { name: "mahkeme", type: "text", required: true, description: "Mahkeme adı" },
        { name: "esas_no", type: "text", required: true, description: "Esas no" },
        { name: "davali_ad", type: "text", required: true, description: "Davalı ad soyad" },
        { name: "davali_tc", type: "text", required: true, description: "Davalı TCKN" },
        { name: "davali_adres", type: "text", required: true, description: "Davalı adres" },
        { name: "davaci_ad", type: "text", required: true, description: "Davacı ad soyad" },
        { name: "konu", type: "text", required: true, description: "Cevap konusu" },
      ],
    },
    body: `{{mahkeme}}
Esas No: {{esas_no}}

DAVALI: {{davali_ad}}
T.C. Kimlik No: {{davali_tc}}
Adres: {{davali_adres}}

DAVACI: {{davaci_ad}}

KONU: {{konu}}

AÇIKLAMALAR VE İLK İTİRAZLAR:
[AI tarafından taslak önerilir — avukat düzenler]

HUKUKİ SEBEPLER:
[AI tarafından taslak önerilir — avukat düzenler]

DELİLLER:
[Delil listesi]

SONUÇ VE TALEP:
[AI tarafından taslak önerilir — avukat onayı zorunlu]

EKLER:
1. [Ek listesi]

İmza
Av. [Vekil Ad Soyad]`,
  },
  {
    name: "Bilirkişi Raporuna İtiraz Dilekçesi",
    category: "dilekce",
    jurisdiction: "HMK",
    schema: {
      ...commonSchema,
      recipientType: "court",
      sections: [
        { name: "recipient", label: "Mahkeme", aiDraftable: false },
        { name: "applicant_info", label: "İtiraz Eden Bilgileri", aiDraftable: false },
        { name: "subject", label: "Konu", aiDraftable: false },
        { name: "report_info", label: "Bilirkişi Raporu Bilgileri", aiDraftable: false },
        {
          name: "explanations",
          label: "İtiraz Gerekçeleri",
          aiDraftable: true,
          instructions: "Raporun teknik/hukuki eksiklikleri",
        },
        {
          name: "legal_grounds",
          label: "Hukuki Dayanak",
          aiDraftable: true,
          instructions: "HMK 281 ve ilgili mevzuat",
        },
        {
          name: "request",
          label: "Sonuç ve Talep",
          aiDraftable: true,
          instructions: "Yeni bilirkişi incelemesi talebi",
        },
        { name: "attachments", label: "Ekler", aiDraftable: false },
        { name: "date_signature", label: "Tarih ve İmza", aiDraftable: false },
      ],
    },
    variables: {
      items: [
        { name: "mahkeme", type: "text", required: true, description: "Mahkeme adı" },
        { name: "esas_no", type: "text", required: true, description: "Esas no" },
        {
          name: "itiraz_edan_ad",
          type: "text",
          required: true,
          description: "İtiraz eden ad soyad",
        },
        { name: "itiraz_edan_tc", type: "text", required: true, description: "İtiraz eden TCKN" },
        { name: "bilirkisi_ad", type: "text", required: true, description: "Bilirkişi ad soyad" },
        { name: "rapor_tarihi", type: "text", required: true, description: "Rapor tarihi" },
        { name: "konu", type: "text", required: true, description: "İtiraz konusu" },
      ],
    },
    body: `{{mahkeme}}
Esas No: {{esas_no}}

İTİRAZ EDEN: {{itiraz_edan_ad}}
T.C. Kimlik No: {{itiraz_edan_tc}}

KONU: {{konu}}

BİLİRKİŞİ RAPORU:
Bilirkişi: {{bilirkisi_ad}}
Rapor Tarihi: {{rapor_tarihi}}

İTİRAZ GEREKÇELERİ:
[AI tarafından taslak önerilir — avukat düzenler]

HUKUKİ DAYANAK:
[AI tarafından taslak önerilir — HMK m.281]

SONUÇ VE TALEP:
[AI tarafından taslak önerilir — avukat onayı zorunlu]

EKLER:
1. [Ek listesi]

İmza
Av. [Vekil Ad Soyad]`,
  },
  {
    name: "Hukuk İstinaf Dilekçesi",
    category: "dilekce",
    jurisdiction: "HMK",
    schema: {
      ...commonSchema,
      recipientType: "court",
      sections: [
        { name: "recipient", label: "Bölge Adliye Mahkemesi", aiDraftable: false },
        { name: "appellant_info", label: "İstinaf Eden Bilgileri", aiDraftable: false },
        { name: "respondent_info", label: "Karşı Taraf Bilgileri", aiDraftable: false },
        { name: "first_court_info", label: "İlk Derece Mahkemesi Bilgileri", aiDraftable: false },
        { name: "subject", label: "Konu", aiDraftable: false },
        {
          name: "explanations",
          label: "İstinaf Sebepleri",
          aiDraftable: true,
          instructions: "Kanun yolu sebepleri ve gerekçe",
        },
        {
          name: "legal_grounds",
          label: "Hukuki Dayanak",
          aiDraftable: true,
          instructions: "HMK m.341 ve ilgili mevzuat",
        },
        {
          name: "request",
          label: "Sonuç ve Talep",
          aiDraftable: true,
          instructions: "İstinaf talebi (bozma/değiştirme)",
        },
        { name: "attachments", label: "Ekler", aiDraftable: false },
        { name: "date_signature", label: "Tarih ve İmza", aiDraftable: false },
      ],
    },
    variables: {
      items: [
        { name: "bam", type: "text", required: true, description: "Bölge Adliye Mahkemesi adı" },
        { name: "ilk_mahkeme", type: "text", required: true, description: "İlk derece mahkemesi" },
        { name: "esas_no", type: "text", required: true, description: "İlk mahkeme esas no" },
        { name: "karar_no", type: "text", required: true, description: "İlk mahkeme karar no" },
        { name: "karar_tarihi", type: "text", required: true, description: "Karar tarihi" },
        {
          name: "istinaf_edan_ad",
          type: "text",
          required: true,
          description: "İstinaf eden ad soyad",
        },
        { name: "istinaf_edan_tc", type: "text", required: true, description: "İstinaf eden TCKN" },
        {
          name: "karsi_taraf_ad",
          type: "text",
          required: true,
          description: "Karşı taraf ad soyad",
        },
        { name: "konu", type: "text", required: true, description: "İstinaf konusu" },
      ],
    },
    body: `{{bam}}

İSTİNAF EDEN: {{istinaf_edan_ad}}
T.C. Kimlik No: {{istinaf_edan_tc}}

KARŞI TARAF: {{karsi_taraf_ad}}

İLK DERECE MAHKEMESİ: {{ilk_mahkeme}}
Esas No: {{esas_no}}
Karar No: {{karar_no}}
Karar Tarihi: {{karar_tarihi}}

KONU: {{konu}}

İSTİNAF SEBEPLERİ:
[AI tarafından taslak önerilir — avukat düzenler]

HUKUKİ DAYANAK:
[AI tarafından taslak önerilir — HMK m.341]

SONUÇ VE TALEP:
[AI tarafından taslak önerilir — avukat onayı zorunlu]

EKLER:
1. [Ek listesi]

İmza
Av. [Vekil Ad Soyad]`,
  },
  {
    name: "İşçilik Alacakları Dava Dilekçesi",
    category: "dilekce",
    jurisdiction: "HMK",
    schema: {
      ...commonSchema,
      recipientType: "court",
      sections: [
        { name: "recipient", label: "İş Mahkemesi", aiDraftable: false },
        { name: "plaintiff_info", label: "Davacı (İşçi) Bilgileri", aiDraftable: false },
        { name: "defendant_info", label: "Davalı (İşveren) Bilgileri", aiDraftable: false },
        { name: "mediation_info", label: "Arabuluculuk Bilgileri", aiDraftable: false },
        { name: "subject", label: "Konu", aiDraftable: false },
        {
          name: "explanations",
          label: "Açıklamalar",
          aiDraftable: true,
          instructions: "İş ilişkisi, alacak kalemleri, süreler",
        },
        {
          name: "legal_grounds",
          label: "Hukuki Sebepler",
          aiDraftable: true,
          instructions: "İş Kanunu, Borçlar Kanunu ilgili maddeler",
        },
        {
          name: "calculation",
          label: "Alacak Hesabı",
          aiDraftable: false,
          instructions: "Deterministik — hesap motoru veya avukat girişi",
        },
        { name: "evidence", label: "Deliller", aiDraftable: false },
        {
          name: "request",
          label: "Sonuç ve Talep",
          aiDraftable: true,
          instructions: "Alacak talebi ve hukuki sonuç",
        },
        { name: "attachments", label: "Ekler", aiDraftable: false },
        { name: "date_signature", label: "Tarih ve İmza", aiDraftable: false },
      ],
    },
    variables: {
      items: [
        { name: "mahkeme", type: "text", required: true, description: "İş Mahkemesi adı" },
        { name: "davaci_ad", type: "text", required: true, description: "Davacı (işçi) ad soyad" },
        { name: "davaci_tc", type: "text", required: true, description: "Davacı TCKN" },
        { name: "davaci_adres", type: "text", required: true, description: "Davacı adres" },
        {
          name: "davali_ad",
          type: "text",
          required: true,
          description: "Davalı (işveren) ad/ünvan",
        },
        { name: "davali_adres", type: "text", required: true, description: "Davalı adres" },
        {
          name: "arabuluculuk_tutanak",
          type: "text",
          required: true,
          description: "Arabuluculuk tutanak no/tarihi",
        },
        {
          name: "calisma_donemi",
          type: "text",
          required: true,
          description: "Çalışma dönemi (başlangıç-bitiş)",
        },
        {
          name: "alacak_tutari",
          type: "text",
          required: true,
          description: "Toplam alacak tutarı (TL)",
        },
        { name: "konu", type: "text", required: true, description: "Dava konusu" },
      ],
    },
    body: `{{mahkeme}}

DAVACI: {{davaci_ad}}
T.C. Kimlik No: {{davaci_tc}}
Adres: {{davaci_adres}}

DAVALI: {{davali_ad}}
Adres: {{davali_adres}}

KONU: {{konu}}

ARABULUCULUK:
Tutanak: {{arabuluculuk_tutanak}}

ÇALIŞMA DÖNEMİ: {{calisma_donemi}}

AÇIKLAMALAR:
[AI tarafından taslak önerilir — avukat düzenler]

HUKUKİ SEBEPLER:
[AI tarafından taslak önerilir — İş Kanunu, Borçlar Kanumu]

ALACAK HESABI:
[Belirleyici alan — hesap motoru veya avukat girişi]
Toplam: {{alacak_tutari}} TL

DELİLLER:
[Delil listesi]

SONUÇ VE TALEP:
[AI tarafından taslak önerilir — avukat onayı zorunlu]

EKLER:
1. [Ek listesi]

İmza
Av. [Vekil Ad Soyad]`,
  },
];

export async function seedTemplates() {
  for (const tpl of mvpTemplates) {
    await db
      .insert(documentTemplate)
      .values({
        tenantId: null,
        name: tpl.name,
        category: tpl.category,
        body: tpl.body,
        variables: tpl.variables,
        jurisdiction: tpl.jurisdiction,
        version: 1,
        isActive: false,
        lawyerReviewed: false,
        riskLevel: "high",
        schema: tpl.schema,
        status: "lawyer_review_pending",
      })
      .onConflictDoNothing({
        target: [documentTemplate.name],
        where: sql`${documentTemplate.tenantId} IS NULL`,
      });
  }
}

if (import.meta.main) {
  await seedTemplates();
  console.log(`Seeded ${mvpTemplates.length} MVP system templates (status: lawyer_review_pending)`);
}
