-- KVKK m.10 — Aydınlatma metni & açık rıza metinleri (launch-blocker L2)
-- Versioned privacy notices per tenant, customizable per law firm.

CREATE TYPE "notice_kind" AS ENUM ('aydinlatma', 'acik_riza');

CREATE TABLE "privacy_notice" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid REFERENCES "tenant"("id"),
  "kind" "notice_kind" NOT NULL,
  "scope" "consent_scope",
  "title" text NOT NULL,
  "body" text NOT NULL,
  "version" integer NOT NULL DEFAULT 1,
  "is_active" boolean NOT NULL DEFAULT true,
  "published_at" timestamptz,
  "created_by_user_id" uuid REFERENCES "app_user"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX "privacy_notice_tenant_kind_scope_idx"
  ON "privacy_notice" ("tenant_id", "kind", "scope");

-- RLS: tenant-scoped notices isolated by tenant; system defaults (tenant_id IS NULL) readable by all
ALTER TABLE "privacy_notice" ENABLE ROW LEVEL SECURITY;

CREATE POLICY privacy_notice_tenant_isolation ON "privacy_notice"
  USING (
    "tenant_id" IS NULL
    OR "tenant_id" = current_setting('app.current_tenant', true)::uuid
  );

CREATE POLICY privacy_notice_tenant_insert ON "privacy_notice"
  FOR INSERT WITH CHECK (
    "tenant_id" IS NULL
    OR "tenant_id" = current_setting('app.current_tenant', true)::uuid
  );

CREATE POLICY privacy_notice_tenant_update ON "privacy_notice"
  FOR UPDATE USING (
    "tenant_id" IS NULL
    OR "tenant_id" = current_setting('app.current_tenant', true)::uuid
  );

CREATE POLICY privacy_notice_tenant_delete ON "privacy_notice"
  FOR DELETE USING (
    "tenant_id" = current_setting('app.current_tenant', true)::uuid
  );

-- Seed system default aydınlatma metni (tenant_id = NULL, readable by all tenants)
INSERT INTO "privacy_notice" ("tenant_id", "kind", "scope", "title", "body", "version", "is_active", "published_at")
VALUES (
  NULL,
  'aydinlatma',
  NULL,
  'Kişisel Verilerin İşlenmesine İlişkin Aydınlatma Metni (Sistem Şablonu)',
  '## Kişisel Verilerin İşlenmesine İlişkin Aydınlatma Metni

**[Hukuk Bürosu Unvanı]** olarak, sunduğumuz hukuki danışmanlık, dava takibi, icra takibi, sözleşme hazırlığı, belge inceleme ve sair avukatlık hizmetleri kapsamında kişisel verilerinizi 6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca işlemekteyiz.

### Veri sorumlusu
**[Hukuk Bürosu Unvanı]**
Adres: [●]
E-posta: [●]

### İşlenen kişisel veri kategorileri
Kimlik bilgileri, iletişim bilgileri, müvekkil ve karşı taraf bilgileri, dava ve icra dosyası bilgileri, mahkeme/kurum yazışmaları, sözleşmeler, deliller, finansal bilgiler, UYAP kayıtları, belge ve dilekçeler, ses kayıtları, toplantı notları ve tarafınızca veya yetkili makamlarca iletilen diğer bilgiler. Dosyanın niteliğine göre özel nitelikli kişisel veriler de işlenebilir.

### İşleme amaçları
Hukuki hizmetlerin sunulması, dava ve takip süreçlerinin yürütülmesi, belge ve delil analizi, hukuki araştırma, dilekçe ve sözleşme hazırlanması, süre ve duruşma takibi, müvekkil iletişimi, mesleki/hukuki yükümlülüklerin yerine getirilmesi, hakların tesisi, kullanılması veya korunması, bilgi güvenliği ve arşivleme.

### Hukuki sebepler
Kişisel verileriniz KVKK m.5 ve uygulanabildiği ölçüde m.6 kapsamında; sözleşmenin kurulması veya ifası, hukuki yükümlülüğün yerine getirilmesi, bir hakkın tesisi/kullanılması/korunması, kanunlarda açıkça öngörülme, meşru menfaat ve gerekli hallerde açık rızanız hukuki sebeplerine dayanılarak işlenebilir.

### HukukAI ve teknoloji sağlayıcıları
Hukuki hizmetlerin daha etkin yürütülmesi amacıyla [Hukuk Bürosu], dava yönetimi, belge analizi, OCR, hukuki araştırma ve yapay zekâ destekli taslak üretimi için HukukAI ve yetkilendirilmiş teknoloji sağlayıcılarından destek alabilir. Bu sağlayıcılar, kural olarak [Hukuk Bürosu] talimatları doğrultusunda veri işleyen veya alt veri işleyen sıfatıyla hareket eder.

### Yurt dışına aktarım
Bazı hizmetlerde kişisel verileriniz, Avrupa Birliği içinde bulunan bulut barındırma, OCR veya yapay zekâ altyapı sağlayıcılarına aktarılabilir. Bu aktarımlar, KVKK m.9 kapsamındaki uygun aktarım mekanizmaları, özellikle ilgili standart sözleşmeler, teknik/idari güvenlik önlemleri, masking/pseudonymization yöntemleri ve gerekli hallerde açık rıza süreçleriyle yürütülür.

### Saklama süresi
Kişisel verileriniz, hukuki hizmetin devamı, ilgili mevzuatta öngörülen süreler, zamanaşımı süreleri, mesleki yükümlülükler ve olası uyuşmazlıklar dikkate alınarak gerekli süre boyunca saklanır. Saklama sebebi ortadan kalktığında veriler silinir, yok edilir veya anonim hale getirilir.

### Haklarınız
KVKK m.11 kapsamında kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işleme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme, aktarıldığı üçüncü kişileri bilme, eksik/yanlış işlenmişse düzeltilmesini isteme, şartları oluşmuşsa silinmesini veya yok edilmesini isteme, bu işlemlerin aktarılan üçüncü kişilere bildirilmesini isteme, otomatik sistemler yoluyla aleyhinize sonuç doğmasına itiraz etme ve zarara uğramanız halinde tazminat talep etme haklarına sahipsiniz.

Başvurularınızı [e-posta/adres/KEP] üzerinden iletebilirsiniz.

---
*Bu metin sistem şablonudur. Hukuk bürosu kendi unvanı, adresi ve iletişim bilgileriyle özelleştirmelidir.*',
  1,
  true,
  now()
);

-- Seed system default açık rıza metni for cloud_ai_processing
INSERT INTO "privacy_notice" ("tenant_id", "kind", "scope", "title", "body", "version", "is_active", "published_at")
VALUES (
  NULL,
  'acik_riza',
  'cloud_ai_processing',
  'Bulut Yapay Zekâ Kullanımı ve Yurt Dışına Aktarım Açık Rıza Metni (Sistem Şablonu)',
  '## Bulut Yapay Zekâ Kullanımı ve Yurt Dışına Aktarım Açık Rıza Metni

Hukuki dosyalarımda yer alan kişisel verilerin, yapay zekâ destekli özetleme, hukuki analiz, belge inceleme, soru-cevap ve taslak üretimi amacıyla, mümkün olduğu ölçüde maskeleme/pseudonymization uygulanarak Avrupa Birliği içinde bulunan bulut yapay zekâ altyapı sağlayıcılarına aktarılmasına ve bu sağlayıcılar tarafından yalnızca bu hizmetin sunulması amacıyla işlenmesine açık rıza veriyorum.

Bu aktarımın yurt dışına veri aktarımı niteliğinde olabileceği, ilgili sağlayıcıların yalnızca hizmet sunumu amacıyla işlem yapacağı, verilerin model eğitimi amacıyla kullanılmaması gerektiği, rızamı dilediğim zaman geri çekebileceğim ve rızamı geri çekmemin geri çekme tarihinden önceki işlemenin hukuka uygunluğunu etkilemeyeceği konusunda bilgilendirildim.

Onaylıyorum: [ ]
Tarih: [●]

---
*Bu metin sistem şablonudur. Hukuk bürosu kendi unvanıyla özelleştirmelidir.*',
  1,
  true,
  now()
);

-- Seed system default açık rıza metni for cloud_ocr_processing
INSERT INTO "privacy_notice" ("tenant_id", "kind", "scope", "title", "body", "version", "is_active", "published_at")
VALUES (
  NULL,
  'acik_riza',
  'cloud_ocr_processing',
  'Bulut OCR Kullanımı ve Yurt Dışına Aktarım Açık Rıza Metni (Sistem Şablonu)',
  '## Bulut OCR Kullanımı ve Yurt Dışına Aktarım Açık Rıza Metni

Hukuki dosyalarım kapsamında sunduğum belge, dilekçe, sözleşme, mahkeme evrakı ve sair dokümanların metne dönüştürülmesi amacıyla Avrupa Birliği içinde bulunan OCR sağlayıcılarına aktarılmasına ve yalnızca OCR/text extraction hizmetinin sunulması amacıyla işlenmesine açık rıza veriyorum.

OCR işlemi için belgelerin ham içeriklerinin işlenebileceği, bu belgelerde kimlik, iletişim, finansal, dava dosyası ve özel nitelikli kişisel veriler bulunabileceği, aktarımın yurt dışına veri aktarımı teşkil edebileceği, rızamı dilediğim zaman geri çekebileceğim konusunda bilgilendirildim.

Onaylıyorum: [ ]
Tarih: [●]

---
*Bu metin sistem şablonudur. Hukuk bürosu kendi unvanıyla özelleştirmelidir.*',
  1,
  true,
  now()
);
