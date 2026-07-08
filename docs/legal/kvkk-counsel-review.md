# HukukAI KVKK Processing / Transfer-Basis Taxonomy

## Hukuki Değerlendirme ve Revizyon Önerileri

**Tarih:** 7 Temmuz 2026
**Konu:** KVKK işleme/aktarım dayanakları, aydınlatma metni, açık rıza metinleri ve VERBİS uygulanabilirliği hakkında hukuki değerlendirme

---

## 1. Yönetici Özeti

Mevcut teknik yaklaşım — özel veriler için basis gate, masking gateway, provider registry, audit trail ve local fallback — hukuki uyum açısından doğru yöndedir. Ancak mevcut taxonomy **bu haliyle imzalanabilir değildir**. Özellikle üç alanda revizyon gerekir:

1. **"Public legal data = KVKK dışı" kabulü daraltılmalıdır.** Mevzuat metinleri KVKK kapsamında değildir; ancak mahkeme kararları, içtihatlar veya UYAP çıktıları içinde kimliği belirli/belirlenebilir kişilere ait veri varsa bunlar hâlâ kişisel veri olabilir. Bir verinin KVKK dışı sayılabilmesi için gerçekten anonim hale getirilmiş olması gerekir; anonimlik, başka verilerle eşleştirilse dahi kimliği belirli/belirlenebilir kişiyle ilişkilendirilemeyecek seviyede olmalıdır.

2. **Yurt dışı aktarım için "explicit consent" ana model olmamalıdır.** 2024 değişikliklerinden sonra KVKK m.9 kademeli bir rejim getirmiştir: önce yeterlilik kararı, yoksa uygun güvenceler, bunlar yoksa yalnızca arızi/istisnai aktarım halleri. Kurum sayfasında yeterli korumanın bulunduğu ülkeler için henüz belirleme yapılmadığı belirtilmektedir; bu nedenle AB/Fransa/Almanya/Finlandiya otomatik olarak "adequate" kabul edilmemelidir.

3. **HukukAI'ın rolü netleştirilmelidir.** Müvekkil dosyaları bakımından ana veri sorumlusu kural olarak hukuk bürosudur. HukukAI, hukuk bürosunun talimatlarıyla SaaS/AI/OCR/hosting hizmeti veriyorsa çoğu senaryoda **veri işleyen** veya alt veri işleyen koordinatörü pozisyonundadır. HukukAI kendi kullanıcı hesapları, faturalama, ürün güvenliği, loglar ve pazarlama için ayrıca veri sorumlusu olabilir.

---

## 2. Rol Modeli: Veri Sorumlusu / Veri İşleyen

### Tavsiye edilen model

| Veri faaliyeti                                               | Hukuk bürosu                          | HukukAI                                    |
| ------------------------------------------------------------ | ------------------------------------- | ------------------------------------------ |
| Müvekkil dosyaları, dava belgeleri, UYAP verileri            | Veri sorumlusu                        | Veri işleyen                               |
| HukukAI kullanıcı hesabı, abonelik, fatura, güvenlik logları | N/A                                   | Veri sorumlusu                             |
| Ürün analitiği, pazarlama, destek talepleri                  | Duruma göre                           | Veri sorumlusu                             |
| Cloud OCR / cloud LLM / hosting sağlayıcıları                | Veri aktaran veya talimat veren taraf | Veri işleyen / alt veri işleyen yöneticisi |

Bu model hem ticari hem hukuki açıdan daha temizdir. Eğer HukukAI müvekkil verisini kendi amaçları için kullanırsa — örneğin model eğitimi, genel ürün geliştirme, bağımsız analitik — o ölçüde veri sorumlusu veya ortak veri sorumlusu riski doğar. Bu nedenle private tenant data için **model training kapalı**, product analytics ise mümkünse yalnızca anonim/aggregate olmalıdır.

---

## 3. `legal_basis` Enum Değerlendirmesi

KVKK m.5 kapsamındaki işleme şartları sınırlı sayıdadır ve genişletilemez. Kurum, kişisel verilerin ancak m.5'teki şartlardan en az biri varsa işlenebileceğini; açık rıza dışındaki bir dayanak mevcutken ayrıca açık rızaya dayanmanın yanıltıcı/hakkın kötüye kullanımı niteliğinde olabileceğini belirtmektedir.

### Mevcut enum yeterli değildir. Şu revizyon önerilir:

```text
explicit_consent
law_explicitly_provided
vital_interests
contract
legal_obligation
made_public_by_data_subject
establish_exercise_defense_claims
legitimate_interest
special_category_explicit_consent
special_category_legal_basis
not_personal_data
other_do_not_use_without_legal_review
```

### Değişiklik gerekçeleri

**`public_data` kaldırılmalı veya yeniden adlandırılmalıdır.** KVKK m.5'teki doğru kavram "public data" değil, ilgili kişinin kendisi tarafından alenileştirilmiş veridir. Kamuya açık bir mahkeme kararı veya resmi yayın, otomatik olarak "ilgili kişi tarafından alenileştirilmiş" sayılmaz.

**`law_explicitly_provided` ayrı enum olmalıdır.** Mevcut tabloda bu `other` altında kalmış. Oysa m.5'te bağımsız bir işleme şartıdır.

**`vital_interests` ayrı enum olmalıdır.** Nadiren kullanılacak olsa da KVKK m.5'te açıkça yer alır.

**`special_category_*` ayrı katmanda takip edilmelidir.** Hukuk dosyaları sağlık, ceza mahkûmiyeti, biyometrik veri, sendika, din, siyasi görüş gibi özel nitelikli kişisel veri içerebilir. 7499 sayılı Kanun ile KVKK m.6'da değişiklik yapıldığı ve özel nitelikli kişisel veriler için ayrıca değerlendirme gerektiği Kurum tarafından vurgulanmıştır.

**`legitimate_interest` tutulabilir ama dar kullanılmalıdır.** Meşru menfaat için ciddi, belirli, mevcut ve ilgili kişinin temel haklarıyla dengelenebilir bir menfaat gerekir; Kurum bu dayanağın sınırsız bir yetki olmadığını ve denge testi gerektirdiğini açıklar.

---

## 4. `transfer_basis` Enum Değerlendirmesi

Mevcut enum doğru yönde ama yeterince ayrıntılı değil. 2024 sonrası m.9 yapısı nedeniyle aktarım dayanakları daha net ayrılmalıdır.

### Önerilen enum

```text
none
not_personal_data
adequacy_decision
standard_contract_controller_to_controller
standard_contract_controller_to_processor
standard_contract_processor_to_processor
standard_contract_processor_to_controller
bcr
undertaking_board_permission
public_body_agreement_board_permission
exceptional_explicit_consent_informed_risks
exceptional_contract_with_data_subject
exceptional_contract_for_data_subject_benefit
exceptional_overriding_public_interest
exceptional_claims
exceptional_vital_interests
exceptional_public_register
other_do_not_use_without_legal_review
```

### Kritik notlar

**`adequacy` şu an pratik ana dayanak değildir.** Kurum'un yurt dışı aktarım sayfasında yeterli korumanın bulunduğu ülkeler için henüz belirleme yapılmadığı belirtilmektedir. Bu nedenle EU/France/Germany/Finland otomatik "adequacy" değildir.

**`standard_contract` ana dayanak olmalıdır.** Kurum dört standart sözleşme türü yayımlamıştır: veri sorumlusundan veri sorumlusuna, veri sorumlusundan veri işleyene, veri işleyenden veri işleyene ve veri işleyenden veri sorumlusuna.

**Standart sözleşme bildirim yükümlülüğü vardır.** Standart sözleşme imzalandıktan sonra beş iş günü içinde Kurum'a bildirilmelidir.

**Açık rıza, sistematik SaaS aktarımı için ana çözüm olmamalıdır.** m.9'daki açık rıza istisnası, yeterlilik ve uygun güvence yoksa ancak arızi/istisnai aktarım hallerinde ve muhtemel riskler hakkında bilgilendirme şartıyla kullanılmalıdır. Düzenli cloud OCR, cloud LLM veya cloud storage için standart sözleşme modeli daha savunulabilir.

---

## 5. S1 / S2 / S6 Transfer Basis Değerlendirmesi

| Senaryo                                                  | Hukuki değerlendirme                                                                                                                                                                                  | Önerilen transfer basis                                                                                                                                       |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S1 — OCR, Mistral EU/France**                          | Ham müvekkil dokümanları gönderildiği için kişisel veri ve muhtemelen özel nitelikli veri aktarımıdır. Masking yoksa risk yüksektir.                                                                  | `standard_contract_processor_to_processor` veya role göre `standard_contract_controller_to_processor`. Açık rıza yalnızca ek/opsiyonel onay olarak tutulmalı. |
| **S2 — Masked private data to EU LLM**                   | Masking transfer riskini azaltır ama veriler geri eşleştirilebilir placeholder sistemiyle de-mask edildiği için çoğu durumda anonim değil, pseudonymized/masked personal data olarak ele alınmalıdır. | `standard_contract_processor_to_processor` veya role göre ilgili standart sözleşme. Ayrıca masking teknik/idari tedbir olarak kaydedilmeli.                   |
| **S6 — Hetzner EU storage**                              | Müvekkil dosyaları ve vector index EU'da saklandığı için yurt dışına sürekli veri aktarımıdır.                                                                                                        | `standard_contract_controller_to_processor` veya HukukAI processor ise `standard_contract_processor_to_processor`.                                            |
| **S4/S5 — local transcription / local helper inference** | Yurt dışına aktarım yoktur.                                                                                                                                                                           | `none`                                                                                                                                                        |
| **S3 — public legal data**                               | Sadece mevzuat veya gerçekten anonim içtihat ise KVKK dışı. Kişi adı, adres, TCKN, dosya tarafı gibi veri varsa kişisel veri olabilir.                                                                | `not_personal_data` sadece doğrulama sonrası. Aksi halde m.5 basis gerekir.                                                                                   |

---

## 6. Masking Transfer Analizini Değiştirir mi?

Evet, risk analizini değiştirir; hayır, her zaman hukuki sonucu değiştirmez.

Masked text provider'a gönderildiğinde provider doğrudan TCKN, isim, adres görmeyebilir. Ancak HukukAI tarafında de-masking tablosu bulunduğu, aynı placeholder'lar stabil olduğu ve bazı hukuki metinlerde bağlamdan yeniden tanımlama mümkün olabileceği için bu yapı **anonimleştirme** değil, daha çok **pseudonymization / masking** olarak değerlendirilmelidir.

Bu nedenle S2 için tavsiye:

```text
masked = true
data_class = private
transfer_basis = standard_contract_...
legal_basis = contract / claims / explicit_consent depending on feature
additional_safeguard = pii_masking_gateway
```

Yalnızca provider'a giden veri teknik olarak hiçbir şekilde kimliği belirli/belirlenebilir kişiyle ilişkilendirilemiyorsa `not_personal_data` düşünülebilir; ancak legal AI bağlamında bunu ispat standardı yüksek olacaktır.

---

## 7. Consent Scope Revizyonu

Mevcut scope yapısı biraz fazla genel. Şöyle ayrıştırılmasını öneririm:

```text
cloud_ai_processing
cloud_ai_cross_border_transfer
cloud_ocr_processing
cloud_ocr_cross_border_transfer
cloud_storage_cross_border_transfer
special_category_processing
marketing
product_analytics_optional
```

`data_retention` ayrı açık rıza scope'u olmamalıdır. Saklama süreleri aydınlatma metni ve saklama-imha politikası içinde açıklanmalıdır. Saklama için dayanak genellikle sözleşme, hukuki yükümlülük veya hakların tesisi/kullanılması/korunması olur.

`cross_border_transfer` ayrı scope olarak eklenmelidir; ancak tekrar vurgulamak gerekir: bu scope, sistematik aktarım için ana m.9 dayanağı olarak değil, kullanıcıya şeffaflık ve istisnai/opsiyonel işlemler için kullanılmalıdır.

---

## 8. Aydınlatma Metni Taslağı

Aydınlatma metni, veri sorumlusunun kimliği, işleme amacı, aktarım alıcıları, toplama yöntemi/hukuki sebebi ve KVKK m.11 haklarını içermelidir.

### Hukuk bürosu müşterileri / müvekkilleri için template

**Kişisel Verilerin İşlenmesine İlişkin Aydınlatma Metni**

[Hukuk Bürosu Unvanı] olarak, sunduğumuz hukuki danışmanlık, dava takibi, icra takibi, sözleşme hazırlığı, belge inceleme ve sair avukatlık hizmetleri kapsamında kişisel verilerinizi 6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca işlemekteyiz.

**Veri sorumlusu:**
[Hukuk Bürosu Unvanı]
Adres: [●]
E-posta: [●]

**İşlenen kişisel veri kategorileri:**
Kimlik bilgileri, iletişim bilgileri, müvekkil ve karşı taraf bilgileri, dava ve icra dosyası bilgileri, mahkeme/kurum yazışmaları, sözleşmeler, deliller, finansal bilgiler, UYAP kayıtları, belge ve dilekçeler, ses kayıtları, toplantı notları ve tarafınızca veya yetkili makamlarca iletilen diğer bilgiler. Dosyanın niteliğine göre özel nitelikli kişisel veriler de işlenebilir.

**İşleme amaçları:**
Hukuki hizmetlerin sunulması, dava ve takip süreçlerinin yürütülmesi, belge ve delil analizi, hukuki araştırma, dilekçe ve sözleşme hazırlanması, süre ve duruşma takibi, müvekkil iletişimi, mesleki/hukuki yükümlülüklerin yerine getirilmesi, hakların tesisi, kullanılması veya korunması, bilgi güvenliği ve arşivleme.

**Hukuki sebepler:**
Kişisel verileriniz KVKK m.5 ve uygulanabildiği ölçüde m.6 kapsamında; sözleşmenin kurulması veya ifası, hukuki yükümlülüğün yerine getirilmesi, bir hakkın tesisi/kullanılması/korunması, kanunlarda açıkça öngörülme, meşru menfaat ve gerekli hallerde açık rızanız hukuki sebeplerine dayanılarak işlenebilir.

**HukukAI ve teknoloji sağlayıcıları:**
Hukuki hizmetlerin daha etkin yürütülmesi amacıyla [Hukuk Bürosu], dava yönetimi, belge analizi, OCR, hukuki araştırma ve yapay zekâ destekli taslak üretimi için HukukAI ve yetkilendirilmiş teknoloji sağlayıcılarından destek alabilir. Bu sağlayıcılar, kural olarak [Hukuk Bürosu] talimatları doğrultusunda veri işleyen veya alt veri işleyen sıfatıyla hareket eder.

**Yurt dışına aktarım:**
Bazı hizmetlerde kişisel verileriniz, Avrupa Birliği içinde bulunan bulut barındırma, OCR veya yapay zekâ altyapı sağlayıcılarına aktarılabilir. Bu aktarımlar, KVKK m.9 kapsamındaki uygun aktarım mekanizmaları, özellikle ilgili standart sözleşmeler, teknik/idari güvenlik önlemleri, masking/pseudonymization yöntemleri ve gerekli hallerde açık rıza süreçleriyle yürütülür.

**Saklama süresi:**
Kişisel verileriniz, hukuki hizmetin devamı, ilgili mevzuatta öngörülen süreler, zamanaşımı süreleri, mesleki yükümlülükler ve olası uyuşmazlıklar dikkate alınarak gerekli süre boyunca saklanır. Saklama sebebi ortadan kalktığında veriler silinir, yok edilir veya anonim hale getirilir.

**Haklarınız:**
KVKK m.11 kapsamında kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işleme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme, aktarıldığı üçüncü kişileri bilme, eksik/yanlış işlenmişse düzeltilmesini isteme, şartları oluşmuşsa silinmesini veya yok edilmesini isteme, bu işlemlerin aktarılan üçüncü kişilere bildirilmesini isteme, otomatik sistemler yoluyla aleyhinize sonuç doğmasına itiraz etme ve zarara uğramanız halinde tazminat talep etme haklarına sahipsiniz.

Başvurularınızı [e-posta/adres/KEP] üzerinden iletebilirsiniz.

---

## 9. Açık Rıza Metinleri

Açık rıza ayrı, spesifik, bilgilendirilmiş ve özgür iradeye dayalı olmalıdır. Açık rıza, hizmetin zorunlu unsuru olmayan opsiyonel cloud AI/OCR özellikleri için daha sağlıklı kullanılır.

### 9.1 Cloud AI Processing + Cross-Border Transfer Consent

**Bulut Yapay Zekâ Kullanımı ve Yurt Dışına Aktarım Açık Rıza Metni**

Hukuki dosyalarımda yer alan kişisel verilerin, yapay zekâ destekli özetleme, hukuki analiz, belge inceleme, soru-cevap ve taslak üretimi amacıyla, mümkün olduğu ölçüde maskeleme/pseudonymization uygulanarak Avrupa Birliği içinde bulunan bulut yapay zekâ altyapı sağlayıcılarına aktarılmasına ve bu sağlayıcılar tarafından yalnızca bu hizmetin sunulması amacıyla işlenmesine açık rıza veriyorum.

Bu aktarımın yurt dışına veri aktarımı niteliğinde olabileceği, ilgili sağlayıcıların yalnızca hizmet sunumu amacıyla işlem yapacağı, verilerin model eğitimi amacıyla kullanılmaması gerektiği, rızamı dilediğim zaman geri çekebileceğim ve rızamı geri çekmemin geri çekme tarihinden önceki işlemenin hukuka uygunluğunu etkilemeyeceği konusunda bilgilendirildim.

Onaylıyorum: [ ]
Tarih: [●]

### 9.2 Cloud OCR Consent

**Bulut OCR Kullanımı ve Yurt Dışına Aktarım Açık Rıza Metni**

Hukuki dosyalarım kapsamında sunduğum belge, dilekçe, sözleşme, mahkeme evrakı ve sair dokümanların metne dönüştürülmesi amacıyla Avrupa Birliği içinde bulunan OCR sağlayıcılarına aktarılmasına ve yalnızca OCR/text extraction hizmetinin sunulması amacıyla işlenmesine açık rıza veriyorum.

OCR işlemi için belgelerin ham içeriklerinin işlenebileceği, bu belgelerde kimlik, iletişim, finansal, dava dosyası ve özel nitelikli kişisel veriler bulunabileceği, aktarımın yurt dışına veri aktarımı teşkil edebileceği, rızamı dilediğim zaman geri çekebileceğim konusunda bilgilendirildim.

Onaylıyorum: [ ]
Tarih: [●]

### 9.3 Cloud Storage / Case Management Consent

Bu scope'a dikkat edilmelidir. Eğer cloud storage hizmetin zorunlu altyapısı ise açık rıza ana dayanak olarak zayıf kalabilir. Bu durumda sözleşme / hakların tesisi / hukuki yükümlülük + m.9 standart sözleşme modeli tercih edilmelidir. Yine de opsiyonel EU cloud tier için metin şöyle olabilir:

**Bulut Dava Yönetimi ve Yurt Dışında Barındırma Açık Rıza Metni**

Hukuki hizmetlerin yürütülmesi kapsamında dosya, belge, not, taraf bilgisi ve dava yönetimi verilerimin Avrupa Birliği içinde bulunan güvenli bulut altyapısında saklanmasına, indekslenmesine, yedeklenmesine ve dava yönetimi hizmetlerinin sunulması amacıyla işlenmesine açık rıza veriyorum.

Verilerimin Türkiye dışında barındırılabileceği, bu hizmetin güvenli erişim, belge yönetimi, arşivleme, arama ve dosya takibi amacıyla kullanılacağı, rızamı dilediğim zaman geri çekebileceğim ve rızanın geri çekilmesi halinde hizmetin cloud özelliklerinden yararlanamayabileceğim konusunda bilgilendirildim.

Onaylıyorum: [ ]
Tarih: [●]

### 9.4 Marketing Consent

**Pazarlama İletişimi Açık Rıza Metni**

HukukAI / [Hukuk Bürosu] tarafından ürün güncellemeleri, bilgilendirme, etkinlik, eğitim ve pazarlama iletişimleri gönderilmesi amacıyla ad-soyad, e-posta, telefon ve kullanım tercihlerimin işlenmesine açık rıza veriyorum.

Onaylıyorum: [ ]
Tarih: [●]

---

## 10. VERBİS Değerlendirmesi

### HukukAI bakımından

HukukAI Türkiye'de yerleşik bir veri sorumlusu ise VERBİS yükümlülüğü çalışan sayısı, mali bilanço ve ana faaliyet konusu kriterlerine göre ayrıca değerlendirilmelidir. 2023/1154 sayılı Kurul kararıyla, ana faaliyeti özel nitelikli kişisel veri işleme olmayan veri sorumluları için istisna eşiği "yıllık çalışan sayısı 50'den az ve yıllık mali bilanço toplamı 100 milyon TL'den az" olarak güncellenmiştir.

Ana faaliyet konusu özel nitelikli kişisel veri işleme olan veri sorumluları bakımından 2025/1572 sayılı kararla mikro eşik getirilmiş; yıllık çalışan sayısı 10'dan az ve yıllık mali bilanço toplamı 10 milyon TL'den az olanlar için istisna öngörülmüştür.

HukukAI yurt dışında yerleşik veri sorumlusu ise, Kurum duyurularında yurt dışında yerleşik gerçek ve tüzel kişi veri sorumlularının Sicile kayıt yükümlülüğünden ayrıca söz edilmektedir; bu nedenle foreign controller senaryosunda VERBİS kaydı güçlü ihtimaldir.

### Hukuk büroları bakımından

Avukatlar bakımından 2018/32 sayılı Kurul kararında Avukatlık Kanunu uyarınca faaliyet gösteren avukatların VERBİS kayıt yükümlülüğünden istisna tutulduğu belirtilmiştir. Ancak bu istisna KVKK'nın aydınlatma, veri güvenliği, hukuka uygun işleme ve ilgili kişi başvurularına cevap verme yükümlülüklerini ortadan kaldırmaz.

### Sonuç

HukukAI için VERBİS cevabı şirket yapısına göre ayrılmalıdır:

| Durum                                                                                                             | Sonuç                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| HukukAI yalnızca veri işleyen ve Türkiye'de küçük ölçekli ise                                                     | VERBİS yükümlülüğü sınırlı olabilir; ancak kendi kullanıcı verileri bakımından ayrıca değerlendirilir. |
| HukukAI Türkiye'de veri sorumlusu, <50 çalışan ve <100M TL bilanço, ana faaliyet özel nitelikli veri işleme değil | İstisna savunulabilir. Yazılı muafiyet notu tutulmalı.                                                 |
| HukukAI'ın ana faaliyeti özel nitelikli kişisel veri işleme sayılırsa                                             | <10 çalışan ve <10M TL bilanço değilse kayıt riski yükselir.                                           |
| HukukAI yurt dışında yerleşik veri sorumlusu ise                                                                  | VERBİS kaydı yapılması tavsiye edilir.                                                                 |
| HukukAI müvekkil verilerini kendi amaçları için kullanırsa                                                        | Veri sorumlusu riski artar; VERBİS, aydınlatma ve rol modeli yeniden değerlendirilmelidir.             |

---

## 11. Processor Registry / DPA Gereklilikleri

Launch öncesi her processor için şu kayıtlar tamamlanmalıdır:

```text
processor_id
legal_name
service_kind
role
country
region
data_categories
special_category_possible
subprocessor_chain
dpa_ref
standard_contract_type
standard_contract_signed_at
standard_contract_notified_to_kvkk_at
retention_period
model_training_disabled
audit_log_enabled
incident_notification_contact
```

Mistral OCR, EU LLM endpoint, Hetzner ve varsa OpenRouter gibi sağlayıcılar ayrı ayrı sınıflandırılmalıdır. Private data için non-EU provider varsayılan olarak kapalı kalmalıdır.

---

## 12. Launch Kararı

Bu haliyle tam sign-off verilmemelidir. Aşağıdaki düzeltmeler yapılırsa launch için koşullu onay verilebilir:

1. `public_data` enum'u düzeltilsin; public court/legal content için kişisel veri taraması eklensin.
2. `legal_basis` enum'una `law_explicitly_provided`, `vital_interests`, `not_personal_data`, özel nitelikli veri dayanakları eklensin.
3. `transfer_basis` enum'u standart sözleşme tiplerine göre ayrıştırılsın.
4. S1, S2, S6 için ana m.9 dayanağı açık rıza değil, standart sözleşme olsun.
5. Açık rıza yalnızca opsiyonel cloud AI/OCR özellikleri veya istisnai haller için kullanılsın.
6. Masking "anonymization" olarak değil, technical safeguard / pseudonymization olarak kaydedilsin.
7. HukukAI'ın müvekkil dosyaları bakımından veri işleyen rolü sözleşmesel olarak netleştirilsin.
8. DPA + subprocessor list + standard contract notification process tamamlanmadan private cloud AI/OCR açılmasın.
9. VERBİS için şirketin yerleşiklik, çalışan sayısı, bilanço ve ana faaliyet konusu verileriyle nihai değerlendirme yapılsın.
10. Aydınlatma metni ve açık rıza metinleri hukuk bürolarının kendi unvanlarıyla özelleştirilebilir template olarak sunulsun.

**Sonuç:** Teknik enforcement layer prensip olarak uygun; ancak taxonomy ve hukuki dokümantasyon yukarıdaki şekilde revize edilmeden "KVKK-compliant" veya "%100 KVKK-safe" iddiası kullanılmamalıdır. Daha doğru pazarlama ifadesi: **"KVKK-aligned, EU-hosted, local-first safeguards, no model training on private client data."**
