import { StatusBadge } from "./app-shell";

export function ScreenStateGrid() {
  const states = [
    ["Yükleniyor", "Skeleton satırları veri gelene kadar tablo ölçüsünü korur."],
    ["Boş durum", "Yetkili kullanıcı için oluşturma veya içe aktarma komutları görünür."],
    ["Yetki yok", "Kaynak gizlenir; gerekli izin açık biçimde söylenir."],
    ["API yok", "Retry komutu ve son başarılı veri zamanı ayrılır."],
    ["Helper yok", "UYAP dışı ekranlar çalışmaya devam eder."],
    ["Kısmi veri", "Eksik kaynaklar ayrı rozetle işaretlenir."],
  ];

  return (
    <section className="state-grid" aria-label="Backend bağlama durumları">
      {states.map(([title, body]) => (
        <article className="state-card" key={title}>
          <StatusBadge tone={title === "Yetki yok" || title === "API yok" ? "danger" : "info"}>
            {title}
          </StatusBadge>
          <p>{body}</p>
        </article>
      ))}
    </section>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  const skeletonRows = Array.from({ length: rows }, (_, row) => `skeleton-row-${row + 1}`);

  return (
    <div className="skeleton-stack" role="status" aria-label="Yükleniyor">
      {skeletonRows.map((rowKey) => (
        <span className="skeleton-row" key={rowKey} />
      ))}
    </div>
  );
}

export function EmptyPermissionFailureStates() {
  return (
    <div className="state-demo-row">
      <article className="empty-panel">
        <h3>Henüz kayıt yok</h3>
        <p>Yetkiniz varsa CSV içe aktarabilir veya manuel kayıt oluşturabilirsiniz.</p>
        <button className="secondary-button" type="button">
          İçe aktar
        </button>
      </article>
      <article className="empty-panel empty-panel--danger">
        <h3>Yetki gerekli</h3>
        <p>Bu alan için `matter:read` ve ilgili tenant erişimi gerekir.</p>
        <button className="secondary-button" type="button" disabled>
          Yetkisiz
        </button>
      </article>
      <article className="empty-panel">
        <h3>Servis yanıt vermiyor</h3>
        <p>Son başarılı veri 09:18. Yeniden deneme audit kaydı oluşturmaz.</p>
        <button className="secondary-button" type="button">
          Tekrar dene
        </button>
      </article>
    </div>
  );
}
