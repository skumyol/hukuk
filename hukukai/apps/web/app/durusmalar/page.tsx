import Link from "next/link";
import { AppShell, StatusBadge } from "../app-shell";
import { addHearingAction, getHearingIndexScreen, type HearingIndexData } from "../calendar-api";

export const dynamic = "force-dynamic";

export default async function DurusmalarPage() {
  const screen = await getHearingIndexScreen();

  return (
    <AppShell activeRoute="/durusmalar">
      <main className="page-frame" aria-label="Duruşmalar">
        <section className="page-heading">
          <div>
            <h1>Duruşmalar</h1>
            <p>Canlı API ile duruşma takvimini dava bağlamında yönet.</p>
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
        <HearingState screen={screen} />
      </main>
    </AppShell>
  );
}

function HearingState({ screen }: { screen: Awaited<ReturnType<typeof getHearingIndexScreen>> }) {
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
        <h2>Duruşma API yanıt vermiyor</h2>
        <p>API servisinin çalıştığını ve bağlantı ayarlarını kontrol edin.</p>
      </section>
    );
  }

  if (screen.state === "empty") {
    return (
      <div className="live-grid">
        <HearingForm matters={[]} />
        <section className="empty-panel">
          <h2>{screen.title}</h2>
          <p>Önce `/davalar` ekranından bir dava açın, ardından duruşma ekleyin.</p>
        </section>
      </div>
    );
  }

  if (screen.state !== "ready") return null;
  return <HearingIndex data={screen.data} />;
}

function HearingIndex({ data }: { data: HearingIndexData }) {
  const matterNames = new Map(data.matters.map((matter) => [matter.id, matter.title]));

  return (
    <div className="live-grid">
      <HearingForm matters={data.matters} />
      <section className="panel panel--flush">
        <div className="panel-header">
          <div>
            <h2>Duruşma listesi</h2>
            <p>{data.hearings.length} kayıt `hearing.list` yanıtından geldi.</p>
          </div>
          <StatusBadge tone="info">hearing.list</StatusBadge>
        </div>
        {data.hearings.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz duruşma yok</h2>
            <p>Bir dava seçip takvime duruşma ekleyin.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Dava</th>
                  <th>Tarih</th>
                  <th>Yer</th>
                  <th>Tür</th>
                  <th>Kaynak</th>
                  <th>Sonuç</th>
                </tr>
              </thead>
              <tbody>
                {data.hearings.map((hearing) => (
                  <tr key={hearing.id}>
                    <td>
                      <strong>{matterNames.get(hearing.matterId) ?? hearing.matterId}</strong>
                      <span>{hearing.id}</span>
                    </td>
                    <td>{new Date(hearing.scheduledAt).toLocaleString("tr-TR")}</td>
                    <td>{hearing.location ?? "-"}</td>
                    <td>{hearing.kind ?? "-"}</td>
                    <td>{hearing.source}</td>
                    <td>{hearing.outcome ?? "-"}</td>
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

function HearingForm({ matters }: { matters: HearingIndexData["matters"] }) {
  return (
    <aside className="live-form-stack">
      <form className="live-form" action={addHearingAction}>
        <div>
          <h2>Duruşma ekle</h2>
          <p>Duruşma kaydı `hearing.add` ile audit yazar.</p>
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
          Tarih ve saat
          <input name="scheduledAt" type="datetime-local" required />
        </label>
        <label>
          Yer
          <input name="location" placeholder="İstanbul 12. Asliye Hukuk" />
        </label>
        <label>
          Tür
          <input name="kind" placeholder="Ön inceleme" />
        </label>
        <button className="primary-button" type="submit" disabled={matters.length === 0}>
          Duruşma ekle
        </button>
      </form>
    </aside>
  );
}
