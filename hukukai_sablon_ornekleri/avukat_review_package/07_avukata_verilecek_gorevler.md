# Avukata Verilecek Görevler

Bu dosya, SPEC-014 ve SPEC-013 için avukattan beklenen somut dönüşleri listeler.

## A. SPEC-014 - Dilekçe Şablonları

Lütfen aşağıdaki MVP şablonlarının her biri için `03_SPEC-014_sablon_cevap_formu.md`
dosyasını doldurunuz:

1. Genel dava dilekçesi
2. Cevap dilekçesi
3. Bilirkişi raporuna itiraz dilekçesi
4. Hukuk istinaf dilekçesi
5. İşçilik alacakları dava dilekçesi

Her şablon için özellikle şu kararlar gereklidir:

- Zorunlu bölümler doğru mu, eksik veya fazla bölüm var mı?
- Hangi alanlar export öncesi mutlaka avukat tarafından kontrol edilmelidir?
- Hangi alanlar AI tarafından yalnızca taslak metin olarak hazırlanabilir?
- AI'ın kesinlikle karar vermemesi gereken alanlar doğru ayrılmış mı?
- Export blocker alanları yeterli mi?
- Şablon MVP için kullanılabilir mi, yoksa revizyon veya mevzuat/içtihat kontrolü gerekir mi?
- Üretim kullanımında gösterilecek hukuki uyarılar ve kullanıcı sorumluluk beyanı ne olmalıdır?

## B. SPEC-014 - Anonimleştirilmiş Örnek Dilekçeler

Üretim aktivasyonu için her MVP şablonu bakımından avukat tarafından uygun görülen
anonimleştirilmiş gerçek örneklere ihtiyaç vardır.

Beklenen minimum teslim:

- Her MVP şablonu için önerilen sayı: 3-5 anonimleştirilmiş gerçek örnek.
- Eğer 3-5 örnek mümkün değilse, MVP için kabul edilebilir minimum sayı ve gerekçesi.
- Özellikle `genel dava dilekçesi` için en az bir gerçek anonim örnek.
- Her örnek için anonimleştirme kontrolü ve kullanım kapsamı notu.

Her örnek için beklenen metadata `05_ornek_dilekce_talep_listesi.md` dosyasında yer alır.

## C. SPEC-013 - Süre Hesaplama Kuralları

Lütfen `04_SPEC-013_sure_cevap_formu.md` dosyasındaki HMK, CMK, İYUK ve İİK süre
başlıklarını inceleyiniz.

Özellikle beklenen kararlar:

- Her kuralın resmi mevzuat kaynağıyla doğrulanması.
- Sürenin başlangıç günü hesaba katılır mı?
- Son gün hafta sonu veya resmi tatile denk gelirse süre nasıl uzar?
- Adli tatil HMK, CMK, İYUK ve İİK bakımından nasıl uygulanır?
- E-tebligat bakımından esas alınacak tebliğ tarihi nasıl belirlenir?
- HMK cevap, istinaf, temyiz ve bilirkişi itiraz süreleri doğru mu?
- CMK istinaf/temyiz bakımından 2024-06-01 öncesi ve sonrası ayrım doğru mu?
- İYUK 10, İYUK 11, idare mahkemesi, vergi mahkemesi, istinaf ve özel kanun süreleri doğru mu?
- İİK sürelerinde adli tatil ve özel istisna yaklaşımı doğru mu?

## D. SPEC-013 - Senaryo ve Fixture Onayı

Lütfen ana dokümandaki süre senaryolarını ayrıca değerlendiriniz:

- SCN-001 - SCN-024 genel süre senaryoları
- IYUK-001 - IYUK-018 idari yargı fixture seti

Üretim aktivasyonu için hedeflenen çıktı 20-50 adet avukat onaylı süre hesaplama
senaryosudur. Mevcut senaryolardan hangilerinin onaylandığını ve hangi ek senaryoların
gerekli olduğunu belirtiniz.

Her senaryo için beklenen dönüş:

- Onaylandı / revize edilmeli / yanlış
- Yanlışsa doğru son tarih ve hukuki dayanak
- Eksik edge-case varsa önerilen yeni senaryo

## E. İnceleme Metadata ve Nihai Karar

Lütfen inceleme sonunda `06_inceleme_metadata_formu.md` dosyasını doldurunuz.

Nihai karar şu alanları açıkça içermelidir:

- İnceleyen avukat adı soyadı
- Baro sicil numarası veya kurum içi reviewer ID
- İnceleme tarihi
- İncelenen doküman versiyonu
- Onay kapsamı
- Kontrol edilen mevzuat, içtihat ve uygulama kaynakları
- Şablonlar için genel karar
- Süre hesaplama kuralları için genel karar
- Üretim kullanımı için karar
- Varsa çekinceler, sınırlı onay notları ve revizyon şartları
