import Link from "next/link";
import { AppShell, DocketRail, SourceBadge, StatusBadge } from "./app-shell";
import { aiReviews, deadlineRows, documentRows, hearings, matterRows } from "./dashboard-data";
import { MockDataUnavailable, mockDataEnabled } from "./mock-mode";

const tabs = [
  ["Özet", "/davalar/kaya-insaat"],
  ["Belgeler", "/davalar/kaya-insaat/belgeler"],
  ["Süreler", "/davalar/kaya-insaat/sureler"],
  ["Duruşmalar", "/davalar/kaya-insaat/durusmalar"],
  ["Görevler", "/davalar/kaya-insaat/gorevler"],
  ["Notlar", "/davalar/kaya-insaat/notlar"],
  ["Finans", "/davalar/kaya-insaat/finans"],
  ["AI", "/davalar/kaya-insaat/ai"],
  ["Denetim", "/davalar/kaya-insaat#denetim"],
] as const;

export function MatterWorkspace({ activeTab = "Özet" }: { activeTab?: string }) {
  if (!mockDataEnabled) {
    return (
      <AppShell activeRoute="/davalar">
        <main className="page-frame page-frame--wide">
          <section className="page-heading">
            <div>
              <h1>Dava çalışma alanı</h1>
              <p>Gerçek matter API adaptörü bağlanmadan örnek dosya verisi gösterilmez.</p>
            </div>
            <StatusBadge tone="warning">API adaptörü bekleniyor</StatusBadge>
          </section>
          <MockDataUnavailable surface="Dava çalışma alanı" />
        </main>
      </AppShell>
    );
  }

  const matter = matterRows[0];

  return (
    <AppShell activeRoute="/davalar">
      <main className="page-frame page-frame--wide">
        <section className="matter-header">
          <DocketRail tone="danger" />
          <div>
            <span className="mono">{matter.fileNo}</span>
            <h1>{matter.title}</h1>
            <p>
              {matter.client} · {matter.court} · Sorumlu {matter.owner}
            </p>
          </div>
          <div className="matter-header-actions">
            <StatusBadge tone="danger">Yüksek risk</StatusBadge>
            <StatusBadge tone="warning">UYAP onayı bekliyor</StatusBadge>
          </div>
        </section>

        <nav className="tab-strip" aria-label="Dava çalışma alanı sekmeleri">
          {tabs.map(([label, href]) => (
            <Link
              className="tab-item"
              data-active={activeTab === label || undefined}
              href={href}
              key={label}
            >
              {label}
            </Link>
          ))}
        </nav>

        <section className="matter-layout">
          <div className="matter-main">
            {activeTab === "Belgeler" ? <DocumentWorkbench /> : null}
            {activeTab === "Süreler" ? <DeadlineWorkbench /> : null}
            {activeTab === "Duruşmalar" ? <HearingWorkbench /> : null}
            {activeTab === "Görevler" ? <TaskWorkbench /> : null}
            {activeTab === "Notlar" ? <NotesWorkbench /> : null}
            {activeTab === "Finans" ? <FinanceWorkbench /> : null}
            {activeTab === "AI" ? <AiWorkbench /> : null}
            {activeTab === "Özet" ? <SummaryWorkbench /> : null}
          </div>
          <aside className="matter-side">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Risk ve sonraki işlem</h2>
                  <p>Detay açmadan karar verilecek alan.</p>
                </div>
              </div>
              <div className="fact-stack">
                <Fact label="Sonraki süre" value="Bugün 17:00 · needs_review" tone="danger" />
                <Fact label="UYAP durumu" value="Belge gönderimi onay bekliyor" tone="warning" />
                <Fact label="AI durumu" value="1 reddedildi, 1 inceleme gerekli" tone="warning" />
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>AI alıntıları</h2>
                  <p>Sadece kaynaklı yanıtlar kullanılabilir.</p>
                </div>
              </div>
              <div className="compact-list">
                {aiReviews.map((review) => (
                  <div className="compact-row compact-row--stacked" key={review.title}>
                    <div>
                      <strong>{review.title}</strong>
                      <span>{review.citation}</span>
                    </div>
                    <StatusBadge
                      tone={
                        review.state === "verified"
                          ? "success"
                          : review.state === "rejected"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {review.state}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </section>
      </main>
    </AppShell>
  );
}

function SummaryWorkbench() {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Dosya özeti</h2>
          <p>Onaylı gerçekler ile önerilen/import edilen gerçekler ayrı tutulur.</p>
        </div>
      </div>
      <div className="fact-grid">
        <Fact label="Onaylı müvekkil" value="Kaya İnşaat A.Ş." tone="success" />
        <Fact label="UYAP önerisi" value="Yeni safahat kaydı incelenecek" tone="warning" />
        <Fact label="AI önerisi" value="Eksik ek listesi avukat onayı bekliyor" tone="warning" />
        <Fact label="Denetim" value="Son işlem: istinaf taslağı kontrol edildi" tone="info" />
      </div>
    </section>
  );
}

function DocumentWorkbench() {
  return (
    <section className="document-workbench">
      <aside className="panel document-list">
        <h2>Belge listesi</h2>
        {documentRows.map((doc) => (
          <article className="document-row" key={doc.title}>
            <strong>{doc.title}</strong>
            <span>
              {doc.type} · OCR {doc.ocr}
            </span>
            <SourceBadge source={doc.source} />
          </article>
        ))}
      </aside>
      <section className="panel document-viewer">
        <div className="viewer-page">
          <span className="mono">PDF s. 12</span>
          <p>
            Davalı tarafın ödeme itirazı ve teslim tutanakları bu sayfada karşılaştırılır. Atıf
            çipleri backend bağlandığında sayfa ve metin aralığına gider.
          </p>
          <button className="citation-chip" type="button">
            PDF s. 12, paragraf 3
          </button>
        </div>
      </section>
      <aside className="panel document-meta">
        <h2>Kaynak ve güven</h2>
        <Fact label="OCR güveni" value="98% · onaylı" tone="success" />
        <Fact label="Düşük güven sayfası" value="Tebligat mazbatası s. 1" tone="warning" />
        <Fact label="Versiyon" value="v3 · generated" tone="info" />
      </aside>
    </section>
  );
}

function DeadlineWorkbench() {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Süreler</h2>
          <p>Kaynak, hesaplama dayanağı ve onay ayrı kolonlarda.</p>
        </div>
      </div>
      <DeadlineTable />
    </section>
  );
}

export function DeadlineTable() {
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

function HearingWorkbench() {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Duruşmalar</h2>
          <p>Hazırlık durumu, ilgili görevler ve ara karar üretimi için statik shell.</p>
        </div>
      </div>
      <div className="compact-list">
        {hearings.map((hearing) => (
          <div className="compact-row" key={`${hearing.time}-${hearing.matter}`}>
            <span className="time-pill">{hearing.time}</span>
            <div>
              <strong>{hearing.matter}</strong>
              <span>
                {hearing.court} · {hearing.owner}
              </span>
            </div>
            <StatusBadge tone={hearing.prep === "Hazır" ? "success" : "warning"}>
              {hearing.prep}
            </StatusBadge>
          </div>
        ))}
      </div>
    </section>
  );
}

function TaskWorkbench() {
  return (
    <PlaceholderPanel
      title="Görevler"
      body="Atama, durum, son tarih ve kaynak belge bağlantıları için hazır görev listesi."
    />
  );
}

function NotesWorkbench() {
  return (
    <PlaceholderPanel
      title="Notlar"
      body="Operasyonel notlar ve hukuki kaynak notları farklı türlerle gösterilecek."
    />
  );
}

function FinanceWorkbench() {
  return (
    <PlaceholderPanel
      title="Finans"
      body="Masraf, gider avansı ve vekalet ücreti kayıtları kuruş bazlı ledger modeline bağlanacak."
    />
  );
}

function AiWorkbench() {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>AI yanıt sözleşmesi</h2>
          <p>Doğrulama, atıf ve veri duruşu yanıtın parçasıdır.</p>
        </div>
        <StatusBadge tone="warning">Private data masked</StatusBadge>
      </div>
      <div className="ai-answer">
        <StatusBadge tone="success">verified</StatusBadge>
        <p>
          İstinaf süresi için önerilen işlem, tebliğ tarihi ve ara karar tutanağı birlikte kontrol
          edilmeden kesin bilgi olarak gösterilmez.
        </p>
        <div className="citation-row">
          <button className="citation-chip" type="button">
            PDF s. 12
          </button>
          <button className="citation-chip" type="button">
            UDF s. 2
          </button>
          <button className="citation-chip citation-chip--warning" type="button">
            Düşük güven OCR
          </button>
        </div>
      </div>
    </section>
  );
}

function PlaceholderPanel({ title, body }: { title: string; body: string }) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        <StatusBadge tone="info">Backend bekliyor</StatusBadge>
      </div>
    </section>
  );
}

function Fact({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "success" | "warning" | "danger" | "info";
}) {
  return (
    <article className="fact-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <StatusBadge tone={tone}>{tone}</StatusBadge>
    </article>
  );
}
