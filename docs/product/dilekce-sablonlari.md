# Dilekçe & Belge Şablon Kataloğu (SPEC-014)

**Status:** Turkish-lawyer MVP/risk and activation answers received. Risk classification, MVP split, heading presets, required/warning fields, AI boundaries, validator gates, private-template treatment, UYAP format expectations, and review metadata requirements are approved for implementation. DB migration implemented (migration 0007): `template_risk_level` + `template_status` pgEnums, `riskLevel`/`schema`/`status`/`reviewingLawyer`/`reviewedAt` columns on `document_template`, domain types, contracts + Zod, CRUD wiring, RLS policy. 5 MVP system templates seeded as `lawyer_review_pending` with `isActive:false`. System templates remain `lawyer_review_pending` until sample outputs are reviewed; they may become `lawyer_reviewed` after legal content/field/risk approval, and `active` only after 3-5 anonymized samples per MVP template, validator tests, UYAP/export tests, and versioned reviewer metadata are complete.

> **Amaç:** HukukAI'nin avukatlara hazır sunacağı **sistem şablonları**nın listesi. Avukatlar bu şablonları kullanır, **değişkenleri** (taraf, esas no, tutar, tarih) dosyadan otomatik doldurur, AI ile taslak bölümleri (olaylar, hukuki sebepler) önerilir; çıktı **DOCX / PDF / `.udf`** olarak alınır ve helper ile UYAP'a gönderilebilir.
>
> İki katman: **Sistem şablonları** (HukukAI'nin sunduğu, avukat onaylı, ortak) + **Büro şablonları** (avukatın kendi özel şablonları, gizli). Avukat sistem şablonunu kopyalayıp özelleştirebilir.
>
> **Bu liste avukat tarafından doğrulanmalı** (öncelik + içerik). Avukat draft'ı MVP odağını 5 şablona daraltır; aşağıdaki geniş katalog ürün backlog'u olarak kalır.

---

## Avukat draft MVP seti

İlk üretilebilir sistem şablonu dalgası litigation-focused olacaktır:

1. Genel dava dilekçesi
2. Cevap dilekçesi
3. Bilirkişi raporuna itiraz
4. Hukuk istinaf dilekçesi
5. İşçilik alacakları dava dilekçesi

**Ödeme emrine itiraz** bu MVP maddesiyle birleştirilmemelidir. İcra ödeme emrine itiraz kısa, deadline-sensitive, checkbox/guided-form yapısına daha uygundur; icra-heavy pilot hedeflenirse işçilik alacağı yerine beşinci template olarak alınabilir.

Boşanma, ceza şikayet, ihtiyati tedbir, ihtarname ve icra quick-form akışları ikinci dalgaya alınır.

## AI ve deterministik alan sınırı

Şablon motoru alanları üç sınıfta tutar:

- **Deterministik alanlar:** mahkeme adı, taraf bilgileri, esas no / karar no, tebliğ tarihi, süre son günü, dava değeri, harç/masraf/vekalet hesabı, ekler listesi. Bunlar dosya verisi veya SPEC-013 motorundan gelir.
- **AI taslak alanları:** olay özeti, açıklamalar, hukuki değerlendirme taslağı, sonuç-talep alternatifleri. Bunlar öneridir; avukat düzenlemeden nihai belge olmaz.
- **Avukat onayı zorunlu alanlar:** talep miktarı, kesin hukuki sonuç, süre son günü, imza ve beyanın nihai hali.

AI hiçbir zaman deterministik alanları hesaplamaz ve hiçbir belgeyi filing-ready/nihai kabul etmez. Hassas veri içeren AI taslakları ADR-005 provider-routing kurallarına tabidir.

---

## Cevap & yanıt: "Bu araçları avukata veriyor muyuz?" — Evet
- **Hazır şablon kütüphanesi** (aşağıdaki liste) + avukatın **kendi şablonlarını** ekleyebilmesi.
- **Otomatik değişken doldurma:** `{{taraf[davaci].ad}}`, `{{dosya.esasNo}}`, `{{tutar}}` (kuruş→TL doğru biçimde), `{{tarih}}`.
- **AI destekli bölümler:** "olaylar", "hukuki sebepler", "sonuç ve talep" gibi bölümler için taslak önerisi (avukat düzenler; AI asla nihai imzalamaz; hassas veri **yerel** modelde işlenir — ADR-005).
- **Süre/hesap entegrasyonu:** dilekçe içinde faiz/harç/vekâlet hesapları SPEC-013 motoru ile (deterministik).
- **Çıktı:** DOCX, PDF ve **native `.udf`** (SPEC-005 UDF üretimi) → tek tıkla UYAP'a hazır.

---

## A. Hukuk Yargılaması (HMK)
| Şablon | Öncelik | Risk |
|---|---|---|
| Dava dilekçesi (genel) | 🟢 | high |
| Cevap dilekçesi | 🟢 | high |
| Cevaba cevap (replik) / ikinci cevap (düplik) | 🟡 | high |
| Ön inceleme beyan dilekçesi | 🟡 | medium |
| Delil listesi / tanık listesi dilekçesi | 🟢 | high |
| Bilirkişi raporuna itiraz dilekçesi | 🟢 | high |
| Islah dilekçesi | 🟡 | high |
| İhtiyati tedbir talebi | 🟢 | high |
| Süre / mehil talebi | 🟡 | medium |
| Dosya inceleme / suret talebi | 🟡 | low |

## B. Kanun Yolları
| Şablon | Öncelik | Risk |
|---|---|---|
| İstinaf dilekçesi (hukuk) | 🟢 | high |
| İstinaf cevap dilekçesi | 🟡 | high |
| Temyiz dilekçesi | 🟢 | high |
| Temyize cevap / karar düzeltme | 🟡 | high |

## C. İcra & İflas (İİK) — *ikincil (icra fazı)*
| Şablon | Öncelik | Risk |
|---|---|---|
| Takip talebi (ilamlı / ilamsız) | 🟡 | high |
| Ödeme emrine / icra emrine itiraz | 🟡 | high |
| İtirazın iptali davası dilekçesi | 🟡 | high |
| İstihkak dilekçesi | 🟡 | high |
| Haciz / satış talebi | 🟡 | high |

## D. İdari & Vergi (İYUK)
| Şablon | Öncelik | Risk |
|---|---|---|
| İptal davası dilekçesi | 🟡 | high |
| Tam yargı davası dilekçesi | 🟡 | high |
| Vergi dava dilekçesi | 🟡 | high |
| Yürütmenin durdurulması talebi | 🟡 | high |

## E. Ceza (CMK)
| Şablon | Öncelik | Risk |
|---|---|---|
| Şikâyet dilekçesi | 🟢 | high |
| Katılma (müşteki) dilekçesi | 🟡 | high |
| Savunma / esasa karşı beyan dilekçesi | 🟡 | high |
| İstinaf dilekçesi (ceza) | 🟡 | high |

## F. Aile
| Şablon | Öncelik | Risk |
|---|---|---|
| Anlaşmalı boşanma dava dilekçesi (+ protokol) | 🟢 | high |
| Çekişmeli boşanma dava dilekçesi | 🟢 | high |
| Nafaka / velayet / tedbir talebi | 🟡 | high |

## G. İş Hukuku
| Şablon | Öncelik | Risk |
|---|---|---|
| İşçilik alacakları dava dilekçesi (kıdem/ihbar/fazla mesai) | 🟢 | high |
| Arabuluculuk son tutanağı sonrası dava dilekçesi | 🟡 | high |

## H. İhtar, Sözleşme & Diğer
| Şablon | Öncelik | Risk |
|---|---|---|
| İhtarname (noter) | 🟢 | medium |
| Avukatlık ücret sözleşmesi | 🟢 | medium |
| Vekâletname talebi / azilname | 🟡 | medium |
| Kira sözleşmesi | 🟡 | medium |
| Hizmet / danışmanlık sözleşmesi | 🟡 | medium |

---

## Risk Sınıflandırması

Her şablon bir `riskLevel` taşır (`low` | `medium` | `high`). Risk seviyesi AI yönlendirmesini ve export kapılarını belirler:

- **low** — Basit idari dilekçeler (genel dilekçe, belediye, okul, izin, abonelik iptali). Hukuki hak kaybı riski yok; AI taslağı external masked routing ile yapılabilir.
- **medium** — Yarı resmi belgeler (ihtarname, sözleşme, vekaletname, iş başvuru). Hukuki sonuçları vardır ama mahkeme dosyası değil; AI taslağı + avukat onayı zorunlu.
- **high** — Mahkeme dosyaları ve yargılama (dava dilekçesi, istinaf, temyiz, boşanma, ceza, icra). Hukuki hak kaybı riski var; AI taslağı yalnızca local/sensitive path ile; avukat onayı export öncesi zorunlu.

Yukarıdaki tablolarda her şablon için önerilen risk seviyesi belirtilmiştir. Avukat onayı sırasında bu sınıflandırma gözden geçirilmelidir.

MVP için tüm sistem şablonları `high` risk kabul edilir:

| Template | Risk | Gerekçe |
|---|---:|---|
| Genel dava dilekçesi | high | Talep, delil, görev/yetki, harç ve hukuki sonuç riski taşır. |
| Cevap dilekçesi | high | İlk itirazlar, savunma stratejisi ve usuli hak kaybı riski taşır. |
| Bilirkişi raporuna itiraz | high | HMK 281 süre ve teknik/hukuki itiraz riski taşır. |
| Hukuk istinaf dilekçesi | high | Kanun yolu süresi, kesinlik/istinaf edilebilirlik ve harç/gider riski taşır. |
| İşçilik alacakları dava dilekçesi | high | Zorunlu arabuluculuk, hesaplama, zamanaşımı ve alacak kalemi riski taşır. |
| Ödeme emrine itiraz | high | Yedi günlük süre ve yanlış/eksik itirazın icra sonucu riski taşır. |

`Delil listesi / tanık listesi` aktif mahkeme dosyasına, süreye veya delil ikamesi hak kaybına bağlıysa `high` risk olarak ele alınır; bağımsız/idari amaçlı taslaklarda daha düşük risk değerlendirilebilir.

Turkish-lawyer answers approve this implementation posture:

- MVP is dava/yargılama-focused.
- All active-file MVP templates are `high` risk.
- `Delil listesi / tanık listesi` is `high` risk when tied to an active court file.
- `Ödeme emrine itiraz` is a guided icra form, not a full AI petition.
- High-risk templates default to local/sensitive processing; external AI is not the default.

---

## Prompt Mimarisi (3 Katman)

Şablon tabanlı dilekçe üretimi 3 katmanlı prompt mimarisi kullanır (SPEC-014 §5):

### Katman A — Master system prompt (statik)
Tüm şablonlar için ortak kurallar:
- Resmi Türkçe, nötr ton.
- Kanun, dava no, tarih, delil, adres, kurum veya kişisel bilgi uydurma.
- Eksik zorunlu bilgiler için yer tutucu kullan (`[AD SOYAD]`, `[TARİH]`).
- High-risk belgeler için avukat kontrol uyarısı ekle.
- Çıktı DOCX/PDF'e hazır, temiz metin olmalı.

### Katman B — Şabona özel prompt (dinamik)
Şablonun `schema` + `variables` alanlarından üretilir:
- Şablon adı, kategori, kurum türü, risk seviyesi.
- Zorunlu alanlar ve tipleri.
- Sıralı bölüm yapısı (`schema.sections`).
- Ton ve avukat onayı gereksinimi.
- Bölüm bazında taslak talimatları.

### Katman C — Kullanıcı verisi çıkarma promptu (sabit)
Serbest metinden yapısal JSON çıkarır:
- Yalnızca JSON döndürür; eksik bilgiyi tamamlamaz.
- Çıkarılan alanları şablon değişken adlarına eşler.
- `missing_required_fields` dizisi raporlar.

### Katman D — Deterministik doğrulayıcı / legal safety checker
Bu katman AI prompt'u değildir; export öncesi deterministik validation çalıştırır:

- Zorunlu alanlar dolu mu?
- Mahkeme/daire/icra dairesi tipi template kategorisiyle uyumlu mu?
- Süre alanı varsa SPEC-013 sonucu mu?
- Talep miktarı avukat girişi veya hesap motoru sonucu mu; AI metninden mi geliyor?
- Uydurma kanun maddesi, karar numarası, tarih, taraf veya ek var mı?
- High-risk uyarısı ve avukat onayı tamamlandı mı?
- Üretilen metin yapılandırılmış veriyle çelişiyor mu?

Örnek şablon şeması (`schema` JSONB):
```json
{
  "sections": ["recipient", "applicant_info", "subject", "explanations", "legal_grounds", "evidence", "request", "attachments", "date_signature"],
  "recipientType": "court",
  "tone": "formal_neutral_turkish",
  "legalReviewRequired": true,
  "exportGates": ["required_fields", "deterministic_fields_verified", "lawyer_review_confirmed"]
}
```

---

## Sistem şablonu aktivasyon kapısı

Hiçbir HukukAI sistem şablonu aşağıdaki koşullar sağlanmadan `active` olamaz:

1. `schema` eksiksizdir.
2. Zorunlu değişkenler `variables` içinde map edilmiştir.
3. Deterministik alanlar AI alanlarından ayrılmıştır.
4. Export gate'leri tanımlanmıştır.
5. Her MVP şablonu için 3-5 anonim sample output incelenmiştir.
6. Validator testleri, UYAP format testi ve export gate testleri tamamlanmıştır.
7. `version`, `reviewing_lawyer`, `reviewed_at` ve kaynak notları kaydedilmiştir.
8. `reviewing_lawyer` metadata'sında avukat adı, baro sicil no veya kurum içi ID, review tarihi, şablon versiyonu, inceleme kapsamı, hukuki kaynaklar, değişiklik notu, onaylanan AI-draftable sections, onaylanan never-AI fields, export gate onayı ve varsa çekince notu bulunur.
9. `riskLevel` ve AI routing policy onaylanmıştır.

Önerilen şablon statüleri:

```ts
type TemplateStatus =
  | "draft_internal"
  | "lawyer_review_pending"
  | "lawyer_reviewed"
  | "active"
  | "deprecated"
  | "archived";
```

---

## Avukata sorular
Yanıtlandı:

1. MVP dava/yargılama odaklı olmalı; icra ayrı akış.
2. İlk 5: genel dava, cevap, bilirkişi raporuna itiraz, hukuk istinaf, işçilik alacağı.
3. Aktif dosyaya bağlı MVP şablonları `high` risk.
4. Usuli itirazlar, bilirkişi itiraz türleri, istinaf export gate'leri, işçilik arabuluculuk kontrolleri ve ödeme emri guided-form yaklaşımı onaylandı.
5. Mahkeme/daire başlıkları sabit preset'lerden seçilmeli.
6. `lawyer_reviewed` ve `active` ayrı statüler olmalı.
7. Export öncesi deterministik validator zorunlu.
8. Büro özel şablonları HukukAI lawyer-reviewed sayılmaz; yine risk/export/audit gate'lerine tabidir.
9. UYAP çıktısı sade resmi dilekçe formatında olmalı; UDF ayrıca UYAP Editör ve e-imza/m-imza akışıyla test edilmelidir.

Kalan materyal istekleri:

1. İlk 5 template için gerçek 3-5 anonim örnek çıktı dosyası. **Kısmen karşılandı:** Türk avukatlık web sitelerinden 8 gerçek dilekçe örneği toplandı (`hukukai_sablon_ornekleri/`). Yapısal section şemaları, değişkenler ve şablon gövdeleri çıkarıldı (`packages/contracts/src/template-seeds/` — 5 JSON fixture + index). Genel dava dilekçesi için hâlâ gerçek örnek yok (iki kaynak da SEO makalesiydi). Avukat kendi anonim örneklerini sağlamalıdır.
2. Her örnek/template için gerçek reviewing lawyer metadata değerleri: avukat adı, baro sicil no veya kurum içi ID, review tarihi, version, onay kapsamı, hukuki kaynaklar, değişiklik notu, onaylanan AI-draftable sections, onaylanan never-AI fields, export gate onayı ve varsa çekince.
3. UYAP filing screenshots veya format doğrulama çıktıları varsa.

> Onay sonrası yalnızca avukat tarafından onaylanan şablonlar SPEC-014 `document_template` sistem şablonları olarak tohumlanır; her şablon avukat onaylı + sürümlü olur. Draft şablonlar `lawyer_reviewed=false` kalır.

---

## Competitor Research — dilekcehane.com

**Tarih:** 2026-07-06
**Yöntem:** Sitemap analizi + JS bundle dependency map + manuel sayfa incelemesi
**Sonuç:** Standalone crawler gerekli değil — mevcut katalog daha zengin.

### dilekcehane.com profil

dilekcehane.com, React/Vite/Lovable + Supabase tabanlı bir B2C SPA'dır. Hedef kitlesi bireysel kullanıcılar (tüketici), avukatlar değil. ~28 şablon `/dilekceler/*` URL'lerinde mevcut; JS bundle'larında ~35 bileşen adı tespit edildi.

### dilekcehane.com şablonları (HukukAI'da olmayan)

**Tüketici/idari (B2C — HukukAI kapsamı dışında):**
- İstifa dilekçesi, izin dilekçesi, hafta sonu çalışma izni, iş başvuru dilekçesi
- Okul dilekçesi, devamsızlık dilekçesi, öğretmen şikayet dilekçesi
- CIMER şikayet dilekçesi, SGK dilekçesi, hizmet birleştirme dilekçesi
- Vize dilekçesi, vize sponsor dilekçesi
- Resmi kurum dilekçesi, belediye dilekçesi, genel amaçlı dilekçe, İngilizce dilekçe

**Hukuki yakınlık (HukukAI kataloğuna eklenebilir):**
- Veraset ilamı dilekçesi — miras hukuku (yeni alt kategori)
- Reddi miras dilekçesi — miras hukuku (yeni alt kategori)
- Kira tespit davası dilekçesi — HMK mülkiyet uyuşmazlığı (Kategori A'ya eklenebilir)
- Emlak rayiç bedel itiraz dilekçesi — vergi/idari itiraz (Kategori D)
- Araç rayiç bedel itiraz dilekçesi — vergi/idari itiraz (Kategori D)
- Mal beyanı dilekçesi — İİK (Kategori C'ye eklenebilir)
- Tek taraflı boşanma dilekçesi — aile hukuku (Kategori F'e eklenebilir)
- Genç girişimci istisnası dilekçesi — vergi (düşük öncelik)

### HukukAI şablonları (dilekcehane.com'da olmayan)

**Avukat odaklı litigation (HukukAI'nin rekabet avantajı):**
- Cevap dilekçesi, cevaba cevap (replik/düplik), ön inceleme beyanı
- Delil/tanık listesi, bilirkişi raporuna itiraz, islah
- İhtiyati tedbir, süre/mehil talebi, dosya inceleme/suret talebi
- İstinaf cevap, temyiz, temyize cevap/karar düzeltme
- Takip talebi, ödeme emrine itiraz, itirazın iptali davası, haciz/satış talebi
- İptal davası, tam yargı davası, yürütmenin durdurulması
- Katılma (müşteki), savunma/esasa karşı beyan, istinaf (ceza)
- İşçilik alacakları dava, arabuluculuk sonrası dava
- İhtarname, avukatlık ücret sözleşmesi, vekâletname/azilname, hizmet/danışmanlık sözleşmesi

### Örtüşen şablonlar

Dava dilekçesi (genel) ↔ Mahkeme dilekçesi, istinaf, istihkak, icra, vergi, anlaşmalı/çekişmeli boşanma, nafaka, şikâyet (ceza), kira

### Stratejik değerlendirme

dilekcehane.com B2C'ye odaklanmıştır (istifa, izin, okul, CIMER, vize). HukukAI B2B avukat platformudur. Örtüşme aile hukuku ve temel mahkeme dilekçeleri ile sınırlıdır. HukukAI'nin legal-specific derinliği (risk seviyeleri, AI taslak mimarisi, UDF export, SPEC-014 uyumu) rekabet avantajıdır. Tüketici şablonları `plan.md` kapsamı dışındadır.

Standalone crawler gerekli değildir — mevcut `dilekce-sablonlari.md` katalogu daha zengin bir legal-specific taksonomiye sahiptir. İkinci dalga için miras hukuku (veraset ilamı, reddi miras) ve kira tespit davası değerlendirilebilir.

---

## Template Seed Çıkarımı

**Tarih:** 2026-07-06
**Kaynak:** `hukukai_sablon_ornekleri/` (Türk avukatlık web sitelerinden toplanan gerçek dilekçe örnekleri)
**Çıktı:** `packages/contracts/src/template-seeds/` (5 JSON fixture + index + source analysis)

### Özet

| Şablon | Değişken | Section | Kaynak Örnek | Doğrulanan Section |
|---|---|---|---|---|
| Genel Dava Dilekçesi | 19 | 11 | 0 | 0/11 |
| Cevap Dilekçesi | 17 | 11 | 3 | 7/11 |
| Bilirkişi Raporuna İtiraz | 14 | 13 | 1 | 6/13 |
| Hukuk İstinaf Dilekçesi | 20 | 14 | 2 | 5/14 |
| İşçilik Alacakları Dava Dilekçesi | 24 | 13 | 2 | 8/13 |

Her JSON fixture şunları içerir:
- `schema` — SPEC-014 §3 yapısı: `sections[]`, `sectionDetails[]` (aiDraftable + instructions), `recipientType`, `tone`, `legalReviewRequired`, `exportGates[]`
- `variables` — typed list: `name`, `type`, `required`, `classification` (deterministic/ai_draft/lawyer_confirm), `description`
- `body` — `{{placeholder}}` syntax + `<!-- AI:section_name -->` markers (`template-render.ts` ile uyumlu)
- `sourceAnalysis` — hangi section'lar gerçek örneklerle doğrulandı
- `riskLevel: "high"`, `status: "draft_internal"`

**Eksik:** Genel dava dilekçesi için gerçek örnek bulunamadı (iki kaynak da SEO makalesiydi). Avukat kendi anonim örneğini sağlamalıdır.
