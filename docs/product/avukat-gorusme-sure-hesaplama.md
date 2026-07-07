# Avukat Görüşme Formu — Süre Hesaplama ve Hukuki Hesaplayıcılar (SPEC-013)

**Status:** lawyer draft received; pending official-source validation and 20-50 fixture scenarios. SPEC-013 may now be implemented as a deterministic **deadline-first v0**, but no deadline/calculator output may be marketed or used as lawyer-validated until the rule fixtures pass lawyer-approved tests.

> **Amaç:** SPEC-013'te tanımlanan **süre (deadline) motoru** ve **hukuki hesaplayıcıların** (faiz, harç, gider avansı, vekâlet ücreti) doğru çalışması için gereken kuralları uygulayan bir avukattan almak. Bu hesaplamalar **deterministik kod** ile yapılacak (yapay zeka **kullanılmayacak**), çünkü kaçırılan bir süre meslekî sorumluluk doğurur. Aşağıdaki tabloları lütfen **onaylayın / düzeltin / tamamlayın**.
>
> **Not:** "Taslak değer" sütunundaki bilgiler yazılım ekibinin ön tahminidir; **bağlayıcı değildir**, lütfen mevzuata göre teyit edin. Avukattan gelen ilk geri bildirim aşağıda "lawyer draft" olarak işlenmiştir; geliştiriciler bunu üretim onayı değil, uygulanabilir v0 kural taslağı olarak kullanmalıdır.

---

## 0. Avukat draft kararları (uygulama yönü)

Bu ürün bir "AI hukuk cevabı" ürünü gibi davranmamalıdır. Süre, faiz, harç, gider avansı ve vekalet ücreti hesapları **versiyonlu hukuk verisi + deterministik hesap motoru + avukat onayı + izlenebilir hesap gerekçesi** ile çalışır. AI yalnızca araştırma, özet ve taslak üretimi için kullanılabilir; tarih veya tutar hesabı yapmaz.

İlk uygulama dilimi **yalnızca süre motoru** olmalıdır. Faiz/harç/gider avansı/AAÜT ve dilekçe şablonları aynı mimariyi kullanacak şekilde belgelenir, ancak deadline engine v0 test edilmeden tek pakette uygulanmaz.

Geliştirici için temel kural:

```text
Hukuki sonuç elle düzenlenmez.
Hukuki varsayımlar yapılandırılmış şekilde düzenlenir.
Motor sonucu yeniden hesaplar.
Her override gerekçe, dayanak, kullanıcı, zaman ve önce/sonra sonucu ile audit edilir.
```

## 0.1 Genel süre sayım draft'ı

- Varsayılan süreler **takvim günü** olarak sayılır; **iş günü** yalnızca kanun açıkça iş günü diyorsa uygulanır.
- Gün olarak belirlenen sürelerde tebliğ/tefhim günü hesaba katılmaz; süre ertesi gün işlemeye başlar.
- Hafta/ay/yıl sürelerinde karşılık gelen gün kuralı uygulanır.
- Resmi tatiller ve hafta sonları süreye dahildir; son gün resmi tatile veya hafta sonuna denk gelirse ilk iş günü mesai sonunda biter.
- Adli tatil global pause olarak kodlanmaz. HMK, İYUK, CMK ve İİK ayrı politika alanlarıyla modellenir.
- İYUK süreleri adli yargı dilekçe/cevap/itiraz sürelerinden ayrı ele alınır. İYUK m.8 yaklaşımına göre süreler kural olarak tebliğ, yayın veya ilan tarihini izleyen günden itibaren işlemeye başlar; özel kanun istisnaları ve İYUK 10/11 süreçleri ayrıca modellenir.
- CMK istinaf/temyiz için 1 Haziran 2024 sonrası ana kural "gerekçeli kararın tebliğinden itibaren 2 hafta" yönündedir; eski dosyalar için eski kural versiyonu korunur.

---

## 1. Genel süre sayım kuralları

1. Süreler **gün** mü **iş günü** mü olarak sayılıyor? Hangi durumlarda hangisi?
2. Sürenin **başlangıcı** neye göre? (tebliğ tarihi / kararın öğrenilmesi / duruşma tarihi / tefhim) — tebliğde "tebliğ tarihi sayılmaz, ertesi gün başlar" kuralı doğru mu?
3. Sürenin **son günü** resmî tatil / hafta sonu ise ne olur? (ilk iş gününe uzar mı — HMK m.93?)
4. **Adli tatil** (genelde **20 Temmuz – 31 Ağustos**) süreleri nasıl etkiler?
   - Hangi sürelere uygulanır, hangilerine uygulanmaz?
   - Adli tatilde biten süre nasıl uzar? (örn. tatil bitiminden itibaren bir hafta — HMK m.104?)
   - Tarih aralığı her yıl sabit mi?
5. **Tebligat** süresi için bir "ek süre / mehil" eklenir mi (örn. yurt dışı tebligat)?

## 2. En kritik süreler (lütfen tabloyu doğrulayın/genişletin)

| Mevzuat | Süre türü (rule_key) | Taslak süre | Başlangıç | Sayım (gün/iş günü) | Adli tatile tabi mi? | Dayanak (madde) | Doğru mu? |
|---|---|---|---|---|---|---|---|
| HMK | Cevap dilekçesi | 2 hafta | tebliğ | gün | ? | HMK m.127 | ☐ |
| HMK | Cevaba cevap / ikinci cevap | 2 hafta | tebliğ | gün | ? | HMK m.136 | ☐ |
| HMK | İstinaf | 2 hafta | tebliğ | gün | ? | HMK m.345 | ☐ |
| HMK | Temyiz | 2 hafta | tebliğ | gün | ? | HMK m.361 | ☐ |
| HMK | Bilirkişi raporuna itiraz | 2 hafta | tebliğ | gün | ? | HMK m.281 | ☐ |
| CMK | İstinaf (ceza) | 7 gün | tefhim/tebliğ | gün | ? | CMK m.273 | ☐ |
| CMK | Temyiz (ceza) | 15 gün | tebliğ | gün | ? | CMK m.291 | ☐ |
| İYUK | İptal davası açma | 60 gün | tebliğ/ilan | gün | ? | İYUK m.7 | ☐ |
| İYUK | İstinaf | 30 gün | tebliğ | gün | ? | İYUK m.45 | ☐ |
| İİK | Ödeme emrine itiraz | 7 gün | tebliğ | gün | (icra tatili?) | İİK m.62 | ☐ |
| İİK | İtirazın iptali davası | 1 yıl | itirazın tebliği | — | ? | İİK m.67 | ☐ |
| İİK | İstihkak iddiası | 7 gün | öğrenme | gün | ? | İİK m.96 | ☐ |

> Lütfen eksik kalan, sık kullandığınız diğer süreleri de ekleyin (örn. ıslah, ön inceleme beyan, tanık listesi, karar düzeltme, ihtiyati tedbire itiraz, şikayet süreleri…).

### 2.1 Lawyer-draft v0 kural tablosu

Bu tablo **seed edilebilir taslak** olarak kullanılabilir, fakat tüm satırlar `requires_lawyer_review=true` ve `confidence_level='lawyer_draft'` ile işaretlenmelidir.

| Mevzuat | rule_key | Draft süre | Başlangıç / trigger | Tatil politikası | Dayanak | Not |
|---|---|---:|---|---|---|---|
| HMK | `cevap_dilekcesi` | 2 hafta | tebliğ | HMK adli tatil politikası | HMK m.127 | Ek süre otomatik değil; mahkeme kararı/event olmalı. |
| HMK | `cevaba_cevap` | 2 hafta | tebliğ | HMK adli tatil politikası | HMK m.136 | İkinci cevap aynı süre ailesinde. |
| HMK | `istinaf_hukuk` | 2 hafta | ilam tebliği | HMK adli tatil politikası | HMK m.345 | |
| HMK | `temyiz_hukuk` | 2 hafta | BAM kararının tebliği | HMK adli tatil politikası | HMK m.361 | |
| HMK | `bilirkisi_itiraz` | 2 hafta | rapor tebliği | HMK adli tatil politikası | HMK m.281 | |
| CMK | `istinaf_cmk_v1` | 7 gün | tefhim/tebliğ | CMK adli tatil politikası | CMK m.273 | Eski kural; `effective_to=2024-05-31`. |
| CMK | `istinaf_cmk_v2` | 2 hafta | gerekçeli karar tebliği | CMK adli tatil politikası | CMK m.273 | Yeni kural; `effective_from=2024-06-01`. |
| CMK | `temyiz_cmk_v1` | 15 gün | tebliğ | CMK adli tatil politikası | CMK m.291 | Eski kural; `effective_to=2024-05-31`. |
| CMK | `temyiz_cmk_v2` | 2 hafta | gerekçeli karar tebliği | CMK adli tatil politikası | CMK m.291 | Yeni kural; `effective_from=2024-06-01`. |
| İYUK | `iptal_davasi_idare` | 60 gün | tebliğ/ilan | İYUK çalışmaya ara verme politikası | İYUK m.7 | Özel kanun istisnaları ayrı rule olmalı. |
| İYUK | `iptal_davasi_vergi` | 30 gün | tebliğ/ilan | İYUK çalışmaya ara verme politikası | İYUK m.7 | Vergi mahkemesi ayrımı ayrı rule_key. |
| İYUK | `istinaf_iyuk` | 30 gün | tebliğ | İYUK çalışmaya ara verme politikası | İYUK m.45 | Parasal sınır/istisnai usul ayrı parametre veya rule. |
| İİK | `odeme_emrine_itiraz` | 7 gün | ödeme emri tebliği | `icra_special` | İİK m.62 | HMK adli tatil otomatik uygulanmaz. |
| İİK | `itirazin_iptali` | 1 yıl | itirazın alacaklıya tebliği/öğrenme | ayrı değerlendirme | İİK m.67 | Başlangıç event'i fixture ile netleştirilmeli. |
| İİK | `istihkak_iddia` | 7 gün | öğrenme/tutanak/tebliğ | `icra_special` | İİK m.96 | Ayrı test senaryosu şart. |

### İYUK / idari yargı özel alanları

İdari yargı hesapları için sistem dava açma süresini hesaplarken şu alanları zorunlu istemelidir:

- işlem türü
- tebliğ / yazılı bildirim tarihi
- yayın veya ilan tarihi, varsa
- dava türü: iptal davası, tam yargı davası, vergi davası vb.
- görevli mahkeme: idare mahkemesi, vergi mahkemesi, Danıştay
- özel kanunda farklı süre olup olmadığı
- zorunlu veya ihtiyari idari başvuru yapılıp yapılmadığı
- İYUK 10 veya İYUK 11 süreci bulunup bulunmadığı
- zımni ret tarihi, varsa
- yürütmenin durdurulması talebi olup olmadığı

İdari yargı şablonları filing-ready export için daha sıkı gate kullanır: tebliğ/ilan trigger'ı, özel süre kontrolü, görevli mahkeme ve idari başvuru durumu girilmeden çıktı verilmez.

## 3. İcra hukuku özel durumları (ikincil — sonra)
1. **İcra/takip tatili** diye ayrı bir kavram var mı, süreleri nasıl etkiler?
2. Takip türlerine göre (ilamlı/ilamsız) süre farkları?

---

## 4. Faiz hesaplama

1. Hangi faiz türlerini kullanıyorsunuz? (yasal faiz, **avans faizi**, **temerrüt faizi**, ticari işlerde avans…)
2. **Oranlar nereden** alınır ve **ne sıklıkla** değişir? (TCMB? Resmî Gazete? yıllık?)
3. Faiz **başlangıç tarihi** nasıl belirlenir? (temerrüt / dava / ihtar / vade)
4. **Hesap yöntemi:** basit faiz mi, dönem dönem değişen oranlar mı? Gün sayımı (365/360)?
5. **3095 sayılı Kanun** kapsamında kanuni faiz ile ticari temerrüt faizi ayrımını nasıl yapıyorsunuz?
6. Kısmi ödeme olduğunda **mahsup sırası** nedir? (önce faiz mi, masraf mı, asıl alacak mı?)

## 5. Harç hesaplama

1. Hangi harçlar gerekiyor? (**başvurma harcı**, **peşin harç**, **karar ve ilam harcı**, **nispî/maktû**…)
2. **Harçlar Tarifesi** (492 sayılı Kanun) her yıl güncelleniyor — **kaynağı** ve **güncelleme zamanı**?
3. Nispî harç oranı ve **dava değeri** ilişkisi nasıl? Asgari/azami sınır var mı?
4. Hangi dava türlerinde maktû, hangilerinde nispî harç uygulanır?

## 6. Gider avansı / masraf

1. **Gider avansı tarifesi** kalemleri neler? (tebligat, bilirkişi, keşif, tanık…)
2. Taraf/tanık sayısına göre nasıl hesaplanır? Kaynağı ve güncelleme zamanı?

## 7. Vekâlet ücreti

1. **Avukatlık Asgari Ücret Tarifesi (AAÜT)** nasıl uygulanır? (nispî/maktû)
2. Karşı vekâlet ücreti dava değerine göre nasıl hesaplanır? Kademeli oranlar?
3. Tarife her yıl güncelleniyor — **kaynağı**?

---

## 8. Veri kaynağı ve güncelleme (yazılım için kritik)

| Veri | Kaynak (resmî) | Güncelleme sıklığı | Kim güncelleyecek? |
|---|---|---|---|
| Resmî tatiller + adli tatil | ? | yıllık | ☐ |
| Yasal/avans/temerrüt faiz oranları | ? | ? | ☐ |
| Harçlar Tarifesi | ? | yıllık | ☐ |
| Gider avansı tarifesi | ? | yıllık | ☐ |
| AAÜT (vekâlet ücreti) | ? | yıllık | ☐ |

> **Soru:** Bu tarifeleri sisteme **elle mi** gireceğiz, yoksa resmî bir kaynaktan **otomatik mi** çekelim? Hangi kaynak güvenilir/erişilebilir?

---

## 9. Doğrulama senaryoları (test için)

Lütfen **çözümünü bildiğiniz 20-50 gerçek veya anonimleştirilmiş örnek** verin; bunlarla yazılımın doğruluğunu test edeceğiz. Minimum üretim kapısı 20 senaryodur. Örneğin:
- "X tarihinde tebliğ edilen istinaf süresinin son günü …'dir (çünkü …)."
- "Asıl alacak A TL, temerrüt tarihi …, hesap tarihi … → işlemiş faiz B TL'dir."
- "Dava değeri C TL olan bir alacak davasında başvurma + peşin harç toplam … TL'dir."

> Her senaryoda **sonuç + dayanak** önemli; yazılım sonucu birebir bu örneklerle eşleşmeli.

---

### Görüşme sonrası
Bu formun draft cevapları SPEC-013'teki **deadline v0 kural tablosuna** (`legal_deadline_rule`, `legal_holiday_calendar`) işlenecek ve her hesaplama **dayanak (madde) + adım adım gösterim** ile sunulacaktır. Faiz/harç/gider avansı/AAÜT tabloları aynı yapı ile belgelenir, ancak deadline v0 yeşile dönmeden tek pakette uygulanmaz.
