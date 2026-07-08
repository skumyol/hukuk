import type { DashboardResponse, WorkQueueItem } from "@hukukai/contracts";
import { AppShell, DocketRail, StatusBadge } from "./app-shell";
import { getDashboardSummaryScreen } from "./dashboard-api";
import type { Tone } from "./dashboard-data";
import { aiReviews, hearings, metrics, uyapJobs, workQueue } from "./dashboard-data";
import type { AsyncScreen } from "./frontend-contracts";
import { MockDataUnavailable, mockDataEnabled } from "./mock-mode";

export const dynamic = "force-dynamic";

type DashboardViewModel = {
  metrics: Array<{ label: string; value: string; detail: string; tone: Tone }>;
  workQueue: Array<{
    id: string;
    title: string;
    matter: string;
    owner: string;
    due: string;
    source: string;
    confirmation: string;
    risk: "normal" | "high";
  }>;
  deadlineBands: Array<{ label: string; value: string }>;
  hearings: typeof hearings;
  uyapJobs: typeof uyapJobs;
  aiReviews: typeof aiReviews;
};

function metricTone(label: string): Tone {
  if (label.includes("Riskli")) return "danger";
  if (label.includes("duruşma") || label.includes("UYAP")) return "warning";
  return "info";
}

function metricDetail(label: string): string {
  if (label.includes("Riskli")) return "Öncelikli iş kuyruğunda yakından izlenir";
  if (label.includes("duruşma")) return "Bugün için planlanan duruşmalar";
  if (label.includes("UYAP")) return "Kullanıcı onayı veya operasyon takibi bekler";
  return "Tenant RLS ile canlı veriden hesaplandı";
}

function parseWorkQueueStatus(item: WorkQueueItem) {
  const [source = "sistem", confirmation = item.status, due = ""] = item.status
    .split("·")
    .map((part) => part.trim());
  return { source, confirmation, due };
}

function fromApiDashboard(data: DashboardResponse): DashboardViewModel {
  const atRisk = data.metrics.find((metric) => metric.label.includes("Riskli"))?.value ?? "0";
  const todayHearings =
    data.metrics.find((metric) => metric.label.includes("Bugünkü"))?.value ?? "0";
  const uyapAwaiting = data.metrics.find((metric) => metric.label.includes("UYAP"))?.value ?? "0";

  return {
    metrics: data.metrics.map((metric) => ({
      ...metric,
      detail: metricDetail(metric.label),
      tone: metricTone(metric.label),
    })),
    workQueue: data.workQueue.map((item) => {
      const parsed = parseWorkQueueStatus(item);
      return {
        id: item.id,
        title: item.title,
        matter: item.status,
        owner: item.owner,
        due: parsed.due || "Canlı veri",
        source: parsed.source,
        confirmation: parsed.confirmation,
        risk: item.risk,
      };
    }),
    deadlineBands: [
      { label: "Riskli süre", value: atRisk },
      { label: "Bugünkü duruşma", value: todayHearings },
      { label: "UYAP onayı", value: uyapAwaiting },
      { label: "Son iş", value: data.jobs[0]?.status ?? "Yok" },
    ],
    hearings: [],
    uyapJobs: data.jobs
      .filter((job) => job.kind.startsWith("uyap") || job.kind === "uets_ingest")
      .map((job) => ({
        kind: job.kind,
        matter: job.matterId ?? "Büro geneli",
        summary: job.error ?? `${job.status} · deneme ${job.attempts}`,
        status:
          job.status === "failed"
            ? ("failed_retryable" as const)
            : job.status === "running"
              ? ("running" as const)
              : ("awaiting_user" as const),
        audit: job.requiresUserConfirmation ? "Kullanıcı onayı gerekli" : "Audit kaydı izlenir",
      })),
    aiReviews: [],
  };
}

function fromMockDashboard(): DashboardViewModel {
  return {
    metrics,
    workQueue: workQueue.map((item) => ({
      ...item,
      risk: item.risk === "overdue" ? "high" : "normal",
    })),
    deadlineBands: ["Bugün", "T-1", "T-3", "T-7"].map((label, index) => ({
      label,
      value: index === 0 ? "2 needs_review" : `${index + 1} confirmed`,
    })),
    hearings,
    uyapJobs,
    aiReviews,
  };
}

function DashboardState({ screen }: { screen: AsyncScreen<DashboardResponse> }) {
  if (screen.state === "permission_denied") {
    return (
      <MockDataUnavailable
        surface={`Operasyon Paneli (${screen.requiredPermission} yetkisi gerekli)`}
      />
    );
  }

  if (screen.state === "api_unavailable") {
    return <MockDataUnavailable surface="Operasyon Paneli API yanıt vermiyor" />;
  }

  if (screen.state === "empty") {
    return (
      <section className="empty-panel">
        <h2>{screen.title}</h2>
        <p>Dashboard API çalışıyor, ancak tenant altında gösterilecek dava verisi bulunamadı.</p>
        {screen.actionLabel ? (
          <button className="secondary-button" type="button">
            {screen.actionLabel}
          </button>
        ) : null}
      </section>
    );
  }

  if (screen.state === "ready") {
    return <DashboardView viewModel={fromApiDashboard(screen.data)} />;
  }

  return <MockDataUnavailable surface="Operasyon Paneli yüklenemedi" />;
}

export default async function DashboardPage() {
  const screen = mockDataEnabled ? null : await getDashboardSummaryScreen();
  const viewModel = mockDataEnabled ? fromMockDashboard() : null;

  return (
    <AppShell activeRoute="/">
      <main className="page-frame" aria-label="Operasyon Paneli">
        <section className="page-heading">
          <div>
            <h1>Operasyon Paneli</h1>
            <p>
              Bugün risk yaratan dosya, süre, duruşma, belge ve UYAP işlerini tek masada izleyin.
            </p>
          </div>
          <button className="primary-button" type="button">
            Yeni dava
          </button>
        </section>

        {viewModel ? (
          <DashboardView viewModel={viewModel} />
        ) : (
          <DashboardState
            screen={screen ?? { state: "api_unavailable", retryLabel: "Tekrar dene" }}
          />
        )}
      </main>
    </AppShell>
  );
}

function DashboardView({ viewModel }: { viewModel: DashboardViewModel }) {
  return (
    <>
      <section className="metric-grid" aria-label="Günlük özet">
        {viewModel.metrics.map((metric) => (
          <article className="metric-panel" key={metric.label}>
            <DocketRail
              tone={
                metric.tone === "danger"
                  ? "danger"
                  : metric.tone === "warning"
                    ? "warning"
                    : "neutral"
              }
            />
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <p>{metric.detail}</p>
          </article>
        ))}
      </section>

      <section className="dashboard-grid">
        <article className="panel panel--large">
          <div className="panel-header">
            <div>
              <h2>Öncelikli işler</h2>
              <p>Legal risk, süre yakınlığı ve onay bekleyen işlere göre sıralı.</p>
            </div>
            <StatusBadge tone="danger">
              {viewModel.workQueue.filter((item) => item.risk === "high").length} kritik
            </StatusBadge>
          </div>
          <div className="queue-list">
            {viewModel.workQueue.length === 0 ? (
              <article className="empty-panel">
                <h3>Öncelikli iş yok</h3>
                <p>Riskli süre veya kullanıcı onayı bekleyen iş bulunmuyor.</p>
              </article>
            ) : null}
            {viewModel.workQueue.map((item) => (
              <article className="queue-row" key={item.id}>
                <DocketRail tone={item.risk === "high" ? "danger" : "success"} />
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.matter}</span>
                </div>
                <p>{item.owner}</p>
                <span className="mono">{item.due}</span>
                <StatusBadge
                  tone={item.confirmation.includes("needs_review") ? "warning" : "success"}
                >
                  {item.source} · {item.confirmation}
                </StatusBadge>
              </article>
            ))}
          </div>
        </article>

        <aside className="panel">
          <div className="panel-header">
            <div>
              <h2>Yaklaşan süreler</h2>
              <p>Kaynak ve onay durumu açmadan görünür.</p>
            </div>
          </div>
          <div className="deadline-stack">
            {viewModel.deadlineBands.map((band) => (
              <div className="deadline-band" key={band.label}>
                <strong>{band.label}</strong>
                <span>{band.value}</span>
              </div>
            ))}
          </div>
        </aside>

        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Bugünkü duruşmalar</h2>
              <p>Saat, mahkeme, dosya ve hazırlık durumu.</p>
            </div>
          </div>
          <div className="compact-list">
            {viewModel.hearings.length === 0 ? (
              <div className="compact-row compact-row--stacked">
                <div>
                  <strong>Duruşma detayı ayrı endpoint bekliyor</strong>
                  <span>Özet metriği dashboard.summary üzerinden geliyor.</span>
                </div>
                <StatusBadge tone="info">Canlı özet</StatusBadge>
              </div>
            ) : null}
            {viewModel.hearings.map((hearing) => (
              <div className="compact-row" key={`${hearing.time}-${hearing.matter}`}>
                <span className="time-pill">{hearing.time}</span>
                <div>
                  <strong>{hearing.matter}</strong>
                  <span>{hearing.court}</span>
                </div>
                <StatusBadge tone={hearing.prep === "Hazır" ? "success" : "warning"}>
                  {hearing.prep}
                </StatusBadge>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>UYAP bekleyen işler</h2>
              <p>Her işlem onay ve denetim sonucu ile birlikte gösterilir.</p>
            </div>
          </div>
          <div className="compact-list">
            {viewModel.uyapJobs.length === 0 ? (
              <div className="compact-row compact-row--stacked">
                <div>
                  <strong>Bekleyen UYAP işi yok</strong>
                  <span>Canlı job kayıtlarında UYAP/UETS işi bulunmadı.</span>
                </div>
                <StatusBadge tone="success">Temiz</StatusBadge>
              </div>
            ) : null}
            {viewModel.uyapJobs.map((job) => (
              <div className="compact-row compact-row--stacked" key={`${job.kind}-${job.matter}`}>
                <div>
                  <strong>{job.kind}</strong>
                  <span>{job.summary}</span>
                </div>
                <StatusBadge tone={job.status === "failed_retryable" ? "danger" : "warning"}>
                  {job.status}
                </StatusBadge>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>AI kontrol</h2>
              <p>Atıf, doğrulama ve veri duruşu görünmeden cevap kesinleşmez.</p>
            </div>
          </div>
          <div className="compact-list">
            {viewModel.aiReviews.length === 0 ? (
              <div className="compact-row compact-row--stacked">
                <div>
                  <strong>AI kontrol endpointi bekliyor</strong>
                  <span>AI çalışmaları ayrı SPEC-004/SPEC-017 gate sonrası bağlanacak.</span>
                </div>
                <StatusBadge tone="warning">Scaffold</StatusBadge>
              </div>
            ) : null}
            {viewModel.aiReviews.map((review) => (
              <div className="compact-row compact-row--stacked" key={review.title}>
                <div>
                  <strong>{review.title}</strong>
                  <span>
                    {review.matter} · {review.citation}
                  </span>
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
        </article>
      </section>
    </>
  );
}
