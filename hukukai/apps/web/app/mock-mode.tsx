export const mockDataEnabled = process.env.ENABLE_MOCK_DATA === "true";

export function MockDataUnavailable({ surface }: { surface: string }) {
  return (
    <section className="empty-panel empty-panel--danger">
      <h2>{surface} verisi bağlı değil</h2>
      <p>
        Bu ekran halen statik scaffold verisine dayanıyor. Yerel arayüz taslağını görmek için
        `ENABLE_MOCK_DATA=true` ile çalıştırın; pilot/production ortamında gerçek API adaptörü
        bağlanmadan örnek veri gösterilmez.
      </p>
      <button className="secondary-button" type="button" disabled>
        API adaptörü bekleniyor
      </button>
    </section>
  );
}
