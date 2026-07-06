# Dilekçe & Belge Şablon Kataloğu (SPEC-014)

**Status:** lawyer draft received; pending sample documents, section validation, and final lawyer approval. Developers may scaffold template metadata and tenant-private templates, but HukukAI system templates must not be marked `lawyer_reviewed=true` or seeded as authoritative defaults until reviewed and versioned.

> **Amaç:** HukukAI'nin avukatlara hazır sunacağı **sistem şablonları**nın listesi. Avukatlar bu şablonları kullanır, **değişkenleri** (taraf, esas no, tutar, tarih) dosyadan otomatik doldurur, AI ile taslak bölümleri (olaylar, hukuki sebepler) önerilir; çıktı **DOCX / PDF / `.udf`** olarak alınır ve helper ile UYAP'a gönderilebilir.
>
> İki katman: **Sistem şablonları** (HukukAI'nin sunduğu, avukat onaylı, ortak) + **Büro şablonları** (avukatın kendi özel şablonları, gizli). Avukat sistem şablonunu kopyalayıp özelleştirebilir.
>
> **Bu liste avukat tarafından doğrulanmalı** (öncelik + içerik). Avukat draft'ı MVP odağını 5 şablona daraltır; aşağıdaki geniş katalog ürün backlog'u olarak kalır.

---

## Avukat draft MVP seti

İlk üretilebilir sistem şablonu dalgası bu 5 başlıkla sınırlı tutulmalıdır:

1. Genel dava dilekçesi
2. Cevap dilekçesi
3. Bilirkişi raporuna itiraz
4. Hukuk istinaf dilekçesi
5. İcra ödeme emrine itiraz / işçilik alacağı dava dilekçesi

Boşanma, ceza şikayet, ihtiyati tedbir ve ihtarname ikinci dalgaya alınır.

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
| Delil listesi / tanık listesi dilekçesi | 🟢 | medium |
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

Örnek şablon şeması (`schema` JSONB):
```json
{
  "sections": ["recipient", "applicant_info", "subject", "explanations", "legal_grounds", "evidence", "request", "attachments", "date_signature"],
  "recipientType": "court",
  "tone": "formal_neutral_turkish",
  "legalReviewRequired": true
}
```

---

## Avukata sorular
1. 🟢 işaretli **ilk sürüm** seti doğru mu? Hangi şablonları öne/arkaya alalım?
2. Sizce **en sık** kullanılan ilk 5 dilekçe hangisi? (MVP'de bunlara odaklanırız.)
3. Her şablon için **standart bölüm yapısı** nedir? (başlık/mahkeme, taraflar, açıklamalar, deliller, hukuki sebepler, sonuç-talep…)
4. Hangi bölümler **otomatik doldurulabilir** (dosya verisinden), hangileri **AI taslağı** + avukat düzenlemesi?
5. Elinizde paylaşabileceğiniz **örnek dilekçeler** var mı? (Şablonları bunlardan türetiriz; gizli/PII içermeyen örnekler.)
6. Mahkeme/daire başlık formatı ve zorunlu ibareler (örn. e-imza, vekâlet) için standart var mı?
7. Tablolardaki **risk seviyesi** sınıflandırması doğru mu? Hangi şablonlar farklı sınıfa taşınmalı?

> Onay sonrası yalnızca avukat tarafından onaylanan şablonlar SPEC-014 `document_template` sistem şablonları olarak tohumlanır; her şablon avukat onaylı + sürümlü olur. Draft şablonlar `lawyer_reviewed=false` kalır.
