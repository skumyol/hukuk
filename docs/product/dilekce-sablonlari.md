# Dilekçe & Belge Şablon Kataloğu (SPEC-014)

**Status:** awaiting practicing-lawyer answer. Until this catalog is reviewed, the list is a product hypothesis; system templates must not be marked lawyer-approved or seeded as authoritative defaults.

> **Amaç:** HukukAI'nin avukatlara hazır sunacağı **sistem şablonları**nın listesi. Avukatlar bu şablonları kullanır, **değişkenleri** (taraf, esas no, tutar, tarih) dosyadan otomatik doldurur, AI ile taslak bölümleri (olaylar, hukuki sebepler) önerilir; çıktı **DOCX / PDF / `.udf`** olarak alınır ve helper ile UYAP'a gönderilebilir.
>
> İki katman: **Sistem şablonları** (HukukAI'nin sunduğu, avukat onaylı, ortak) + **Büro şablonları** (avukatın kendi özel şablonları, gizli). Avukat sistem şablonunu kopyalayıp özelleştirebilir.
>
> **Bu liste avukat tarafından doğrulanmalı** (öncelik + içerik). Aşağıda MVP için önerilen öncelik (🟢 ilk sürüm / 🟡 sonra) işaretlidir.

---

## Cevap & yanıt: "Bu araçları avukata veriyor muyuz?" — Evet
- **Hazır şablon kütüphanesi** (aşağıdaki liste) + avukatın **kendi şablonlarını** ekleyebilmesi.
- **Otomatik değişken doldurma:** `{{taraf[davaci].ad}}`, `{{dosya.esasNo}}`, `{{tutar}}` (kuruş→TL doğru biçimde), `{{tarih}}`.
- **AI destekli bölümler:** "olaylar", "hukuki sebepler", "sonuç ve talep" gibi bölümler için taslak önerisi (avukat düzenler; AI asla nihai imzalamaz; hassas veri **yerel** modelde işlenir — ADR-005).
- **Süre/hesap entegrasyonu:** dilekçe içinde faiz/harç/vekâlet hesapları SPEC-013 motoru ile (deterministik).
- **Çıktı:** DOCX, PDF ve **native `.udf`** (SPEC-005 UDF üretimi) → tek tıkla UYAP'a hazır.

---

## A. Hukuk Yargılaması (HMK)
| Şablon | Öncelik |
|---|---|
| Dava dilekçesi (genel) | 🟢 |
| Cevap dilekçesi | 🟢 |
| Cevaba cevap (replik) / ikinci cevap (düplik) | 🟡 |
| Ön inceleme beyan dilekçesi | 🟡 |
| Delil listesi / tanık listesi dilekçesi | 🟢 |
| Bilirkişi raporuna itiraz dilekçesi | 🟢 |
| Islah dilekçesi | 🟡 |
| İhtiyati tedbir talebi | 🟢 |
| Süre / mehil talebi | 🟡 |
| Dosya inceleme / suret talebi | 🟡 |

## B. Kanun Yolları
| Şablon | Öncelik |
|---|---|
| İstinaf dilekçesi (hukuk) | 🟢 |
| İstinaf cevap dilekçesi | 🟡 |
| Temyiz dilekçesi | 🟢 |
| Temyize cevap / karar düzeltme | 🟡 |

## C. İcra & İflas (İİK) — *ikincil (icra fazı)*
| Şablon | Öncelik |
|---|---|
| Takip talebi (ilamlı / ilamsız) | 🟡 |
| Ödeme emrine / icra emrine itiraz | 🟡 |
| İtirazın iptali davası dilekçesi | 🟡 |
| İstihkak dilekçesi | 🟡 |
| Haciz / satış talebi | 🟡 |

## D. İdari & Vergi (İYUK)
| Şablon | Öncelik |
|---|---|
| İptal davası dilekçesi | 🟡 |
| Tam yargı davası dilekçesi | 🟡 |
| Vergi dava dilekçesi | 🟡 |
| Yürütmenin durdurulması talebi | 🟡 |

## E. Ceza (CMK)
| Şablon | Öncelik |
|---|---|
| Şikâyet dilekçesi | 🟢 |
| Katılma (müşteki) dilekçesi | 🟡 |
| Savunma / esasa karşı beyan dilekçesi | 🟡 |
| İstinaf dilekçesi (ceza) | 🟡 |

## F. Aile
| Şablon | Öncelik |
|---|---|
| Anlaşmalı boşanma dava dilekçesi (+ protokol) | 🟢 |
| Çekişmeli boşanma dava dilekçesi | 🟢 |
| Nafaka / velayet / tedbir talebi | 🟡 |

## G. İş Hukuku
| Şablon | Öncelik |
|---|---|
| İşçilik alacakları dava dilekçesi (kıdem/ihbar/fazla mesai) | 🟢 |
| Arabuluculuk son tutanağı sonrası dava dilekçesi | 🟡 |

## H. İhtar, Sözleşme & Diğer
| Şablon | Öncelik |
|---|---|
| İhtarname (noter) | 🟢 |
| Avukatlık ücret sözleşmesi | 🟢 |
| Vekâletname talebi / azilname | 🟡 |
| Kira sözleşmesi | 🟡 |
| Hizmet / danışmanlık sözleşmesi | 🟡 |

---

## Avukata sorular
1. 🟢 işaretli **ilk sürüm** seti doğru mu? Hangi şablonları öne/arkaya alalım?
2. Sizce **en sık** kullanılan ilk 5 dilekçe hangisi? (MVP'de bunlara odaklanırız.)
3. Her şablon için **standart bölüm yapısı** nedir? (başlık/mahkeme, taraflar, açıklamalar, deliller, hukuki sebepler, sonuç-talep…)
4. Hangi bölümler **otomatik doldurulabilir** (dosya verisinden), hangileri **AI taslağı** + avukat düzenlemesi?
5. Elinizde paylaşabileceğiniz **örnek dilekçeler** var mı? (Şablonları bunlardan türetiriz; gizli/PII içermeyen örnekler.)
6. Mahkeme/daire başlık formatı ve zorunlu ibareler (örn. e-imza, vekâlet) için standart var mı?

> Onay sonrası bu liste SPEC-014 `document_template` sistem şablonları olarak tohumlanır; her şablon avukat onaylı + sürümlü olur.
