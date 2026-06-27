# HukukAI v3.0 (Web-First) — İkinci Mimari İnceleme

> Rol: domain bilgili sistem mimarı. Kapsam: v3.0 pivot (`plan.md`, `hukukai/plan.md`, ADR-001/002, competitive-brief, yeni scaffold kodu).
> Varsayımlar (senin verdiğin): iş gücü var, bulut + API + AWS serbest, web-first, MVP tek avukatla test edilecek.
> Üslup: önce kısa övgü, sonra sert eleştiri.

---

## 0. Tek cümle

Pivot **doğru yöne**: önceki incelemenin stratejik itirazlarının çoğunu kapattın (web-first, çok-kiracılı, icra birinci sınıf, UYAP user-driven, finans, gömülü AI). Ama şu an plan **isim listesi** seviyesinde — asıl zor mimari kararların (kiracı izolasyon mekanizması, kalıcılık, veri ikametgâhı, para tipi, helper↔web köprü güvenliği) **hiçbiri verilmemiş**, ve reset sırasında **çalışan/test edilmiş kodun silinmiş.**

---

## 1. Pivot neyi doğru yaptı (hakkını verelim, kısa)

- **Sistem-kaydı = bulut API/DB** kararı net (ADR-001). Native helper artık kanonik veri sahibi değil — doğru.
- **İcra/enforcement birinci sınıf** (EnforcementFile, Debtor/Creditor, Collection). Önceki en büyük domain boşluğu kapandı.
- **UYAP = user-driven portal-assist + zorunlu onay + audit** (ADR-002). Bu, hem yasal hem operasyonel olarak **doğru launch duruşu**. Credential saklamama kararı olgun.
- **AI iş akışının içine gömülü** ("not a chat toy"), ve `AiRun/AiCitation/AiVerification` artık birinci sınıf kayıt — doğrulama durumunu modellemek önceki plandan ileri.
- **Contract-first + "tenant isolation testleri iş mantığından önce"** disiplini doğru sıralama.
- **ADR'ler + competitive-brief** var; karar gerekçeleri yazılı. İyi mühendislik hijyeni.

Buraya kadar iyi. Sorun: bunlar **niyet beyanı**; mimari henüz yok.

---

## 2. 🔴 Önce hasar tespiti: reset çalışan kodu sildi

`backend/` dizini **tamamen silinmiş.** Onunla birlikte gitti:
- **UDF parser** (245 satır) — senin en somut farklılaşma noktan (UYAP `.udf` native).
- **PII anonymizer** (test edilmişti) — KVKK çekirdeği.
- **RRF hibrit arama** + vektör KNN.

`repo-structure.md` "migrate or archive" diyor ama kod **migrate edilmemiş, tree'den yok.** Ve repo **hâlâ git altında değil** → bu kod muhtemelen **kalıcı olarak kayboldu** (geri alınacak history yok). Bir önceki incelemenin "en ucuz, en acil düzeltme: `git init`" maddesi yapılmadığı için tam da uyardığım şey oldu.

**Aksiyon (bugün, sırayla):**
1. `git init` + ilk commit + uzak repo. Başka hiçbir şey yapmadan.
2. UDF parser / PII / RRF kodunu kurtarabileceğin her yerden (yedek, IDE local history, `.Trash`, eski kopya) **geri getir ve arşivle.** Bunları yeniden yazmak haftalar.

---

## 3. 🔴 Verilmemiş kritik mimari kararlar (asıl iş burada)

Plan entity *isimlerini* sayıyor ama bir ERP'yi belirleyen kararlar yok. Sırayla, MVP'yi etkileyen önem sırasıyla:

### 3.1 Kiracı izolasyon **mekanizması** tanımsız (en kritik)
"Tenant-aware" ve "tenant isolation tests" niyet; mekanizma karar değil. Seç:
- **Önerilen:** Tek Postgres + her tabloda `tenant_id` + **Row-Level Security (RLS)** politikaları, kiracı scope'u **DB seviyesinde** zorunlu. App-katmanı `where tenantId=` kontrolü tek başına **veri sızıntısı bekleyen hatadır** (bir unutulan query yeter).
- Alternatifler: schema-per-tenant (orta izolasyon, migration acısı), db-per-tenant (en güçlü izolasyon, en pahalı ops). KVKK-hassas hukuk verisi için RLS minimum; büyük kurumsal müşteri db-per-tenant isteyebilir.
- Domain tiplerinde `tenantId` her yerde var (iyi) ama **hiçbir şey onu zorlamıyor.** İzolasyonu connection/session düzeyinde (RLS `SET app.tenant_id`) bağla.

### 3.2 Kalıcılık / ORM / migration kararı yok
"Replace in-memory API with persistent storage" muğlak. Şimdi karar ver çünkü contract'ları şekillendirir:
- DB: **Postgres** (AWS'de RDS/Aurora). 
- Erişim: Drizzle veya Prisma + **versiyonlu migration**. 
- Serverless gidersen **RDS Proxy** (bağlantı havuzu) şart.
Bu karar olmadan "in-memory'yi değiştir" adımı gizli bir yeniden yazımdır.

### 3.3 🔴 "Turkey-hosted" ↔ AWS gerçeği çelişiyor (veri ikametgâhı)
Plan tekrar tekrar **"Turkey-hosted"** diyor. Ama **AWS'in Türkiye region'ı yok** (en yakın: Frankfurt `eu-central-1`, ya da `me-central-1` BAE/Bahreyn). Çok sayıda KVKK-hassas hukuk müşterisi **sözleşmeyle verinin Türkiye'de kalmasını** ister. İki seçenekten birini *bilinçle* seç ve yaz:
- (a) Gerçek TR ikametgâhı gerekiyorsa → AWS değil, **Türk bulut/IaaS** (yerli sağlayıcı / TR datacenter / on-prem). 
- (b) AWS kalacaksan → "Turkey-hosted" iddiasını **"EU-hosted (Frankfurt), KVKK güvenceleriyle"** olarak yeniden çerçevele ve müşteriye dürüst ol. 
Bu, pazarlama vaadi ile teknik gerçek arasında çözülmemiş **sert** bir çelişki. Şimdi çöz; sonradan müşteri kaybettirir.

### 3.4 AuthN/AuthZ "placeholder" — çok-kiracıda BU güvenlik sınırı
- Kimlik: Cognito / Auth0 / Ory-Keycloak seç. (İleride e-Devlet/e-imza kimliği gerekebilir — mimariyi buna kapatma.)
- Her istek **(tenant, user, permissions)** çözmeli ve kiracı scope'u **otomatik** uygulanmalı.
- RBAC taksonomisini erken tanımla: icra-yoğun büroda **kim UYAP işini onaylar, kim finansı görür, kâtip vs avukat vs stajyer** ayrı yetkiler. `Role/Permission` entity var ama uygulama tasarımı yok.

### 3.5 Helper ↔ Web ↔ UYAP köprüsü = en riskli, en az belirtilmiş parça
Bir **web** uygulaması, **yerel** native helper'ı kullanıcının UYAP oturumunda iş yaptırmak için nasıl tetikler? Bu, tarayıcı ile localhost helper arasında bir RPC/websocket köprüsü demek ve **ciddi bir saldırı yüzeyi**:
- Helper yerel bir endpoint açar → **web origin'i token-handshake ile doğrulamalı**, yoksa herhangi bir kötü site helper'ı sürebilir.
- Bunu **ADR-003** olarak yaz: köprü protokolü, origin doğrulama, kullanıcı onay akışı, helper'ın hangi izinlerle çalıştığı.

### 3.6 UYAP gerçekçiliği
Portal-assist = kullanıcı oturumunda tarayıcı otomasyonu: UYAP UI değişir, captcha, oturum timeout, rate limit, ToS riski. "Sonra resmi entegrasyon" iyimser — özel yazılıma UYAP web servis erişimi kısıtlıdır. Bunu **tek seferlik build değil, sürekli bakım yükü** olarak bütçele. Job queue + retry + replay modelin (iyi) bu kırılganlığı zaten kabul ediyor.

### 3.7 e-Tebligat / UETS hâlâ örtük
Competitive-brief table-stakes sayıyor ama **UETS otomatik tarama → süre tetikleme** (avukatın en büyük korkusu = kaçan süre; en güçlü kancan) entity/slice modelinde açık değil. `Deadline.source` içinde `"uyap"` var ama UETS ayrı bir PTT sistemi. Ayrı bir kaynak/ingestion olarak modelle.

---

## 4. 🟠 Mevcut koddaki somut hatalar (küçük ama şimdi düzelt)

- **Para `number` (float) olarak tutuluyor:** `principalAmountTRY: number`. Bir tahsilat/icra sisteminde parayı JS float ile tutmak **doğruluk hatasıdır** (yuvarlama). **Tamsayı kuruş** (`amountKurus: number` / bigint) veya decimal kullan. İcra = kısmi ödeme + masraf + vekalet + **işleyen faiz**; float kabul edilemez.
- **Faiz/money-ledger modeli yok:** İcra özünde *zamanla işleyen borç*. `EnforcementFile` yalnızca `principalAmountTRY` tutuyor. Eksik: faiz oranı/türü (yasal/avans/temerrüt), faiz başlangıcı, işlemiş faiz hesabı, masraf, vekalet ücreti, kısmi tahsilat defteri. İcra'nın kalbi bu — tek float alanla geçilemez. Bir **hareket defteri (ledger)** modeli kur.
- **AuditEvent değişmezlik garantisi yok:** Uyumluluk için audit append-only/tamper-evident olmalı (ayrı store, hash-chain, ya da en azından kısıtlı izin + INSERT-only constraint). Şu an sıradan bir tablo.
- **Soft-delete / saklama / legal-hold yok:** Snapshot "deletion, retention" diyor ama domain'de `deletedAt` / retention alanı yok. KVKK imha ↔ yasal saklama çelişkisini modelle.

---

## 5. AI + uyumluluk — bulut artık varsayılan, yeniden karar gerek

- **Bulut açıldı → PII/gizlilik hikâyesi değişti, yeniden karar ver.** Önceden local-first PII'yi koruyordu. Şimdi Turkey-hosted SaaS + bulut AI. **LLM nerede çalışıyor?** OpenAI/Anthropic (ABD) kullanırsan bu, müvekkil verisinin **sınırötesi aktarımı** → çoğu büro için KVKK sorunu + açık rıza şart. **AWS Bedrock'ta TR region yok**; "TR-hosted veri + non-TR LLM çıkarımı" = sınırötesi transfer. Default bulut-AI konumu **çözülmemiş** ve bu gerçek bir KVKK sorusu. Seçenekler: EU-region LLM (uzlaşı), hassas işler için **local helper AI** (planda var, iyi), veya TR'de barındırılan açık model.
- **Bulut AI öncesi PII maskeleme hâlâ belirtilmemiş** ("API/AI service modüllerine taşınacak" demiş ama tasarım yok). Bulut default olunca bu **daha kritik**, daha az değil. Önceki regex-only zayıflığı + isim/adres için NER ihtiyacı duruyor.
- **AI eval harness hâlâ yok** (önceki #1 itirazım). "Verified answers" iddian için: **golden Türkçe hukuk QA seti + retrieval/atıf ground-truth + eval**, AI slice'ının parçası olmalı, shipping'den önce. Ölçemediğin kaliteyi iyileştiremezsin ve "doğrulanmış" iddiasını kanıtlayamazsın.
- İyi taraf: `CitationSpan` + `AiVerification` entity'leri doğrulamayı birinci sınıf yaptı — önceki plandan ileri. Bunu koru.

---

## 6. AWS / infra (artık kapsamda) — kararlar eksik

- **Compute:** ECS Fargate (önerilen, ops basit) vs Lambda (UYAP/OCR uzun işler + soğuk başlatma uyumsuz) vs EC2. Uzun-süren UYAP/OCR işleri için **kuyruk + worker** (SQS + Fargate worker) modeli; web isteğinde değil.
- **Storage:** belgeler → S3 (SSE-KMS); DB → RDS/Aurora Postgres.
- **Sırlar:** UYAP token, LLM key → **Secrets Manager / KMS**. Asla env-plaintext.
- **IaC + CI/CD + gözlemlenebilirlik:** Terraform/CDK, pipeline, OpenTelemetry/CloudWatch. Repo'da **CI hâlâ yok**.
- **Bun.serve API:** scaffold için iyi; production çok-kiracılı ERP için middleware/observability olgunluğunu değerlendir (acil değil, not düş).

---

## 7. "MVP tek avukatla test" — build/defer çizgisi

Tek pilot doğrulama için iyi, ama **çok-kiracılık için tuzak**: izolasyon/RBAC/billing'i ertelemeye iter. Plan doğru biçimde "önce tenant isolation" diyor — pekiştir:

**Pilotta bile ilk commit'ten itibaren KUR:**
- `tenant_id` + RLS + auth boundary (sonradan tenancy eklemek kâbus).
- AuditEvent yazımı.
- Para tipi (kuruş) ve faiz/ledger modeli — icra pilotsa zaten gerekli.
- Helper↔web origin-token handshake (güvenlik sınırı).

**Pilot için ERTELE (over-build etme):**
- Package-limit zorlaması, çoklu-region, db-per-tenant, billing/faturalama otomasyonu, gelişmiş raporlar, çoklu-dil.

**Pilot avukatını akıllı seç:** **icra-yoğun bir büro.** Saf litigation solo, ERP'yi ve farkı (hacim + AI eksik-belge tespiti) test etmez; icra hacmi hem veri derinliğini hem AI değerini ortaya çıkarır.

---

## 8. Öncelik sırası (net)

**Bugün:** `git init`; silinen UDF/PII/RRF kodunu kurtar/arşivle.
**Bu hafta (karar ver, ADR yaz):** (1) kiracı izolasyon = Postgres+RLS, (2) veri ikametgâhı çelişkisini çöz (TR-cloud mu, EU-hosted mi), (3) auth sağlayıcı, (4) ADR-003 helper↔web köprü güvenliği.
**Kodda hemen:** para → kuruş/decimal; faiz+ledger modeli; AuditEvent append-only; soft-delete/retention alanları.
**AI slice'ından önce:** bulut-AI konumu + KVKK kararı; PII maskeleme tasarımı; eval harness + golden set.
**Süreç:** CI kur; IaC; Secrets Manager.

---

## 9. Skor tablosu (v3)

| Alan | v2 | v3 | Not |
|---|---|---|---|
| Pazar/konumlandırma uyumu | 🔴 | 🟢 | Web-first + icra + finans + UYAP user-driven |
| UYAP yasal duruşu | 🟡 | 🟢 | ADR-002 olgun |
| AI doğrulama modeli | 🟡 | 🟢 | Citation/Verification first-class |
| Kiracı izolasyon mekanizması | — | 🔴 | İsim var, mekanizma yok (RLS karar ver) |
| Veri ikametgâhı (TR vs AWS) | — | 🔴 | "Turkey-hosted" ↔ AWS-TR-region-yok çelişkisi |
| Auth/RBAC tasarımı | 🔴 | 🔴 | Placeholder |
| Para/finans doğruluğu | — | 🔴 | float bug; faiz/ledger yok |
| Helper↔web köprü güvenliği | — | 🟠 | Spec yok (ADR-003) |
| PII/KVKK (bulut default) | 🔴 | 🟠 | Daha kritik, hâlâ tasarımsız |
| AI eval/kalite ölçümü | 🔴 | 🔴 | Hâlâ yok |
| Repo hijyeni (git/CI) | 🔴 | 🔴 | Git yok; reset kod sildi |
| Kod olgunluğu | 🟢(az) | 🟡 | Temiz scaffold, ama çekirdek silinmiş |

---

### Kaynaklar
- [DavaProWeb — Zirve Bilgisayar](https://zirve-bilgisayar.com/davaproweb-urun2)
- [UYAP Avukat Portal](https://vatandas.uyap.gov.tr/main/avukat.jsp) · [UYAP Hizmetler](https://uyap.gov.tr/Hizmetler)
- [Av. Asistan — UYAP Entegrasyonu](https://www.avasistan.com.tr/features/uyap-entegrasyonu)
- [Yargı MCP — saidsurucu/yargi-mcp](https://github.com/saidsurucu/yargi-mcp)
- [Turkish Legal Technology 2025 — UYAP & E-Justice (Alfalaw)](https://alfalawfirm.com/turkish-legal-technology-2025-uyap-system-e-justice-digital-transformation/)
- AWS region durumu (Türkiye region yok): genel AWS bölge listesi; doğrulama için AWS Regions dokümantasyonu.
