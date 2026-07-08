import * as React from "react";
import { AppShell, StatusBadge } from "../../app-shell";
import { getActiveNotice, listNotices, type PrivacyNoticeItem } from "../../privacy-notice-api";
import type { ApiFailure } from "../../api-client";

export default function AydinlatmaPage() {
  const activeNoticePromise = getActiveNotice("aydinlatma");
  const allNoticesPromise = listNotices({ kind: "aydinlatma", includeInactive: true });

  return (
    <AppShell activeRoute="/ayarlar">
      <main className="page-frame" aria-label="Aydınlatma Metni">
        <section className="page-heading">
          <div>
            <h1>Aydınlatma Metni</h1>
            <p>
              KVKK m.10 kapsamında kişisel verilerin işlenmesine ilişkin aydınlatma metni.
              Hukuk bürosu kendi unvanı, adresi ve iletişim bilgileriyle özelleştirmelidir.
            </p>
          </div>
          <StatusBadge tone="info">KVKK m.10</StatusBadge>
        </section>

        <React.Suspense fallback={<div className="loading-state">Yükleniyor…</div>}>
          <NoticeContent
            activeNoticePromise={activeNoticePromise}
            allNoticesPromise={allNoticesPromise}
          />
        </React.Suspense>
      </main>
    </AppShell>
  );
}

async function NoticeContent({
  activeNoticePromise,
  allNoticesPromise,
}: {
  activeNoticePromise: Promise<PrivacyNoticeItem | ApiFailure>;
  allNoticesPromise: Promise<{ items: PrivacyNoticeItem[] } | ApiFailure>;
}) {
  const [activeResult, allResult] = await Promise.all([activeNoticePromise, allNoticesPromise]);

  if ("kind" in activeResult && activeResult.kind === "api_unavailable") {
    return (
      <div className="panel">
        <StatusBadge tone="warning">API bağlantısı yok</StatusBadge>
        <p>Aydınlatma metni görüntülenemiyor. API servisinin çalıştığından emin olun.</p>
      </div>
    );
  }

  if ("kind" in activeResult && activeResult.kind === "permission_denied") {
    return (
      <div className="panel">
        <StatusBadge tone="danger">Yetki yok</StatusBadge>
        <p>Bu sayfayı görüntülemek için giriş yapmış olmanız gerekir.</p>
      </div>
    );
  }

  const activeNotice = activeResult as PrivacyNoticeItem;
  const allNotices = allResult as { items: PrivacyNoticeItem[] };

  const isSystemTemplate = activeNotice.tenantId === null;

  return (
    <>
      <section className="panel panel--flush">
        <div className="panel-header">
          <div>
            <h2>{activeNotice.title}</h2>
            <p>
              Versiyon {activeNotice.version}
              {activeNotice.publishedAt && ` · Yayınlanma: ${formatDate(activeNotice.publishedAt)}`}
            </p>
          </div>
          {isSystemTemplate ? (
            <StatusBadge tone="warning">Sistem şablonu</StatusBadge>
          ) : (
            <StatusBadge tone="success">Büroya özel</StatusBadge>
          )}
        </div>

        {isSystemTemplate && (
          <div className="notice-banner">
            <p>
              Bu metin sistem şablonudur. Hukuk büronuzun unvanı, adresi ve iletişim bilgileriyle
              özelleştirmek için yönetici olarak yeni bir versiyon oluşturun.
            </p>
          </div>
        )}

        <article className="notice-body">
          <pre className="notice-text">{activeNotice.body}</pre>
        </article>
      </section>

      {allNotices.items && allNotices.items.length > 0 && (
        <section className="panel panel--flush">
          <div className="panel-header">
            <div>
              <h2>Versiyon Geçmişi</h2>
              <p>Tüm aydınlatma metni versiyonları (aktif ve pasif).</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Versiyon</th>
                  <th>Başlık</th>
                  <th>Durum</th>
                  <th>Yayınlanma</th>
                  <th>Kaynak</th>
                </tr>
              </thead>
              <tbody>
                {allNotices.items.map((notice) => (
                  <tr key={notice.id}>
                    <td className="mono">v{notice.version}</td>
                    <td>{notice.title}</td>
                    <td>
                      <StatusBadge tone={notice.isActive ? "success" : "neutral"}>
                        {notice.isActive ? "Aktif" : "Pasif"}
                      </StatusBadge>
                    </td>
                    <td className="mono">
                      {notice.publishedAt ? formatDate(notice.publishedAt) : "—"}
                    </td>
                    <td>
                      {notice.tenantId === null ? (
                        <StatusBadge tone="warning">Sistem</StatusBadge>
                      ) : (
                        <StatusBadge tone="info">Büro</StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("tr-TR", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
