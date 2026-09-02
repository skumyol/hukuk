import { AppShell, StatusBadge } from "../app-shell";
import {
  createCalendarTokenAction,
  markNotificationReadAction,
  updateNotificationPrefAction,
} from "../notification-actions";
import { getNotificationPrefs, getNotifications } from "../notification-api";

export const dynamic = "force-dynamic";

const NOTIFICATION_KIND_LABELS: Record<string, string> = {
  deadline_due: "Süre doluyor",
  hearing_soon: "Yaklaşan duruşma",
  job_done: "İş tamamlandı",
  uyap_needs_confirm: "UYAP onayı gerekli",
  document_processed: "Belge işlendi",
};

const KIND_TONES: Record<string, "danger" | "warning" | "info" | "success"> = {
  deadline_due: "danger",
  hearing_soon: "warning",
  job_done: "success",
  uyap_needs_confirm: "warning",
  document_processed: "info",
};

export default async function NotificationsPage() {
  const [notifications, prefs] = await Promise.all([
    getNotifications(false),
    getNotificationPrefs(),
  ]);

  return (
    <AppShell activeRoute="/bildirimler">
      <section className="page-frame page-frame--wide">
        <div className="page-heading">
          <div>
            <h1>Bildirimler</h1>
            <p>Süre ve duruşma uyarıları, sistem bildirimleri ve takvim entegrasyonu.</p>
          </div>
          <StatusBadge tone={notifications.length > 0 ? "warning" : "success"}>
            {notifications.filter((n) => !n.readAt).length} okunmamış
          </StatusBadge>
        </div>

        <div className="live-grid">
          <div>
            <h2>Bildirim listesi</h2>
            {notifications.length === 0 ? (
              <section className="empty-panel">
                <h3>Bildirim yok</h3>
                <p>Yaklaşan süre, duruşma veya sistem bildirimi bulunmuyor.</p>
              </section>
            ) : (
              <div className="table-wrap">
                <table className="data-table data-table--compact">
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Tür</th>
                      <th>Başlık</th>
                      <th>Durum</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {notifications.map((n) => (
                      <tr key={n.id} className={n.readAt ? "row--muted" : ""}>
                        <td className="mono">{new Date(n.createdAt).toLocaleString("tr-TR")}</td>
                        <td>
                          <StatusBadge tone={KIND_TONES[n.kind] ?? "info"}>
                            {NOTIFICATION_KIND_LABELS[n.kind] ?? n.kind}
                          </StatusBadge>
                        </td>
                        <td>
                          <strong>{n.title}</strong>
                          <br />
                          <span className="text-muted">{n.body}</span>
                        </td>
                        <td>
                          {n.readAt ? (
                            <span className="text-muted">Okundu</span>
                          ) : (
                            <StatusBadge tone="warning">Yeni</StatusBadge>
                          )}
                        </td>
                        <td>
                          {!n.readAt ? (
                            <form action={markNotificationReadAction}>
                              <input type="hidden" name="id" value={n.id} />
                              <button className="ghost-button" type="submit">
                                Okundu işaretle
                              </button>
                            </form>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="live-form-stack">
            <div>
              <h2>Bildirim tercihleri</h2>
              <p>Her bildirim türü için kanal seçimi.</p>
            </div>
            {prefs.items.length === 0 ? (
              <p className="text-muted">Henüz tercih ayarlanmadı. Varsayılan: in-app + email.</p>
            ) : (
              <div className="pref-list">
                {prefs.items.map((pref) => (
                  <div key={pref.id} className="pref-item">
                    <strong>{NOTIFICATION_KIND_LABELS[pref.kind] ?? pref.kind}</strong>
                    <span className="text-muted">
                      in-app: {pref.inApp ? "✓" : "✗"} · email: {pref.email ? "✓" : "✗"} · SMS:{" "}
                      {pref.sms ? "✓" : "✗"} · özet: {pref.digest}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <form className="live-form" action={updateNotificationPrefAction}>
              <h3>Tercir güncelle</h3>
              <label>
                Bildirim türü
                <select name="kind" defaultValue="deadline_due">
                  <option value="deadline_due">Süre doluyor</option>
                  <option value="hearing_soon">Yaklaşan duruşma</option>
                  <option value="job_done">İş tamamlandı</option>
                  <option value="uyap_needs_confirm">UYAP onayı gerekli</option>
                  <option value="document_processed">Belge işlendi</option>
                </select>
              </label>
              <label>
                Özet modu
                <select name="digest" defaultValue="off">
                  <option value="off">Anlık</option>
                  <option value="daily">Günlük özet</option>
                  <option value="weekly">Haftalık özet</option>
                </select>
              </label>
              <div className="checkbox-row">
                <label>
                  <input type="checkbox" name="inApp" value="true" defaultChecked /> In-app
                </label>
                <label>
                  <input type="checkbox" name="email" value="true" defaultChecked /> Email
                </label>
                <label>
                  <input type="checkbox" name="sms" value="true" /> SMS
                </label>
              </div>
              <button className="primary-button" type="submit">
                Tercih kaydet
              </button>
            </form>

            <div className="calendar-section">
              <h3>Takvim aboneliği</h3>
              <p>
                Google Calendar veya Outlook'a eklemek için bir takvim bağlantısı oluşturun.
                Duruşmalar ve süreler otomatik görünür.
              </p>
              <form action={createCalendarTokenAction}>
                <button className="primary-button" type="submit">
                  Takvim bağlantısı oluştur
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
