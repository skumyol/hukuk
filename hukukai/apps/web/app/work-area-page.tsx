import Link from "next/link";
import { AppShell, DocketRail, SourceBadge, StatusBadge } from "./app-shell";
import {
  deadlineRows,
  documentRows,
  matterRows,
  scaffoldScreens,
  settingSections,
  uyapJobs,
  workQueue,
} from "./dashboard-data";
import { MockDataUnavailable, mockDataEnabled } from "./mock-mode";
import { EmptyPermissionFailureStates, ScreenStateGrid, SkeletonRows } from "./state-surfaces";

type ScaffoldRoute = keyof typeof scaffoldScreens;

const stateLabels: Record<string, string> = {
  loading: "Yükleniyor",
  empty: "Boş durum",
  permission_denied: "Yetki yok",
  needs_review: "İnceleme gerekli",
  failed_retryable: "Yeniden denenebilir hata",
  partial_data: "Kısmi veri",
};

export function WorkAreaPage({ route }: { route: ScaffoldRoute }) {
  const screen = scaffoldScreens[route];

  if (!mockDataEnabled) {
    return (
      <AppShell activeRoute={route}>
        <main className="page-frame" aria-label={screen.title}>
          <section className="page-heading">
            <div>
              <h1>{screen.title}</h1>
              <p>{screen.purpose}</p>
            </div>
            <StatusBadge tone="warning">API adaptörü bekleniyor</StatusBadge>
          </section>
          <MockDataUnavailable surface={screen.title} />
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell activeRoute={route}>
      <main className="page-frame" aria-label={screen.title}>
        <section className="page-heading">
          <div>
            <h1>{screen.title}</h1>
            <p>{screen.purpose}</p>
          </div>
          <StatusBadge tone="info">Ön yüz taslağı</StatusBadge>
        </section>

        <section className="state-strip" aria-label="Ekran durumları">
          {Object.keys(stateLabels).map((state) => (
            <span key={state}>{stateLabels[state]}</span>
          ))}
        </section>

        <ScreenStateGrid />
        <RouteSurface route={route} title={screen.primaryState} />
      </main>
    </AppShell>
  );
}

function RouteSurface({ route, title }: { route: ScaffoldRoute; title: string }) {
  if (route === "/davalar") return <MattersSurface title={title} />;
  if (route === "/sureler") return <DeadlinesSurface title={title} />;
  if (route === "/durusmalar") return <HearingsSurface title={title} />;
  if (route === "/belgeler") return <DocumentsSurface title={title} />;
  if (route === "/uyap-isleri") return <UyapSurface title={title} />;
  if (route === "/ai") return <AiSurface title={title} />;
  if (route === "/raporlar") return <ReportsSurface title={title} />;
  if (route === "/ayarlar") return <SettingsSurface title={title} />;
  return null;
}

function SurfaceHeader({ title }: { title: string }) {
  return (
    <div className="panel-header">
      <div>
        <h2>{title}</h2>
        <p>Statik arayüz. API, yetkiler ve işlemler sözleşmeler netleşince bağlanacak.</p>
      </div>
      <button className="secondary-button" type="button">
        Filtreler
      </button>
    </div>
  );
}

function MattersSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      <div className="filter-bar" role="toolbar" aria-label="Dava filtreleri">
        {["Durum", "Avukat", "Mahkeme", "Risk", "Süre durumu", "UYAP"].map((filter) => (
          <button className="filter-chip" key={filter} type="button">
            {filter}
          </button>
        ))}
      </div>
      <MattersTable />
      <EmptyPermissionFailureStates />
    </section>
  );
}

function DeadlineTable() {
  return (
    <div className="table-wrap">
      <table className="data-table data-table--compact">
        <thead>
          <tr>
            <th>Etiket</th>
            <th>Dosya</th>
            <th>Vade</th>
            <th>Kaynak</th>
            <th>Onay</th>
            <th>Dayanak</th>
            <th>Sorumlu</th>
            <th>İşlem</th>
          </tr>
        </thead>
        <tbody>
          {deadlineRows.map((deadline) => (
            <tr key={deadline.label}>
              <td>
                <strong>{deadline.label}</strong>
                <span>{deadline.status}</span>
              </td>
              <td>{deadline.matter}</td>
              <td className="mono">{deadline.due}</td>
              <td>
                <SourceBadge source={deadline.source} />
              </td>
              <td>
                <StatusBadge tone={deadline.confirmation === "confirmed" ? "success" : "warning"}>
                  {deadline.confirmation}
                </StatusBadge>
              </td>
              <td>{deadline.basis}</td>
              <td>{deadline.owner}</td>
              <td>
                <button className="table-action" type="button">
                  Hesap adımları
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DeadlinesSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      {/* biome-ignore lint/a11y/useSemanticElements: intentional div */}
      <div className="mode-switch" role="group" aria-label="Süre görünümü">
        {["Tablo", "Takvim", "Risk grupları"].map((mode, index) => (
          <button
            className="mode-button"
            data-active={index === 0 || undefined}
            aria-pressed={index === 0 || undefined}
            key={mode}
            type="button"
          >
            {mode}
          </button>
        ))}
      </div>
      <DeadlineTable />
      <div className="calculation-panel">
        <h3>Hesaplama adımları</h3>
        <ol>
          <li>Tebliğ tarihi UETS kaynağından önerildi.</li>
          <li>HMK m. 345 kuralı seçildi.</li>
          <li>Hafta sonu/tatil kontrolü backend kural motoruna bırakıldı.</li>
        </ol>
      </div>
    </section>
  );
}

function HearingsSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      {/* biome-ignore lint/a11y/useSemanticElements: intentional div */}
      <div className="mode-switch" role="group" aria-label="Duruşma görünümü">
        {["Bugün", "Hafta", "Takvim", "Tablo"].map((mode, index) => (
          <button
            className="mode-button"
            data-active={index === 0 || undefined}
            aria-pressed={index === 0 || undefined}
            key={mode}
            type="button"
          >
            {mode}
          </button>
        ))}
      </div>
      <div className="route-pad compact-list">
        {workQueue.slice(0, 3).map((item, index) => (
          <div className="compact-row" key={item.id}>
            <span className="time-pill">{["09:40", "11:15", "14:30"][index]}</span>
            <div>
              <strong>{item.matter}</strong>
              <span>{item.owner} · hazırlık durumu ve ilgili belgeler</span>
            </div>
            <button className="table-action" type="button">
              Ara karar ekle
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function DocumentsSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      <div className="document-workbench document-workbench--standalone">
        <aside className="panel document-list">
          <h2>Belge listesi</h2>
          {documentRows.map((doc) => (
            <article className="document-row" key={doc.title}>
              <strong>{doc.title}</strong>
              <span>{doc.matter}</span>
              <SourceBadge source={doc.source} />
            </article>
          ))}
        </aside>
        <section className="panel document-viewer">
          <div className="viewer-page">
            <span className="mono">Viewer placeholder · SPEC-010</span>
            <p>PDF.js bağlandığında sayfa, snippet ve citation chip hedefleri burada çalışacak.</p>
            <button className="citation-chip" type="button">
              Exact source: UDF s. 2
            </button>
          </div>
        </section>
        <aside className="panel document-meta">
          <h2>Metaveri</h2>
          <StatusBadge tone="warning">OCR düşük güven</StatusBadge>
          <p>
            İşleniyor, hazır, inceleme gerekli ve başarısız durumları belge listesinde görünür
            kalır.
          </p>
        </aside>
      </div>
    </section>
  );
}

function UyapSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      <div className="uyap-layout">
        <div className="queue-list">
          {uyapJobs.map((job) => (
            <article className="queue-row" key={`${job.kind}-${job.matter}`}>
              <DocketRail tone={job.status === "failed_retryable" ? "danger" : "warning"} />
              <div>
                <strong>{job.kind}</strong>
                <span>{job.matter}</span>
              </div>
              <p>{job.summary}</p>
              <StatusBadge tone={job.status === "failed_retryable" ? "danger" : "warning"}>
                {job.status}
              </StatusBadge>
            </article>
          ))}
        </div>
        <aside className="confirmation-panel">
          <h3>UYAP gönderim onayı</h3>
          <dl>
            <div>
              <dt>İşlem</dt>
              <dd>İstinaf dilekçesi ve ekleri gönderilecek</dd>
            </div>
            <div>
              <dt>Dosya</dt>
              <dd>Kaya İnşaat / Alacak davası</dd>
            </div>
            <div>
              <dt>UYAP yazma etkisi</dt>
              <dd>Var · kullanıcı oturumu ile yapılır</dd>
            </div>
            <div>
              <dt>Denetim sonucu</dt>
              <dd>Onaylayan, zaman ve makbuz hash'i kaydedilir</dd>
            </div>
          </dl>
          <button className="primary-button" type="button">
            UYAP gönderimini onayla
          </button>
        </aside>
      </div>
    </section>
  );
}

function AiSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      <div className="ai-workspace">
        {/* biome-ignore lint/a11y/useSemanticElements: intentional div */}
        <div className="mode-switch mode-switch--vertical" role="group" aria-label="AI modları">
          {["Soru-cevap", "Eksik belge", "Dilekçe taslağı", "İçtihat/mevzuat"].map(
            (mode, index) => (
              <button
                className="mode-button"
                data-active={index === 0 || undefined}
                aria-pressed={index === 0 || undefined}
                key={mode}
                type="button"
              >
                {mode}
              </button>
            ),
          )}
        </div>
        <article className="ai-answer">
          <StatusBadge tone="success">verified</StatusBadge>
          <h3>Kaynaklı yanıt</h3>
          <p>
            Yanıt, özel dosya verisi maskelendikten sonra üretilir ve her iddia citation chip ile
            gelir.
          </p>
          <div className="citation-row">
            <button className="citation-chip" type="button">
              PDF s. 12
            </button>
            <button className="citation-chip" type="button">
              UDF s. 2
            </button>
            <button className="citation-chip citation-chip--warning" type="button">
              low confidence
            </button>
          </div>
        </article>
        <article className="ai-answer ai-answer--refusal">
          <StatusBadge tone="danger">refused</StatusBadge>
          <h3>Atıfsız cevap reddedildi</h3>
          <p>Özel dosya bağlamında sıfır atıflı yanıt sonuç olarak gösterilmez.</p>
        </article>
      </div>
    </section>
  );
}

function ReportsSurface({ title }: { title: string }) {
  const reports = [
    "Süre riski",
    "Duruşma yükü",
    "Personel iş yükü",
    "Dosya durumu",
    "UYAP geçmişi",
    "Belge hataları",
    "Finans özeti",
  ];
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      <div className="report-grid">
        {reports.map((report) => (
          <article className="report-card" key={report}>
            <h3>{report}</h3>
            <SkeletonRows rows={3} />
            <button className="secondary-button" type="button">
              Yetki kontrolüyle dışa aktar
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function SettingsSurface({ title }: { title: string }) {
  return (
    <section className="panel panel--flush">
      <SurfaceHeader title={title} />
      <div className="settings-list">
        {settingSections.map((section) => (
          <article className="settings-row" key={section.title}>
            <div>
              <h3>{section.title}</h3>
              <p>{section.description}</p>
            </div>
            <StatusBadge
              tone={
                section.state === "available"
                  ? "success"
                  : section.state === "needs_confirmation"
                    ? "warning"
                    : "danger"
              }
            >
              {section.state}
            </StatusBadge>
          </article>
        ))}
      </div>
    </section>
  );
}

function MattersTable() {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Dosya</th>
            <th>Müvekkil</th>
            <th>Mahkeme</th>
            <th>Esas no</th>
            <th>Sorumlu</th>
            <th>Sonraki duruşma</th>
            <th>En yakın süre</th>
            <th>Risk</th>
            <th>UYAP</th>
          </tr>
        </thead>
        <tbody>
          {matterRows.map((matter) => (
            <tr key={matter.fileNo}>
              <td>
                <Link className="table-link" href="/davalar/kaya-insaat">
                  <strong>{matter.title}</strong>
                  <span>{matter.lastAction}</span>
                </Link>
              </td>
              <td>{matter.client}</td>
              <td>{matter.court}</td>
              <td className="mono">{matter.fileNo}</td>
              <td>{matter.owner}</td>
              <td>{matter.hearing}</td>
              <td>{matter.deadline}</td>
              <td>
                <StatusBadge tone={matter.risk === "high" ? "danger" : "warning"}>
                  {matter.risk}
                </StatusBadge>
              </td>
              <td>{matter.uyap}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
