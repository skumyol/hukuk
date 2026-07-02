import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  addCourtFileAction,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterCourtFilesPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Mahkeme Dosyaları" screen={screen}>
      {screen.state === "ready" ? <CourtFilesTab data={screen.data} matterId={matterId} /> : null}
    </MatterWorkspace>
  );
}

function CourtFilesTab({ data, matterId }: { data: MatterWorkspaceData; matterId: string }) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Mahkeme dosyaları</h2>
          <p>Esas no, karar no, mahkeme ve branş bilgileri.</p>
        </div>
      </div>

      <div className="live-grid">
        <form className="live-form" action={addCourtFileAction}>
          <div>
            <h3>Mahkeme dosyası ekle</h3>
            <p>`courtFile.add` ile audit yazar.</p>
          </div>
          <input type="hidden" name="matterId" value={matterId} />
          <label>
            Esas no
            <input name="esasNo" placeholder="2025/184 E." />
          </label>
          <label>
            Karar no
            <input name="kararNo" placeholder="2025/184 K." />
          </label>
          <label>
            Mahkeme adı
            <input name="courtName" placeholder="Ankara 4. Asliye Ticaret Mahkemesi" />
          </label>
          <label>
            Mahkeme birimi
            <input name="courtUnit" placeholder="Asliye Ticaret" />
          </label>
          <label>
            Branş
            <select name="branch" defaultValue="">
              <option value="">Seçiniz</option>
              <option value="hukuk">Hukuk</option>
              <option value="ceza">Ceza</option>
              <option value="idare">İdare</option>
              <option value="vergi">Vergi</option>
              <option value="icra">İcra</option>
              <option value="anayasa">Anayasa</option>
              <option value="bolge_adliye">Bölge Adliye</option>
              <option value="yargitay">Yargıtay</option>
              <option value="danistay">Danıştay</option>
            </select>
          </label>
          <label>
            UYAP dosya referansı
            <input name="uyapFileRef" placeholder="UYAP dosya no" />
          </label>
          <label>
            Durum
            <input name="status" placeholder="Açık / Kapalı" />
          </label>
          <button className="primary-button" type="submit">
            Mahkeme dosyası ekle
          </button>
        </form>

        {data.courtFiles.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz mahkeme dosyası yok</h2>
            <p>Bu dosya için ilk mahkeme dosyasını ekleyin.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Esas no</th>
                  <th>Karar no</th>
                  <th>Mahkeme</th>
                  <th>Branş</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.courtFiles.map((cf) => (
                  <tr key={cf.id}>
                    <td className="mono">{cf.esasNo ?? "-"}</td>
                    <td className="mono">{cf.kararNo ?? "-"}</td>
                    <td>{cf.courtName ?? "-"}</td>
                    <td>{cf.branch ?? "-"}</td>
                    <td>{cf.status ? <StatusBadge tone="info">{cf.status}</StatusBadge> : "-"}</td>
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
