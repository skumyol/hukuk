import { mockDashboard } from "@hukukai/contracts";
import { Badge, Button, tokens } from "@hukukai/ui";

export default function DashboardPage() {
  const data = mockDashboard;

  return (
    <main style={{ minHeight: "100vh", background: tokens.color.surface }}>
      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "32px 24px" }}>
        <header style={{ display: "flex", justifyContent: "space-between", gap: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28 }}>HukukAI Operasyon Paneli</h1>
            <p style={{ margin: "6px 0 0", color: tokens.color.muted }}>
              Web-first practice ERP, UYAP workbench, verified AI.
            </p>
          </div>
          <Button>Yeni icra dosyası</Button>
        </header>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: 12,
            marginTop: 28,
          }}
        >
          {data.metrics.map((metric) => (
            <article key={metric.label} style={cardStyle}>
              <div style={{ color: tokens.color.muted, fontSize: 13 }}>{metric.label}</div>
              <strong style={{ display: "block", fontSize: 26, marginTop: 8 }}>
                {metric.value}
              </strong>
            </article>
          ))}
        </section>

        <section style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, marginTop: 16 }}>
          <article style={cardStyle}>
            <h2 style={{ marginTop: 0 }}>Öncelikli İşler</h2>
            <div style={{ display: "grid", gap: 10 }}>
              {data.workQueue.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    borderBottom: `1px solid ${tokens.color.border}`,
                    paddingBottom: 10,
                  }}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <div style={{ color: tokens.color.muted, fontSize: 13 }}>{item.owner}</div>
                  </div>
                  <Badge tone={item.risk === "high" ? "danger" : "neutral"}>{item.status}</Badge>
                </div>
              ))}
            </div>
          </article>

          <article style={cardStyle}>
            <h2 style={{ marginTop: 0 }}>AI Kontrol</h2>
            <p style={{ color: tokens.color.muted }}>
              Her AI çıktısı kaynak, doğrulama durumu ve model konumu ile kaydedilir.
            </p>
            <Button variant="secondary">Doğrulanmış analiz başlat</Button>
          </article>
        </section>
      </div>
    </main>
  );
}

const cardStyle = {
  background: tokens.color.raised,
  border: `1px solid ${tokens.color.border}`,
  borderRadius: 8,
  padding: 18,
};
