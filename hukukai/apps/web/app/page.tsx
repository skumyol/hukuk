import { AppShell, DocketRail, StatusBadge } from "./app-shell";
import { aiReviews, hearings, metrics, uyapJobs, workQueue } from "./dashboard-data";

export default function DashboardPage() {
  return (
    <AppShell activeRoute="/">
      <main className="page-frame">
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

        <section className="metric-grid" aria-label="Günlük özet">
          {metrics.map((metric) => (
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
              <StatusBadge tone="danger">3 kritik</StatusBadge>
            </div>
            <div className="queue-list">
              {workQueue.map((item) => (
                <article className="queue-row" key={item.id}>
                  <DocketRail
                    tone={
                      item.risk === "overdue"
                        ? "danger"
                        : item.confirmation === "needs_review"
                          ? "warning"
                          : "success"
                    }
                  />
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.matter}</span>
                  </div>
                  <p>{item.owner}</p>
                  <span className="mono">{item.due}</span>
                  <StatusBadge tone={item.confirmation === "needs_review" ? "warning" : "success"}>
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
              {["Bugün", "T-1", "T-3", "T-7"].map((label, index) => (
                <div className="deadline-band" key={label}>
                  <strong>{label}</strong>
                  <span>{index === 0 ? "2 needs_review" : `${index + 1} confirmed`}</span>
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
              {hearings.map((hearing) => (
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
              {uyapJobs.map((job) => (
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
              {aiReviews.map((review) => (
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
      </main>
    </AppShell>
  );
}
