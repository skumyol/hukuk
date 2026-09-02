import { isApiFailure } from "../../../api-client";
import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  addDeadlineAction,
  computeDeadlineAction,
  createFromComputationAction,
  fetchLegalRules,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";
import { DeadlineComputePanel } from "./compute-panel";

export const dynamic = "force-dynamic";

export default async function MatterDeadlinesPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);
  const rulesResult = await fetchLegalRules();
  const legalRules = !isApiFailure(rulesResult) ? rulesResult.items : [];

  return (
    <MatterWorkspace matterId={matterId} activeTab="Süreler" screen={screen}>
      {screen.state === "ready" ? (
        <DeadlinesTab data={screen.data} matterId={matterId} legalRules={legalRules} />
      ) : null}
    </MatterWorkspace>
  );
}

function DeadlinesTab({
  data,
  matterId,
  legalRules,
}: {
  data: MatterWorkspaceData;
  matterId: string;
  legalRules: Array<{
    id: string;
    ruleKey: string;
    jurisdiction: string;
    triggerEvent: string;
    legalBasis: string;
  }>;
}) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Süreler</h2>
          <p>Kaynak, hesaplama dayanağı ve onay ayrı kolonlarda.</p>
        </div>
      </div>

      <div className="live-grid">
        <DeadlineComputePanel
          matterId={matterId}
          legalRules={legalRules}
          computeAction={computeDeadlineAction}
          createAction={createFromComputationAction}
        />

        <form className="live-form" action={addDeadlineAction}>
          <div>
            <h3>Süre ekle</h3>
            <p>`deadline.add` ile audit yazar.</p>
          </div>
          <input type="hidden" name="matterId" value={matterId} />
          <label>
            Etiket
            <input name="label" required placeholder="İstinaf başvuru süresi" />
          </label>
          <label>
            Vade tarihi
            <input name="dueAt" type="datetime-local" required />
          </label>
          <label>
            Dayanak
            <input name="basis" placeholder="HMK m. 345, tebliğ tarihi UETS" />
          </label>
          <label>
            Kaynak
            <select name="source" defaultValue="manual">
              <option value="manual">Manuel</option>
              <option value="uyap">UYAP</option>
              <option value="uets">UETS</option>
              <option value="ai_suggested">AI önerisi</option>
            </select>
          </label>
          <button className="primary-button" type="submit">
            Süre ekle
          </button>
        </form>

        {data.deadlines.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz süre yok</h2>
            <p>Bu dosya için ilk süreyi ekleyin.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Etiket</th>
                  <th>Vade</th>
                  <th>Kaynak</th>
                  <th>Onay</th>
                  <th>Dayanak</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.deadlines.map((deadline) => (
                  <tr key={deadline.id}>
                    <td>
                      <strong>{deadline.label}</strong>
                      {deadline.isOverridden ? (
                        <span style={{ marginLeft: "0.5rem" }}>
                          <StatusBadge tone="warning">override</StatusBadge>
                        </span>
                      ) : null}
                    </td>
                    <td className="mono">{new Date(deadline.dueAt).toLocaleString("tr-TR")}</td>
                    <td>{deadline.source}</td>
                    <td>
                      <StatusBadge
                        tone={deadline.confirmation === "confirmed" ? "success" : "warning"}
                      >
                        {deadline.confirmation}
                      </StatusBadge>
                    </td>
                    <td>{deadline.basis ?? "-"}</td>
                    <td>
                      {deadline.completedAt ? (
                        <StatusBadge tone="success">Tamamlandı</StatusBadge>
                      ) : (
                        <StatusBadge tone="warning">Açık</StatusBadge>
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
