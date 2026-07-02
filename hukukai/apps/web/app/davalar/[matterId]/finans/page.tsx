import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  addLedgerEntryAction,
  createLedgerAccountAction,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterFinancePage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Finans" screen={screen}>
      {screen.state === "ready" ? <FinanceTab data={screen.data} matterId={matterId} /> : null}
    </MatterWorkspace>
  );
}

function formatKurus(kurus: number): string {
  const tl = Math.floor(Math.abs(kurus) / 100);
  const kr = Math.abs(kurus) % 100;
  const sign = kurus < 0 ? "-" : "";
  return `${sign}${tl.toLocaleString("tr-TR")},${kr.toString().padStart(2, "0")} ₺`;
}

function FinanceTab({ data, matterId }: { data: MatterWorkspaceData; matterId: string }) {
  const hasAccount = data.ledgerAccounts.length > 0;
  const accountId = hasAccount ? data.ledgerAccounts[0].id : "";

  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Finans</h2>
          <p>Kuruş bazlı ledger modeli. Bakiye, giriş toplamından türetilir (ADR-007).</p>
        </div>
        {data.ledgerBalance ? (
          <StatusBadge tone={data.ledgerBalance.balanceKurus >= 0 ? "success" : "danger"}>
            Bakiye: {formatKurus(data.ledgerBalance.balanceKurus)}
          </StatusBadge>
        ) : null}
      </div>

      <div className="live-grid">
        <div className="live-form-stack">
          {!hasAccount ? (
            <form className="live-form" action={createLedgerAccountAction}>
              <div>
                <h3>Ledger hesabı oluştur</h3>
                <p>Bu dosya için bir cari hesap açın.</p>
              </div>
              <input type="hidden" name="matterId" value={matterId} />
              <label>
                Hesap adı
                <input name="name" required placeholder="Kaya İnşaat cari hesabı" />
              </label>
              <button className="primary-button" type="submit">
                Hesap oluştur
              </button>
            </form>
          ) : (
            <form className="live-form" action={addLedgerEntryAction}>
              <div>
                <h3>Ledger kaydı ekle</h3>
                <p>`ledger.entry.add` ile audit yazar. Pozitif = alacak, negatif = borç.</p>
              </div>
              <input type="hidden" name="matterId" value={matterId} />
              <input type="hidden" name="accountId" value={accountId} />
              <label>
                Tür
                <select name="entryType" defaultValue="fee">
                  <option value="fee">Vekalet ücreti</option>
                  <option value="expense">Masraf / gider</option>
                  <option value="collection">Tahsilat</option>
                  <option value="adjustment">Düzeltme</option>
                </select>
              </label>
              <label>
                Tutar (kuruş)
                <input
                  name="amountKurus"
                  type="number"
                  step="1"
                  required
                  placeholder="500000 (5.000,00 ₺)"
                />
              </label>
              <label>
                Açıklama
                <input name="memo" placeholder="İstinaf harcı" />
              </label>
              <button className="primary-button" type="submit">
                Kayıt ekle
              </button>
            </form>
          )}
        </div>

        {data.ledgerEntries.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz ledger kaydı yok</h2>
            <p>
              {hasAccount ? "İlk ledger kaydını ekleyin." : "Önce bir ledger hesabı oluşturun."}
            </p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Tür</th>
                  <th>Tutar</th>
                  <th>Açıklama</th>
                </tr>
              </thead>
              <tbody>
                {data.ledgerEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono">{new Date(entry.occurredAt).toLocaleString("tr-TR")}</td>
                    <td>
                      <StatusBadge
                        tone={
                          entry.entryType === "collection"
                            ? "success"
                            : entry.entryType === "expense"
                              ? "warning"
                              : entry.entryType === "reversal"
                                ? "danger"
                                : "info"
                        }
                      >
                        {entry.entryType}
                      </StatusBadge>
                    </td>
                    <td className="mono">{formatKurus(entry.amountKurus)}</td>
                    <td>{entry.memo ?? "-"}</td>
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
