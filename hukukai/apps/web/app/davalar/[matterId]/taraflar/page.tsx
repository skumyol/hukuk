import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  addPartyAction,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterPartiesPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Taraflar" screen={screen}>
      {screen.state === "ready" ? <PartiesTab data={screen.data} matterId={matterId} /> : null}
    </MatterWorkspace>
  );
}

function PartiesTab({ data, matterId }: { data: MatterWorkspaceData; matterId: string }) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Taraflar</h2>
          <p>Dosya tarafları: davacı, davalı, vekil, müvekkil, üçüncü kişi, tanık, bilirkişi.</p>
        </div>
      </div>

      <div className="live-grid">
        <form className="live-form" action={addPartyAction}>
          <div>
            <h3>Taraf ekle</h3>
            <p>`party.add` ile audit yazar.</p>
          </div>
          <input type="hidden" name="matterId" value={matterId} />
          <label>
            Rol
            <select name="role" defaultValue="davaci">
              <option value="davaci">Davacı</option>
              <option value="davali">Davalı</option>
              <option value="vekil">Vekil</option>
              <option value="muvekkil">Müvekkil</option>
              <option value="ucuncu_kisi">Üçüncü kişi</option>
              <option value="tanik">Tanık</option>
              <option value="bilirkisi">Bilirkişi</option>
            </select>
          </label>
          <label>
            Ad / unvan
            <input name="displayName" required placeholder="Ayşe Kaya veya Kaya A.Ş." />
          </label>
          <label>
            İletişim
            <input name="contact" placeholder="Telefon, e-posta veya adres" />
          </label>
          <label>
            <input type="checkbox" name="isClient" value="true" />
            Müvekkil tarafı
          </label>
          <button className="primary-button" type="submit">
            Taraf ekle
          </button>
        </form>

        {data.parties.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz taraf yok</h2>
            <p>Bu dosya için ilk tarafı ekleyin.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Ad / unvan</th>
                  <th>Rol</th>
                  <th>Müvekkil</th>
                  <th>İletişim</th>
                </tr>
              </thead>
              <tbody>
                {data.parties.map((party) => (
                  <tr key={party.id}>
                    <td>
                      <strong>{party.displayName}</strong>
                    </td>
                    <td>{party.role}</td>
                    <td>
                      {party.isClient ? (
                        <StatusBadge tone="success">Evet</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">Hayır</StatusBadge>
                      )}
                    </td>
                    <td>{party.contact ?? "-"}</td>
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
