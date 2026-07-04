# HukukAI — Avukatlar İçin Özellik Özeti

> Bu doküman, HukukAI'nin neler yapabileceğini teknik detaya girmeden anlatmak için hazırlanmıştır.
>
> **Durum notu:** Bu doküman hedef ürün deneyimini anlatır. Mevcut kod hâlâ scaffold aşamasındadır; gerçek müvekkil verisiyle pilot başlamadan önce `docs/product/launch-blockers.md` kapatılmalıdır. Sistem şu anda **Mode 1**'de çalışıyor — geliştirme/KVKK uyumlu olmayan mod (stub provider'lar, maskeleme yok, denetim kapıları aktif değil). Tüm fonksiyonlar uçtan uca çalışıyor ama KVKK uyum katmanı henüz devrede değil. **Mode 2** (KVKK uyumlu, gerçek provider'lar, maskeleme, denetim) pilot öncesi aktif edilecek (ADR-005 §"Phased compliance").

---

## HukukAI Nedir?

HukukAI, Türk hukuk büroları için geliştirilen bir dava yönetimi ve yapay zekâ destekli çalışma platformudur.

Basitçe anlatmak gerekirse: büronuzdaki dosyaları, süreleri, duruşmaları, belgeleri, UYAP işlemlerini ve hukuki araştırmaları tek bir güvenli yerde toplayan bir sistemdir.

Amacımız avukatın günlük iş yükünü azaltmak, süre kaçırma riskini en aza indirmek ve dosya takibini daha kontrollü hale getirmektir.

İlk sürümde ana odak **dava yönetimi**dir. İcra takibi daha sonraki bir aşamada eklenecek şekilde tasarlanmıştır — yani sistem icraya hazırdır ama önce dava tarafını mükemmel hale getirmeyi hedefliyoruz.

---

## Dava Yönetimi

### Tüm dosyalarınız tek ekranda

Açık, bekleyen, kapanmış ve arşivlenmiş tüm davalarınızı tek bir listede görebilirsiniz. Durumuna, avukatına, mahkemesine göre filtreleyebilirsiniz.

### Her dava kendi çalışma alanı

Bir dava dosyasını açtığınızda altında her şey vardır:

- Müvekkil bilgileri
- Davacı, davalı, vekil ve diğer taraflar
- Mahkeme bilgileri (esas no, daire, mahkeme)
- Duruşma tarihleri ve sonuçları
- Ara kararlar
- Süreler
- Görevler
- Notlar
- Belgeler
- Dosyaya bağlı finansal kayıtlar

Bir davanın birden fazla mahkeme dosyası olabilir — örneğin ilk derece, istinaf ve temyiz. HukukAI bunları ayrı ayrı takip eder, hepsi aynı dava dosyası altında toplanır.

### Ekip içi görev dağılımı

Büronuzdaki herkesin farklı yetkileri olabilir:

- **Yönetici** — her şeyi yapabilir, kullanıcı ve yetki yönetir
- **Avukat** — dosyaları okur ve düzenler, süre onaylar, UYAP işlemlerini onaylar
- **Kâtip** — dosya, taraf, duruşma ekleyebilir ama bazı işlemler avukat onayı gerektirir
- **Stajyer** — dosyaları okuyabilir, not ve görev oluşturabilir ama finansı göremez
- **Muhasebe** — finansal kayıtları görür ama dava içeriğini değiştiremez

Bu sayede büro içindeki iş bölümü sistemde güvenli şekilde uygulanır. Stajyer yanlışlıkla bir dosyayı silmez veya finans kayıtlarını göremez.

---

## Süre ve Duruşma Takibi

### Süre kaçırma riskini azaltmak

Sistemin en önemli amaçlarından biri budur. HukukAI şu bilgileri takip eder:

- Duruşma tarihleri (duruşma, keşif, e-duruşma)
- Cevap, istinaf, temyiz ve diğer hukuki süreler
- Ara kararlar ve aksiyon gerektiren maddeler
- Dosyaya veya müvekkile bağlı görevler
- Yaklaşan ve riskli süreler

### Sürenin nereden geldiği belli olur

Her sürenin yanında kaynağı yazar:

- **Manuel** — siz veya ekibiniz girdi
- **UYAP** — UYAP'tan otomatik geldi
- **E-Tebligat** — UETS üzerinden geldi
- **AI önerisi** — yapay zekâ önerdi

Önemli kural: UYAP, E-Tebligat veya yapay zekâdan gelen süreler otomatik kesin kabul edilmez. Önce **"onay bekliyor"** durumunda görünür. Siz kontrol edip onayladığınızda kesin süre olarak takip edilmeye başlar.

Böylece sistem size yardımcı olur ama son kararı her zaman avukat verir.

---

## Belge Yönetimi

### Her format destekli

- PDF
- Word / DOCX
- **UYAP UDF belgeleri** — bu format rakiplerin çoğunda desteklenmez, HukukAI'de doğrudan okunur
- Taranmış belgeler

### Otomatik metin çıkarma

Bir belge yüklediğinizde sistem otomatik olarak metni çıkarır. Eğer belge taranmışsa (faks, eski kopya, vb.) OCR yöntemiyle görüntüden metin elde eder.

### Belgelerde arama

Belgelerin metin içeriğinde arama yapabilirsiniz. Uzun bir bilirkişi raporunda "bilirkişi ne demiş?" diye aratabilirsiniz.

### Kaynak sayfa takibi

Sistem her belge parçasının hangi sayfadan geldiğini bilir. Yapay zekâ bir yanıttı verirken kaynak gösterdiğinde, hangi belgenin hangi sayfasını referans aldığını görürsünüz.

### Tekrar yüklemeyi önler

Aynı belgeyi iki kez yüklerseniz sistem fark eder ve tekrar işlemez.

### Belge versiyonlama

Bir belgeyi daha iyi kalitede yeniden işlerseniz (örneğin daha iyi OCR ile), eski versiyon silinmez. Yeni versiyon yanına eklenir.

---

## UYAP ve E-Tebligat Desteği

### Sizin oturumunuz, sizin kontrolünüz

HukukAI UYAP şifrenizi veya e-Devlet bilgilerinizi **saklamaz**. UYAP işlemleri sizin oturumunuz üzerinden ve açık onayınızla yapılır.

### Yapılabilecek UYAP işlemleri

- Dosya sorgulama
- Safahat (dosya geçmişi) görüntüleme
- UYAP belgelerini indirme
- İndirilen belgeleri otomatik olarak dava dosyasına ekleme
- Belge/dilekçe gönderme — göndermeden önce özet gösterir, siz onaylarsanız gönderir

### E-Tebligat (UETS)

- E-Tebligat kutunuz taranır
- Yeni tebligatlar sisteme düşer
- Tebligattan doğabilecek süreler "onay bekliyor" olarak eklenir
- Siz onayladığınızda kesin süre olarak takip edilir

### Önemli güvenlik ilkesi

**Hiçbir UYAP işlemi arka planda, avukatın haberi olmadan yapılmaz.**

Eğer UYAP'ta bir değişiklik olursa (ekran değişirse, captcha çıkarsa, oturum düşerse), işlem durur ve size durum bildirilir. Düzeltip tekrar deneyebilirsiniz.

---

## Yapay Zekâ Destekli Çalışma

### Genel sohbet robotu değil, dosya asistanı

HukukAI'deki yapay zekâ, dava dosyasına bağlı çalışan bir yardımcıdır. Genel bilgi chat'i değildir.

### Yapabilecekleri

- **Soru-cevap:** "Bu dosyada davalının iddiası ne?" diye sorabilirsiniz, yanıt kaynak belgeyle gelir
- **Eksik belge kontrolü:** "Bu dosyada hangi belgeler eksik?" diye sorabilirsiniz
- **Dilekçe taslağı:** Dava dosyasına göre dilekçe, talep veya açıklama taslağı hazırlar — siz düzenlersiniz
- **İçtihat arama:** Yargıtay, Danıştay, Anayasa Mahkemesi kararlarını tarayabilir
- **Tarih/tutar kontrolü:** Yanıttaki tarih ve tutarları kaynak belgelerle karşılaştırır

### Temel kural: kaynaksız yanıt yok

Yapay zekâ her yanıttı verirken kaynak belge ve sayfa numarası gösterir. Eğer bir iddia kaynak belgeyle doğrulanamazsa, sistem bunu işaretler veya yanıtı reddeder.

"5 yıl" yazmış ama kaynak belgede "10 yıl" yazıyorsa, sistem bunu yakalar ve uyarır.

### Güven seviyesi

Her yanıtın bir güven seviyesi vardır:

- **Yüksek güven** — yanıt verilir
- **Orta güven** — yanıt verilir ama "kaynaklar sınırlı, kontrol edin" uyarısıyla
- **Düşük güven** — yanıt reddedilir, uydurma bilgi üretilmez

### Müvekkil verileri korunur

Yapay zekâya müvekkil kişisel verileri (isim, TCKN, adres) gitmeden önce otomatik maskelenir. Hassas işlerde veri hiç dışarı çıkmaz, yerel bilgisayarda çalışılır.

Bulut yapay zekâ kullanımı ancak uygun KVKK işleme/aktarım dayanağı kaydedildiğinde açılır. Açık rıza gereken durumlarda rıza alınır ve kaydedilir; başka bir hukuki dayanak veya standart sözleşme/güvence gerekiyorsa bu da sistemde izlenir.

---

## İçtihat ve Mevzuat Araştırması

### Kamuya açık kaynaklar

- Yargıtay kararları
- Danıştay kararları
- Anayasa Mahkemesi kararları
- Emsal kararlar
- Mevzuat.gov.tr kaynakları

### Emsal sabitleme

Beğendiğiniz veya kullanmak istediğiniz bir kararı kendi çalışma alanınıza sabitleyebilirsiniz. Böylece daha sonra dilekçe hazırlarken veya dosya analizinde kolayca erişebilirsiniz.

### Güncellik uyarısı

Eğer bir karara dayanırken o kararın dayandığı madde yürürlükten kalkmışsa, sistem bunu işaretler. Eski maddeye dayanarak yanlış bir dilekçe yazmayı önler.

---

## Finansal Takip

### Dosya bazlı finans

Her dava dosyası altında finansal kayıtlar tutulabilir:

- Vekalet ücreti
- Masraf avansı
- Harç ve giderler
- Tahsilatlar
- Müvekkil veya dosya bazlı bakiye

### Kuruş hassasiyeti

Tüm tutarlar kuruş olarak tutulur. Yuvarlama hatası yoktur.

### Silinmez kayıt

Finansal kayıtlar silinmez. Hatalı bir işlem yapılırsa düzeltme kaydı oluşturulur (ters kayıt). Bu sayede finans geçmişi denetlenebilir ve güvenilirdir.

---

## Güvenlik, KVKK ve Denetim

### Veriler nerede?

- Varsayılan olarak Avrupa Birliği bölgesindeki sunucularda tutulur; bu iddia "Türkiye'de barındırma" değil, gerekli KVKK sözleşme/aydınlatma/aktarım dayanakları tamamlandığında **KVKK-uyumlu olacak şekilde tasarlanmış EU-hosted** modeldir.
- Kurumsal müşteriler için Türkiye'de özel kurulum seçeneği planlanır

### Kim neyi görebilir?

- Her kullanıcı yalnızca kendi bürosuna ait verilere erişir
- Başka büronun verisini görme ihtimali yoktur (veritabanı seviyesinde engelli)

### Her işlem kayıt altında

Şu işlemler denetim kaydına yazılır:

- Dosya oluşturma veya silme
- Belge indirme veya dışa aktarma
- UYAP işlemi onaylama
- Yapay zekâ sorgusu çalıştırma
- Finansal kayıt oluşturma
- Kullanıcı yetkisi değiştirme

Bu kayıtlar değiştirilemez.

### KVKK uyumu

- Bulut yapay zekâ için gerekli KVKK işleme/aktarım dayanağı, politika sürümü, sağlayıcı ve bölge kaydedilir; açık rıza gerekiyorsa ayrıca rıza kaydı tutulur
- Kişisel veriler yapay zekâya gönderilmeden önce maskelenir
- KVKK gereği imha süresi dolan veriler planlı olarak silinir
- Hukuki bekletme yükümlülüğü varsa silme engellenir
- Müvekkil verilerini istemesi halinde tek tıkla dışa aktarılabilir

---

## Raporlama

Büronun genel durumunu görebilmek için raporlar:

- **Süre risk raporu** — hangi süreler yaklaşıyor, hangileri riskli
- **Duruşma takvimi** — bugünkü ve haftalık duruşmalar
- **Personel iş yükü** — hangi avukat/stajyer ne kadar iş üstleniyor
- **Müvekkil portföyü** — müvekkil başına dosya sayısı ve durum
- **Dosya finansal özeti** — dosya bazlı gelir/gider/bakiye
- **Eksik belge listesi** — hangi dosyalarda eksik belge var

Bu raporlar sayesinde sadece tek tek dosyalara değil, tüm büronun iş yüküne bakabilirsiniz.

---

## Sırasıyla Ne Geliyor?

Sistem aşama aşama geliştirilecektir:

### Aşama 1 — Temel Sistem
Güvenli giriş, kullanıcı ve yetki yönetimi, denetim kaydı, altyapı.

### Aşama 2 — Dava Yönetimi
Müvekkil, dava dosyası, taraflar, mahkeme bilgileri, duruşmalar, süreler, görevler, notlar.

### Aşama 3 — Belge Yönetimi
Belge yükleme, PDF/DOCX/UDF okuma, OCR, belge içi arama, kaynak sayfa takibi.

### Aşama 4 — İçtihat ve Mevzuat
Yargı kararları arama, mevzuat arama, emsal sabitleme, güncellik kontrolü.

### Aşama 5 — Yapay Zekâ
Kaynaklı soru-cevap, eksik belge kontrolü, dilekçe taslağı, cevap doğrulama.

### Aşama 6 — UYAP ve E-Tebligat
Portal asistanı, belge gönderme, e-Tebligat alma, kullanıcı onaylı işlemler.

### Aşama 7 — Raporlama ve Uyumluluk
Raporlar, KVKK veri dışa aktarma, veri saklama/imha süreçleri, yedekleme testleri.

**İcra takibi** mimaride hazırdır ama ilk sürümde aktif değildir. Dava yönetimi doğrulandıktan sonra açılır.

---

## Avukata Pratik Faydası

- Dosya bilgileri dağınık yerlerde (telefon, e-posta, excel, kağıt) tutulmaz — hepsi tek yerde
- Süre ve duruşma kaçırma riski azalır
- UYAP'tan belge alma ve dosyaya ekleme işleri hızlanır
- Uzun belgelerde arama ve inceleme süresi kısalır
- Dilekçe hazırlığında kaynaklı taslak desteği alırsınız
- Ekip içi görev dağılımı ve sorumluluk netleşir
- Müvekkil, dosya ve finans takibi tek sistemde toplanır
- Her işlem denetlenebilir — "kim ne zaman ne yaptı" sorusuna cevap vardır
