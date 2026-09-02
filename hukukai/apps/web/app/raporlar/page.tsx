import type {
  ClientPortfolioReportResponse,
  DeadlineRiskBand,
  DeadlineRiskReportResponse,
  ReportsOverviewResponse,
  StaffWorkloadReportResponse,
} from "@hukukai/contracts";
import { AppShell, DocketRail, StatusBadge } from "../app-shell";
import type { AsyncScreen } from "../frontend-contracts";
import { mockDataEnabled } from "../mock-mode";
import { getReportsScreen } from "../reports-api";

export const dynamic = "force-dynamic";

export default async function RaporlarPage() {
  const screen = mockDataEnabled ? null : await getReportsScreen();

  return (
    <AppShell activeRoute="/raporlar">
      <main className="page-frame" aria-label="Raporlar">
        <section className="page-heading">
          <div>
            <h1>Raporlar</h1>
            <p>
              Süre riski, personel iş yükü ve müvekkil portföyü raporları — tenant RLS ile canlı
              veriden hesaplanır.
            </p>
          </div>
          <StatusBadge tone="info">Canlı veri</StatusBadge>
        </section>

        {screen ? <ReportsView screen={screen} /> : <ReportsMockNotice />}
      </main>
    </AppShell>
  );
}

function ReportsMockNotice() {
  return (
    <section className="empty-panel">
      <h2>Mock mod aktif</h2>
      <p>Raporlar canlı API verisi gerektirir. Mock mod kapatıldığında raporlar görünür.</p>
    </section>
  );
}

function ReportsView({
  screen,
}: {
  screen: {
    overview: AsyncScreen<ReportsOverviewResponse>;
    deadlineRisk: AsyncScreen<DeadlineRiskReportResponse>;
    staffWorkload: AsyncScreen<StaffWorkloadReportResponse>;
    clientPortfolio: AsyncScreen<ClientPortfolioReportResponse>;
  };
}) {
  return (
    <>
      <OverviewSection screen={screen.overview} />
      <DeadlineRiskSection screen={screen.deadlineRisk} />
      <StaffWorkloadSection screen={screen.staffWorkload} />
      <ClientPortfolioSection screen={screen.clientPortfolio} />
    </>
  );
}

function ScreenFallback({ screen, title }: { screen: AsyncScreen<unknown>; title: string }) {
  if (screen.state === "permission_denied") {
    return (
      <section className="panel">
        <h2>{title}</h2>
        <p>Yetki gerekli: {screen.requiredPermission}</p>
      </section>
    );
  }
  if (screen.state === "api_unavailable") {
    return (
      <section className="panel">
        <h2>{title}</h2>
        <p>API yanıt vermiyor. {screen.retryLabel}</p>
      </section>
    );
  }
  return null;
}

function OverviewSection({ screen }: { screen: AsyncScreen<ReportsOverviewResponse> }) {
  if (screen.state !== "ready") {
    return <ScreenFallback screen={screen} title="Operasyon Özeti" />;
  }

  const data = screen.data;

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Operasyon Özeti</h2>
          <p>Dava, süre, UYAP, finans ve uyumluluk metrikleri.</p>
        </div>
        <span className="mono">{new Date(data.generatedAt).toLocaleString("tr-TR")}</span>
      </div>
      <div className="metric-grid">
        <article className="metric-panel">
          <span>Açık dava</span>
          <strong>{data.matters.open}</strong>
          <p>
            Bekleyen: {data.matters.waiting} · Kapalı: {data.matters.closed}
          </p>
        </article>
        <article className="metric-panel">
          <span>Riskli süre</span>
          <strong>{data.deadlines.atRisk}</strong>
          <p>
            Gecikmiş: {data.deadlines.overdue} · İnceleme: {data.deadlines.needsReview}
          </p>
        </article>
        <article className="metric-panel">
          <span>UYAP bekleyen</span>
          <strong>{data.uyap.awaitingConfirmation}</strong>
          <p>Başarısız: {data.uyap.failed}</p>
        </article>
        <article className="metric-panel">
          <span>Net finans</span>
          <strong>{formatKurus(data.finance.netKurus)} ₺</strong>
          <p>
            Alacak: {formatKurus(data.finance.feeKurus)} ₺ · Gider:{" "}
            {formatKurus(data.finance.expenseKurus)} ₺
          </p>
        </article>
      </div>
      <div className="compact-list">
        <div className="compact-row">
          <span>Aktif saklama politikası</span>
          <strong>{data.compliance.activeRetentionPolicies}</strong>
        </div>
        <div className="compact-row">
          <span>Son yedekleme</span>
          <strong>
            {data.compliance.lastBackupAt
              ? new Date(data.compliance.lastBackupAt).toLocaleString("tr-TR")
              : "Yok"}
          </strong>
        </div>
        <div className="compact-row">
          <span>Son restore drill</span>
          <strong>
            {data.compliance.lastRestoreDrillAt
              ? new Date(data.compliance.lastRestoreDrillAt).toLocaleString("tr-TR")
              : "Yok"}
          </strong>
        </div>
      </div>
    </section>
  );
}

const bandLabels: Record<DeadlineRiskBand, string> = {
  overdue: "Gecikmiş",
  today: "Bugün",
  t1: "T-1",
  t3: "T-3",
  t7: "T-7",
  normal: "Normal",
};

const bandTones: Record<DeadlineRiskBand, "danger" | "warning" | "success" | "info"> = {
  overdue: "danger",
  today: "danger",
  t1: "warning",
  t3: "warning",
  t7: "info",
  normal: "success",
};

function DeadlineRiskSection({ screen }: { screen: AsyncScreen<DeadlineRiskReportResponse> }) {
  if (screen.state !== "ready") {
    return <ScreenFallback screen={screen} title="Süre Risk Raporu" />;
  }

  const data = screen.data;
  const bands: DeadlineRiskBand[] = ["overdue", "today", "t1", "t3", "t7", "normal"];

  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Süre Risk Raporu</h2>
          <p>Süreler risk bandına göre sıralı — gecikmiş ve yaklaşan süreler öncelikli.</p>
        </div>
        <span className="mono">{new Date(data.generatedAt).toLocaleString("tr-TR")}</span>
      </div>
      <div className="metric-grid">
        {bands.map((band) => (
          <article className="metric-panel" key={band}>
            <DocketRail
              tone={
                bandTones[band] === "danger"
                  ? "danger"
                  : bandTones[band] === "warning"
                    ? "warning"
                    : bandTones[band] === "success"
                      ? "success"
                      : "neutral"
              }
            />
            <span>{bandLabels[band]}</span>
            <strong>{data.summary[band]}</strong>
          </article>
        ))}
      </div>
      <div className="table-wrap">
        <table className="data-table data-table--compact">
          <thead>
            <tr>
              <th>Etiket</th>
              <th>Dosya</th>
              <th>Vade</th>
              <th>Band</th>
              <th>Kaynak</th>
              <th>Onay</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <p>Süre kaydı bulunamadı.</p>
                </td>
              </tr>
            ) : null}
            {data.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.label}</strong>
                </td>
                <td>{item.matterTitle}</td>
                <td className="mono">{new Date(item.dueAt).toLocaleString("tr-TR")}</td>
                <td>
                  <StatusBadge tone={bandTones[item.band]}>{bandLabels[item.band]}</StatusBadge>
                </td>
                <td>{item.source}</td>
                <td>
                  <StatusBadge tone={item.confirmation === "confirmed" ? "success" : "warning"}>
                    {item.confirmation}
                  </StatusBadge>
                </td>
                <td>{item.completed ? "Tamamlandı" : "Açık"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StaffWorkloadSection({ screen }: { screen: AsyncScreen<StaffWorkloadReportResponse> }) {
  if (screen.state !== "ready") {
    return <ScreenFallback screen={screen} title="Personel İş Yükü" />;
  }

  const data = screen.data;

  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Personel İş Yükü</h2>
          <p>
            Açık dava, bekleyen görev, yaklaşan duruşma ve riskli süre bazında personel dağılımı.
          </p>
        </div>
        <span className="mono">{new Date(data.generatedAt).toLocaleString("tr-TR")}</span>
      </div>
      <div className="metric-grid">
        <article className="metric-panel">
          <span>Toplam açık dava</span>
          <strong>{data.totals.openMatters}</strong>
        </article>
        <article className="metric-panel">
          <span>Toplam bekleyen görev</span>
          <strong>{data.totals.pendingTasks}</strong>
        </article>
        <article className="metric-panel">
          <span>Toplam yaklaşan duruşma</span>
          <strong>{data.totals.upcomingHearings}</strong>
        </article>
        <article className="metric-panel">
          <span>Toplam riskli süre</span>
          <strong>{data.totals.atRiskDeadlines}</strong>
        </article>
      </div>
      <div className="table-wrap">
        <table className="data-table data-table--compact">
          <thead>
            <tr>
              <th>Personel</th>
              <th>Rol</th>
              <th>Açık dava</th>
              <th>Bekleyen görev</th>
              <th>Yaklaşan duruşma</th>
              <th>Riskli süre</th>
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <p>Aktif personel bulunamadı.</p>
                </td>
              </tr>
            ) : null}
            {data.items.map((item) => (
              <tr key={item.userId}>
                <td>
                  <strong>{item.displayName}</strong>
                </td>
                <td>{item.role}</td>
                <td>{item.openMatters}</td>
                <td>{item.pendingTasks}</td>
                <td>{item.upcomingHearings}</td>
                <td>
                  {item.atRiskDeadlines > 0 ? (
                    <StatusBadge tone="danger">{item.atRiskDeadlines}</StatusBadge>
                  ) : (
                    "0"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ClientPortfolioSection({
  screen,
}: {
  screen: AsyncScreen<ClientPortfolioReportResponse>;
}) {
  if (screen.state !== "ready") {
    return <ScreenFallback screen={screen} title="Müvekkil Portföyü" />;
  }

  const data = screen.data;

  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Müvekkil Portföyü</h2>
          <p>Müvekkil bazında dava sayısı, durum dağılımı ve toplam vekalet ücreti.</p>
        </div>
        <span className="mono">{new Date(data.generatedAt).toLocaleString("tr-TR")}</span>
      </div>
      <div className="metric-grid">
        <article className="metric-panel">
          <span>Toplam müvekkil</span>
          <strong>{data.totals.totalClients}</strong>
        </article>
        <article className="metric-panel">
          <span>Toplam dava</span>
          <strong>{data.totals.totalMatters}</strong>
        </article>
        <article className="metric-panel">
          <span>Açık dava</span>
          <strong>{data.totals.openMatters}</strong>
        </article>
      </div>
      <div className="table-wrap">
        <table className="data-table data-table--compact">
          <thead>
            <tr>
              <th>Müvekkil</th>
              <th>Tür</th>
              <th>Toplam dava</th>
              <th>Açık</th>
              <th>Bekleyen</th>
              <th>Kapalı</th>
              <th>Toplam ücret</th>
              <th>Son dava</th>
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <p>Müvekkil bulunamadı.</p>
                </td>
              </tr>
            ) : null}
            {data.items.map((item) => (
              <tr key={item.clientId}>
                <td>
                  <strong>{item.displayName}</strong>
                </td>
                <td>{item.kind === "company" ? "Tüzel" : "Gerçek"}</td>
                <td>{item.totalMatters}</td>
                <td>{item.openMatters}</td>
                <td>{item.waitingMatters}</td>
                <td>{item.closedMatters}</td>
                <td className="mono">{formatKurus(item.totalDeadlineKurus)} ₺</td>
                <td>
                  {item.lastMatterTitle ?? "—"}
                  {item.lastMatterUpdatedAt ? (
                    <span className="ref">
                      {" "}
                      · {new Date(item.lastMatterUpdatedAt).toLocaleDateString("tr-TR")}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function formatKurus(kurus: number): string {
  const lira = Math.floor(kurus / 100);
  const kurusPart = kurus % 100;
  return `${lira.toLocaleString("tr-TR")},${kurusPart.toString().padStart(2, "0")}`;
}
