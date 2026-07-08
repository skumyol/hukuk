import Link from "next/link";
import { AppShell, StatusBadge } from "../app-shell";
import { addDeadlineAction, type DeadlineIndexData, getDeadlineIndexScreen } from "../calendar-api";

export const dynamic = "force-dynamic";

export default async function SurelerPage() {
  const screen = await getDeadlineIndexScreen();

  return (
    <AppShell activeRoute="/sureler">
      <main className="page-frame" aria-label="Süreler">
        <section className="page-heading">
          <div>
            <h1>Süreler</h1>
            <p>Canlı API ile süreleri kaynak, onay ve dayanak bilgisiyle takip et.</p>
          </div>
          <StatusBadge
            tone={
              screen.state === "ready" || screen.state === "empty"
                ? "success"
                : screen.state === "permission_denied"
                  ? "warning"
                  : "danger"
            }
          >
            {screen.state === "ready" || screen.state === "empty"
              ? "API bağlı"
              : screen.state === "permission_denied"
                ? "Oturum gerekli"
                : "API yanıt vermiyor"}
          </StatusBadge>
        </section>
        <DeadlineState screen={screen} />
      </main>
    </AppShell>
  );
}

function DeadlineState({ screen }: { screen: Awaited<ReturnType<typeof getDeadlineIndexScreen>> }) {
  if (screen.state === "permission_denied") {
    return (
      <section className="empty-panel empty-panel--danger">
        <h2>Oturum veya yetki gerekli</h2>
        <p>Bu ekran için {screen.requiredPermission} yetkisi gerekir.</p>
        <Link className="secondary-button" href="/login">
          Girişe git
        </Link>
      </section>
    );
  }

  if (screen.state === "api_unavailable") {
    return (
      <section className="empty-panel empty-panel--danger">
        <h2>Süre API yanıt vermiyor</h2>
        <p>API servisinin çalıştığını ve bağlantı ayarlarını kontrol edin.</p>
      </section>
    );
  }

  if (screen.state === "empty") {
    return (
      <div className="live-grid">
        <DeadlineForm matters={[]} />
        <section className="empty-panel">
          <h2>{screen.title}</h2>
          <p>Önce `/davalar` ekranından bir dava açın, ardından süre ekleyin.</p>
        </section>
      </div>
    );
  }

  if (screen.state !== "ready") return null;
  return <DeadlineIndex data={screen.data} />;
}

function DeadlineIndex({ data }: { data: DeadlineIndexData }) {
  const matterNames = new Map(data.matters.map((matter) => [matter.id, matter.title]));

  return (
    <div className="live-grid">
      <DeadlineForm matters={data.matters} />
      <section className="panel panel--flush">
        <div className="panel-header">
          <div>
            <h2>Açık süreler</h2>
            <p>{data.deadlines.length} kayıt `deadline.list` yanıtından geldi.</p>
          </div>
          <StatusBadge tone="info">deadline.list</StatusBadge>
        </div>
        {data.deadlines.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz açık süre yok</h2>
            <p>Bir dava seçip manuel veya kaynaklı süre ekleyin.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Etiket</th>
                  <th>Dava</th>
                  <th>Vade</th>
                  <th>Kaynak</th>
                  <th>Onay</th>
                  <th>Dayanak</th>
                </tr>
              </thead>
              <tbody>
                {data.deadlines.map((deadline) => (
                  <tr key={deadline.id}>
                    <td>
                      <strong>{deadline.label}</strong>
                      <span>{deadline.id}</span>
                    </td>
                    <td>{matterNames.get(deadline.matterId) ?? deadline.matterId}</td>
                    <td>{new Date(deadline.dueAt).toLocaleString("tr-TR")}</td>
                    <td>{deadline.source}</td>
                    <td>
                      <StatusBadge
                        tone={deadline.confirmation === "confirmed" ? "success" : "warning"}
                      >
                        {deadline.confirmation}
                      </StatusBadge>
                    </td>
                    <td>{deadline.basis ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function DeadlineForm({ matters }: { matters: DeadlineIndexData["matters"] }) {
  return (
    <aside className="live-form-stack">
      <form className="live-form" action={addDeadlineAction}>
        <div>
          <h2>Süre ekle</h2>
          <p>Manuel kayıtlar onaylı, UYAP/UETS/AI kayıtları inceleme bekler.</p>
        </div>
        <label>
          Dava
          <select name="matterId" required disabled={matters.length === 0}>
            <option value="">Dava seç</option>
            {matters.map((matter) => (
              <option key={matter.id} value={matter.id}>
                {matter.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Etiket
          <input name="label" required placeholder="Cevap dilekçesi süresi" />
        </label>
        <label>
          Vade
          <input name="dueAt" type="datetime-local" required />
        </label>
        <label>
          Kaynak
          <select name="source" defaultValue="manual">
            <option value="manual">manual</option>
            <option value="uyap">uyap</option>
            <option value="uets">uets</option>
            <option value="ai_suggested">ai_suggested</option>
          </select>
        </label>
        <label>
          Dayanak
          <input name="basis" placeholder="HMK m. 127" />
        </label>
        <button className="primary-button" type="submit" disabled={matters.length === 0}>
          Süre ekle
        </button>
      </form>
    </aside>
  );
}
