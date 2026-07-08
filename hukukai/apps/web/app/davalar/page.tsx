import Link from "next/link";
import { AppShell, StatusBadge } from "../app-shell";
import {
  createClientAction,
  createMatterAction,
  getMatterIndexScreen,
  type MatterIndexData,
} from "../matters-api";

export const dynamic = "force-dynamic";

export default async function DavalarPage() {
  const screen = await getMatterIndexScreen();

  return (
    <AppShell activeRoute="/davalar">
      <main className="page-frame" aria-label="Davalar">
        <section className="page-heading">
          <div>
            <h1>Davalar</h1>
            <p>Canlı API ile müvekkil ve dava kayıtlarını aç, listele ve takip et.</p>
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

        <MatterIndexState screen={screen} />
      </main>
    </AppShell>
  );
}

function MatterIndexState({
  screen,
}: {
  screen: Awaited<ReturnType<typeof getMatterIndexScreen>>;
}) {
  if (screen.state === "permission_denied") {
    return (
      <section className="empty-panel empty-panel--danger">
        <h2>Oturum veya yetki gerekli</h2>
        <p>Bu ekran için {screen.requiredPermission} yetkisi olan bir web oturumu gerekir.</p>
        <Link className="secondary-button" href="/login">
          Girişe git
        </Link>
      </section>
    );
  }

  if (screen.state === "api_unavailable") {
    return (
      <section className="empty-panel empty-panel--danger">
        <h2>Dava API yanıt vermiyor</h2>
        <p>API servisinin çalıştığını ve `HUKUKAI_API_URL` değerini kontrol edin.</p>
        <button className="secondary-button" type="button" disabled>
          {screen.retryLabel}
        </button>
      </section>
    );
  }

  if (screen.state === "empty") {
    return (
      <div className="live-grid">
        <MatterForms clients={[]} />
        <section className="empty-panel">
          <h2>{screen.title}</h2>
          <p>Önce bir müvekkil ekleyin, ardından aynı ekrandan dava kaydı açın.</p>
        </section>
      </div>
    );
  }

  if (screen.state !== "ready") {
    return null;
  }

  return <MatterIndex data={screen.data} />;
}

function MatterIndex({ data }: { data: MatterIndexData }) {
  const clientNames = new Map(data.clients.map((client) => [client.id, client.displayName]));

  return (
    <div className="live-grid">
      <MatterForms clients={data.clients} />

      <section className="panel panel--flush">
        <div className="panel-header">
          <div>
            <h2>Dava listesi</h2>
            <p>{data.matters.length} kayıt tenant RLS altında API'den geldi.</p>
          </div>
          <StatusBadge tone="info">matter.list</StatusBadge>
        </div>

        {data.matters.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz dava yok</h2>
            <p>Müvekkil seçip ilk dava kaydını açın.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Dosya</th>
                  <th>Müvekkil</th>
                  <th>Tür</th>
                  <th>Durum</th>
                  <th>Açılış</th>
                  <th>Referans</th>
                  <th>Güncelleme</th>
                </tr>
              </thead>
              <tbody>
                {data.matters.map((matter) => (
                  <tr key={matter.id}>
                    <td>
                      <Link className="table-link" href={`/davalar/${matter.id}`}>
                        <strong>{matter.title}</strong>
                        <span>{matter.id}</span>
                      </Link>
                    </td>
                    <td>{clientNames.get(matter.clientId) ?? matter.clientId}</td>
                    <td>{matter.kind}</td>
                    <td>
                      <StatusBadge tone={matter.status === "open" ? "success" : "neutral"}>
                        {matter.status}
                      </StatusBadge>
                    </td>
                    <td>{matter.openedOn ?? "-"}</td>
                    <td className="mono">{matter.referenceCode ?? "-"}</td>
                    <td>{new Date(matter.updatedAt).toLocaleString("tr-TR")}</td>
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

function MatterForms({ clients }: { clients: MatterIndexData["clients"] }) {
  return (
    <aside className="live-form-stack">
      <form className="live-form" action={createClientAction}>
        <div>
          <h2>Müvekkil ekle</h2>
          <p>Yeni müvekkil kaydı `client.create` ile audit yazar.</p>
        </div>
        <label>
          Tür
          <select name="kind" defaultValue="person">
            <option value="person">Kişi</option>
            <option value="organization">Kurum</option>
          </select>
        </label>
        <label>
          Ad / unvan
          <input name="displayName" required placeholder="Ayşe Kaya veya Kaya A.Ş." />
        </label>
        <label>
          E-posta
          <input name="email" type="email" placeholder="ornek@hukuk.test" />
        </label>
        <label>
          Telefon
          <input name="phone" placeholder="+90..." />
        </label>
        <button className="primary-button" type="submit">
          Müvekkil ekle
        </button>
      </form>

      <form className="live-form" action={createMatterAction}>
        <div>
          <h2>Dava aç</h2>
          <p>Seçilen müvekkil altında `matter.create` çalışır.</p>
        </div>
        <label>
          Müvekkil
          <select name="clientId" required disabled={clients.length === 0}>
            <option value="">Müvekkil seç</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.displayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Başlık
          <input name="title" required placeholder="Kaya İnşaat / Alacak davası" />
        </label>
        <label>
          Tür
          <select name="kind" defaultValue="litigation">
            <option value="litigation">Dava</option>
            <option value="advisory">Danışmanlık</option>
            <option value="mediation">Arabuluculuk</option>
            <option value="enforcement">İcra</option>
          </select>
        </label>
        <label>
          Referans
          <input name="referenceCode" placeholder="2026/12" />
        </label>
        <label>
          Açılış tarihi
          <input name="openedOn" type="date" />
        </label>
        <button className="primary-button" type="submit" disabled={clients.length === 0}>
          Dava aç
        </button>
      </form>
    </aside>
  );
}
