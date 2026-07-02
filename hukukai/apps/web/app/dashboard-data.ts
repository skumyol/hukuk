export type Tone = "neutral" | "success" | "warning" | "danger" | "info";

export type DashboardMetric = {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
};

export type WorkItem = {
  id: string;
  title: string;
  matter: string;
  owner: string;
  due: string;
  source: "manual" | "UYAP" | "UETS" | "AI";
  confirmation: "confirmed" | "needs_review";
  risk: "normal" | "today" | "t1" | "t3" | "overdue";
};

export type Hearing = {
  time: string;
  matter: string;
  court: string;
  owner: string;
  prep: "Hazır" | "Eksik belge" | "Ara karar bekliyor";
};

export type UyapJob = {
  kind: string;
  matter: string;
  summary: string;
  status: "awaiting_user" | "failed_retryable" | "running";
  audit: string;
};

export type AiReview = {
  title: string;
  matter: string;
  state: "warning" | "rejected" | "verified";
  citation: string;
};

export type MatterRow = {
  title: string;
  client: string;
  court: string;
  fileNo: string;
  owner: string;
  status: string;
  hearing: string;
  deadline: string;
  risk: "low" | "medium" | "high";
  uyap: string;
  lastAction: string;
};

export type DeadlineRow = {
  label: string;
  matter: string;
  due: string;
  source: "manual" | "UYAP" | "UETS" | "AI";
  confirmation: "confirmed" | "needs_review";
  basis: string;
  owner: string;
  status: "today" | "t1" | "t3" | "t7" | "overdue";
};

export type DocumentRow = {
  title: string;
  matter: string;
  source: "upload" | "UYAP" | "UETS" | "generated";
  type: "PDF" | "UDF" | "DOCX" | "scanned";
  status: "ready" | "processing" | "needs_review" | "failed";
  ocr: string;
  citation: string;
};

export type SettingSection = {
  title: string;
  description: string;
  state: "available" | "restricted" | "needs_confirmation";
};

export const navItems = [
  { route: "/", label: "Operasyon Paneli" },
  { route: "/davalar", label: "Davalar" },
  { route: "/sureler", label: "Süreler" },
  { route: "/durusmalar", label: "Duruşmalar" },
  { route: "/belgeler", label: "Belgeler" },
  { route: "/uyap-isleri", label: "UYAP İşleri" },
  { route: "/ai", label: "AI Çalışma Alanı" },
  { route: "/bildirimler", label: "Bildirimler" },
  { route: "/raporlar", label: "Raporlar" },
  { route: "/ayarlar", label: "Ayarlar" },
] as const;

export const metrics: DashboardMetric[] = [
  { label: "Açık dava", value: "84", detail: "12 dosyada bu hafta işlem var", tone: "info" },
  {
    label: "Bugünkü duruşma",
    value: "5",
    detail: "2 hazırlık eksikliği görünüyor",
    tone: "warning",
  },
  { label: "Riskli süre", value: "7", detail: "3 adet T-1 veya bugün", tone: "danger" },
  {
    label: "Onay bekleyen UYAP işi",
    value: "3",
    detail: "1 başarısız, yeniden denenebilir",
    tone: "warning",
  },
];

export const workQueue: WorkItem[] = [
  {
    id: "wq-001",
    title: "İstinaf süresi bugün bitiyor",
    matter: "Kaya İnşaat / Alacak davası",
    owner: "Av. Deniz Aksoy",
    due: "Bugün 17:00",
    source: "UYAP",
    confirmation: "needs_review",
    risk: "overdue",
  },
  {
    id: "wq-002",
    title: "Ara karar gereği bilirkişi avansı",
    matter: "Eren Tekstil / Tazminat",
    owner: "Stj. Mert Uçar",
    due: "Yarın 12:00",
    source: "manual",
    confirmation: "confirmed",
    risk: "t1",
  },
  {
    id: "wq-003",
    title: "UETS tebligatı süre önerisi üretti",
    matter: "Acar Lojistik / İş davası",
    owner: "Av. Selin Topal",
    due: "T-3",
    source: "UETS",
    confirmation: "needs_review",
    risk: "t3",
  },
  {
    id: "wq-004",
    title: "Duruşma öncesi eksik delil listesi",
    matter: "Yılmaz / Tahliye",
    owner: "Katip Elif Arı",
    due: "Perşembe",
    source: "AI",
    confirmation: "needs_review",
    risk: "normal",
  },
];

export const hearings: Hearing[] = [
  {
    time: "09:40",
    matter: "Yılmaz / Tahliye",
    court: "İstanbul 12. Sulh Hukuk",
    owner: "Av. Deniz Aksoy",
    prep: "Eksik belge",
  },
  {
    time: "11:15",
    matter: "Acar Lojistik / İş davası",
    court: "Bakırköy 6. İş Mah.",
    owner: "Av. Selin Topal",
    prep: "Hazır",
  },
  {
    time: "14:30",
    matter: "Kaya İnşaat / Alacak davası",
    court: "Ankara 4. Asliye Tic.",
    owner: "Av. Deniz Aksoy",
    prep: "Ara karar bekliyor",
  },
];

export const uyapJobs: UyapJob[] = [
  {
    kind: "Belge gönderimi",
    matter: "Kaya İnşaat / Alacak davası",
    summary: "İstinaf dilekçesi ve ekleri gönderilecek",
    status: "awaiting_user",
    audit: "Avukat onayı ve işlem makbuzu zorunlu",
  },
  {
    kind: "Safahat sorgusu",
    matter: "Eren Tekstil / Tazminat",
    summary: "Oturum zaman aşımı nedeniyle tamamlanmadı",
    status: "failed_retryable",
    audit: "Yeniden deneme helper oturumuyla kayıtlanacak",
  },
  {
    kind: "Duruşma listesi",
    matter: "Büro geneli",
    summary: "Bugünkü duruşmalar helper tarafından okunuyor",
    status: "running",
    audit: "Okuma işlemi, UYAP yazma etkisi yok",
  },
];

export const aiReviews: AiReview[] = [
  {
    title: "Atıfsız süre yorumu reddedildi",
    matter: "Acar Lojistik / İş davası",
    state: "rejected",
    citation: "Kaynak belge bulunamadı",
  },
  {
    title: "Eksik ek önerisi avukat incelemesi bekliyor",
    matter: "Yılmaz / Tahliye",
    state: "warning",
    citation: "UDF s. 3, paragraf 2",
  },
  {
    title: "Dilekçe taslağı kaynaklarla doğrulandı",
    matter: "Kaya İnşaat / Alacak davası",
    state: "verified",
    citation: "PDF s. 12-14",
  },
];

export const matterRows: MatterRow[] = [
  {
    title: "Kaya İnşaat / Alacak davası",
    client: "Kaya İnşaat A.Ş.",
    court: "Ankara 4. Asliye Ticaret",
    fileNo: "2025/184 E.",
    owner: "Av. Deniz Aksoy",
    status: "Aktif",
    hearing: "Bugün 14:30",
    deadline: "Bugün 17:00",
    risk: "high",
    uyap: "Onay bekliyor",
    lastAction: "İstinaf taslağı kontrol edildi",
  },
  {
    title: "Acar Lojistik / İş davası",
    client: "Acar Lojistik Ltd.",
    court: "Bakırköy 6. İş Mah.",
    fileNo: "2024/921 E.",
    owner: "Av. Selin Topal",
    status: "Aktif",
    hearing: "Bugün 11:15",
    deadline: "T-3",
    risk: "medium",
    uyap: "Senkron",
    lastAction: "UETS süre önerisi oluştu",
  },
  {
    title: "Yılmaz / Tahliye",
    client: "M. Yılmaz",
    court: "İstanbul 12. Sulh Hukuk",
    fileNo: "2026/42 E.",
    owner: "Av. Deniz Aksoy",
    status: "Aktif",
    hearing: "Bugün 09:40",
    deadline: "T-7",
    risk: "medium",
    uyap: "Eksik belge",
    lastAction: "Delil listesi işaretlendi",
  },
];

export const deadlineRows: DeadlineRow[] = [
  {
    label: "İstinaf başvuru süresi",
    matter: "Kaya İnşaat / Alacak davası",
    due: "Bugün 17:00",
    source: "UYAP",
    confirmation: "needs_review",
    basis: "HMK m. 345, tebliğ tarihi UETS",
    owner: "Av. Deniz Aksoy",
    status: "today",
  },
  {
    label: "Bilirkişi avansı yatırma",
    matter: "Eren Tekstil / Tazminat",
    due: "Yarın 12:00",
    source: "manual",
    confirmation: "confirmed",
    basis: "Ara karar, duruşma tutanağı",
    owner: "Stj. Mert Uçar",
    status: "t1",
  },
  {
    label: "Cevap dilekçesi kontrolü",
    matter: "Acar Lojistik / İş davası",
    due: "3 gün",
    source: "UETS",
    confirmation: "needs_review",
    basis: "Tebligat tarihi doğrulanacak",
    owner: "Av. Selin Topal",
    status: "t3",
  },
];

export const documentRows: DocumentRow[] = [
  {
    title: "İstinaf dilekçesi taslağı",
    matter: "Kaya İnşaat / Alacak davası",
    source: "generated",
    type: "DOCX",
    status: "needs_review",
    ocr: "-",
    citation: "PDF s. 12-14",
  },
  {
    title: "Ara karar tutanağı",
    matter: "Eren Tekstil / Tazminat",
    source: "UYAP",
    type: "UDF",
    status: "ready",
    ocr: "98%",
    citation: "UDF s. 2",
  },
  {
    title: "Tebligat mazbatası",
    matter: "Acar Lojistik / İş davası",
    source: "UETS",
    type: "PDF",
    status: "processing",
    ocr: "72%",
    citation: "OCR düşük güven",
  },
];

export const settingSections: SettingSection[] = [
  {
    title: "Kullanıcılar ve roller",
    description: "Avukat, katip, stajyer, muhasebe ve admin yetkileri.",
    state: "available",
  },
  {
    title: "Helper eşleştirme",
    description: "Loopback token, helper sürümü ve UYAP yetenekleri.",
    state: "needs_confirmation",
  },
  {
    title: "AI sağlayıcı ve işleme dayanağı",
    description: "Veri sınıfına göre maskeleme, bölge ve provider seçimi.",
    state: "restricted",
  },
  {
    title: "Veri dışa aktarma / imha",
    description: "KVKK talepleri, audit ve legal hold kontrolleri.",
    state: "restricted",
  },
];

export const scaffoldScreens = {
  "/davalar": {
    title: "Davalar",
    purpose: "Dosyaları tara, filtrele ve çalışma alanına geç.",
    primaryState: "Zorunlu kolonlar ve filtrelerle yoğun tablo taslağı.",
  },
  "/sureler": {
    title: "Süreler",
    purpose: "Kaynak ve onay görünürlüğüyle kaçan süreleri önle.",
    primaryState: "Risk gruplu liste, tablo ve takvim kontrolleri hazırlandı.",
  },
  "/durusmalar": {
    title: "Duruşmalar",
    purpose: "Bugünkü ve haftalık duruşma hazırlığını izle.",
    primaryState: "Bugün, hafta, takvim ve tablo görünümleri temsil edildi.",
  },
  "/belgeler": {
    title: "Belgeler",
    purpose: "Belgeleri, OCR güvenini, metaveriyi, atıfları ve AI notlarını denetle.",
    primaryState: "Üç kolonlu belge çalışma alanı taslağı.",
  },
  "/uyap-isleri": {
    title: "UYAP İşleri",
    purpose: "UYAP-adjacent işleri güvenli biçimde incele ve onayla.",
    primaryState: "Kullanıcı bekleyen, çalışan, başarısız ve tamamlanan kuyruklar görünür.",
  },
  "/ai": {
    title: "AI Çalışma Alanı",
    purpose: "Dosya bağlamında kaynaklı hukuki yardım kullan.",
    primaryState: "Doğrulandı, uyarı ve reddedildi cevap durumları hazırlandı.",
  },
  "/raporlar": {
    title: "Raporlar",
    purpose: "Büro düzeyinde operasyonel görünümü incele.",
    primaryState:
      "Süre, duruşma, iş yükü, UYAP, AI ve finans raporları ana hatlarıyla yerleştirildi.",
  },
  "/bildirimler": {
    title: "Bildirimler",
    purpose:
      "Süre ve duruşma uyarıları, sistem bildirimleri, bildirim tercihleri ve takvim aboneliği.",
    primaryState: "In-app bildirimler, tercihler ve iCal takvim entegrasyonu.",
  },
  "/ayarlar": {
    title: "Ayarlar",
    purpose:
      "Kullanıcıları, büro profilini, helper eşleşmesini, bildirimleri, AI ve denetim ayarlarını yönet.",
    primaryState: "Rol kısıtlı ayarlar ve onay durumları hazırlandı.",
  },
} as const;
