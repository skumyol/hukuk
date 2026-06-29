# Avukat Görüşme Formu — Süre Hesaplama ve Hukuki Hesaplayıcılar (SPEC-013)

**Status:** awaiting practicing-lawyer answer. Until this form is completed, SPEC-013 is a technical framework only; no deadline/calculator output should be marketed or used as lawyer-validated.

> **Amaç:** SPEC-013'te tanımlanan **süre (deadline) motoru** ve **hukuki hesaplayıcıların** (faiz, harç, gider avansı, vekâlet ücreti) doğru çalışması için gereken kuralları uygulayan bir avukattan almak. Bu hesaplamalar **deterministik kod** ile yapılacak (yapay zeka **kullanılmayacak**), çünkü kaçırılan bir süre meslekî sorumluluk doğurur. Aşağıdaki tabloları lütfen **onaylayın / düzeltin / tamamlayın**.
>
> **Not:** "Taslak değer" sütunundaki bilgiler yazılım ekibinin ön tahminidir; **bağlayıcı değildir**, lütfen mevzuata göre teyit edin.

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

Lütfen **çözümünü bildiğiniz 5–10 gerçek örnek** verin; bunlarla yazılımın doğruluğunu test edeceğiz. Örneğin:
- "X tarihinde tebliğ edilen istinaf süresinin son günü …'dir (çünkü …)."
- "Asıl alacak A TL, temerrüt tarihi …, hesap tarihi … → işlemiş faiz B TL'dir."
- "Dava değeri C TL olan bir alacak davasında başvurma + peşin harç toplam … TL'dir."

> Her senaryoda **sonuç + dayanak** önemli; yazılım sonucu birebir bu örneklerle eşleşmeli.

---

### Görüşme sonrası
Bu form doldurulduktan sonra, cevaplar SPEC-013'teki **kural tablosuna** (`legal_deadline_rule`, tarife tabloları) işlenecek ve her hesaplama **dayanak (madde) + adım adım gösterim** ile sunulacaktır.
