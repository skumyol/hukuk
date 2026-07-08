import Link from "next/link";
import { AppShell, DocketRail, StatusBadge } from "./app-shell";
import type { AsyncScreen } from "./frontend-contracts";
import type { MatterWorkspaceData } from "./matter-workspace-api";

const tabDefs = [
  ["Özet", ""],
  ["Belgeler", "/belgeler"],
  ["Süreler", "/sureler"],
  ["Duruşmalar", "/durusmalar"],
  ["Taraflar", "/taraflar"],
  ["Mahkeme Dosyaları", "/mahkeme-dosyalari"],
  ["Görevler", "/gorevler"],
  ["Notlar", "/notlar"],
  ["Finans", "/finans"],
  ["AI", "/ai"],
] as const;

export function MatterWorkspace({
  matterId,
  activeTab,
  screen,
  children,
}: {
  matterId: string;
  activeTab: string;
  screen: AsyncScreen<MatterWorkspaceData>;
  children?: React.ReactNode;
}) {
  return (
    <AppShell activeRoute="/davalar">
      <main className="page-frame page-frame--wide" aria-label="Dava çalışma alanı">
        {screen.state === "permission_denied" ? (
          <section className="empty-panel empty-panel--danger">
            <h2>Oturum veya yetki gerekli</h2>
            <p>Bu ekran için {screen.requiredPermission} yetkisi olan bir web oturumu gerekir.</p>
            <Link className="secondary-button" href="/login">
              Girişe git
            </Link>
          </section>
        ) : null}

        {screen.state === "api_unavailable" ? (
          <section className="empty-panel empty-panel--danger">
            <h2>Dava API yanıt vermiyor</h2>
            <p>API servisinin çalıştığını ve `HUKUKAI_API_URL` değerini kontrol edin.</p>
            <button className="secondary-button" type="button" disabled>
              {screen.retryLabel}
            </button>
          </section>
        ) : null}

        {screen.state === "ready" ? (
          <>
            <section className="matter-header">
              <DocketRail tone="neutral" />
              <div>
                <span className="mono">
                  {screen.data.matter.referenceCode ?? screen.data.matter.id}
                </span>
                <h1>{screen.data.matter.title}</h1>
                <p>
                  {screen.data.matter.kind} · {screen.data.matter.status}
                </p>
              </div>
              <div className="matter-header-actions">
                <StatusBadge tone={screen.data.matter.status === "open" ? "success" : "neutral"}>
                  {screen.data.matter.status}
                </StatusBadge>
              </div>
            </section>

            <nav className="tab-strip" aria-label="Dava çalışma alanı sekmeleri">
              {tabDefs.map(([label, suffix]) => (
                <Link
                  className="tab-item"
                  data-active={activeTab === label || undefined}
                  href={`/davalar/${matterId}${suffix}`}
                  key={label}
                >
                  {label}
                </Link>
              ))}
            </nav>

            <section className="matter-layout">
              <div className="matter-main">{children ?? <SummaryTab data={screen.data} />}</div>
              <aside className="matter-side">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Risk ve sonraki işlem</h2>
                      <p>Detay açmadan karar verilecek alan.</p>
                    </div>
                  </div>
                  <div className="fact-stack">
                    <Fact
                      label="Açık süre"
                      value={`${screen.data.deadlines.filter((d) => !d.completedAt).length} adet`}
                      tone={
                        screen.data.deadlines.some((d) => !d.completedAt) ? "warning" : "success"
                      }
                    />
                    <Fact
                      label="Yaklaşan duruşma"
                      value={`${screen.data.hearings.length} adet`}
                      tone={screen.data.hearings.length > 0 ? "info" : "success"}
                    />
                    <Fact
                      label="Açık görev"
                      value={`${screen.data.tasks.filter((t) => t.status !== "done" && t.status !== "cancelled").length} adet`}
                      tone="info"
                    />
                  </div>
                </section>
              </aside>
            </section>
          </>
        ) : null}
      </main>
    </AppShell>
  );
}

function SummaryTab({ data }: { data: MatterWorkspaceData }) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Dosya özeti</h2>
          <p>Onaylı gerçekler ile önerilen/import edilen gerçekler ayrı tutulur.</p>
        </div>
      </div>
      <div className="fact-grid">
        <Fact label="Tür" value={data.matter.kind} tone="info" />
        <Fact
          label="Durum"
          value={data.matter.status}
          tone={data.matter.status === "open" ? "success" : "neutral"}
        />
        <Fact label="Referans" value={data.matter.referenceCode ?? "-"} tone="info" />
        <Fact label="Açılış" value={data.matter.openedOn ?? "-"} tone="info" />
        <Fact label="Taraflar" value={`${data.parties.length} kişi`} tone="info" />
        <Fact label="Mahkeme dosyaları" value={`${data.courtFiles.length} adet`} tone="info" />
        <Fact label="Süreler" value={`${data.deadlines.length} adet`} tone="info" />
        <Fact label="Duruşmalar" value={`${data.hearings.length} adet`} tone="info" />
        <Fact label="Görevler" value={`${data.tasks.length} adet`} tone="info" />
        <Fact label="Notlar" value={`${data.notes.length} adet`} tone="info" />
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
  tone: "success" | "warning" | "danger" | "info" | "neutral";
}) {
  return (
    <article className="fact-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <StatusBadge tone={tone}>{tone}</StatusBadge>
    </article>
  );
}
