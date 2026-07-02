import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  addHearingAction,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterHearingsPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Duruşmalar" screen={screen}>
      {screen.state === "ready" ? <HearingsTab data={screen.data} matterId={matterId} /> : null}
    </MatterWorkspace>
  );
}

function HearingsTab({ data, matterId }: { data: MatterWorkspaceData; matterId: string }) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Duruşmalar</h2>
          <p>Dosya bazlı duruşma listesi ve ekleme.</p>
        </div>
      </div>

      <div className="live-grid">
        <form className="live-form" action={addHearingAction}>
          <div>
            <h3>Duruşma ekle</h3>
            <p>`hearing.add` ile audit yazar.</p>
          </div>
          <input type="hidden" name="matterId" value={matterId} />
          <label>
            Tarih ve saat
            <input name="scheduledAt" type="datetime-local" required />
          </label>
          <label>
            Yer
            <input name="location" placeholder="Ankara 4. Asliye Ticaret Mahkemesi" />
          </label>
          <label>
            Tür
            <input name="kind" placeholder="İlk duruşma / Ara duruşma / İstinaf duruşması" />
          </label>
          <button className="primary-button" type="submit">
            Duruşma ekle
          </button>
        </form>

        {data.hearings.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz duruşma yok</h2>
            <p>Bu dosya için ilk duruşmayı ekleyin.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Yer</th>
                  <th>Tür</th>
                  <th>Sonuç</th>
                </tr>
              </thead>
              <tbody>
                {data.hearings.map((hearing) => (
                  <tr key={hearing.id}>
                    <td className="mono">
                      {new Date(hearing.scheduledAt).toLocaleString("tr-TR")}
                    </td>
                    <td>{hearing.location ?? "-"}</td>
                    <td>{hearing.kind ?? "-"}</td>
                    <td>
                      {hearing.outcome ? (
                        <StatusBadge tone="info">{hearing.outcome}</StatusBadge>
                      ) : (
                        <StatusBadge tone="warning">Bekliyor</StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
