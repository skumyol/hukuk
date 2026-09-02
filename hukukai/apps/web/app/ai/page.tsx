import { AppShell, StatusBadge } from "../app-shell";
import { MockDataUnavailable, mockDataEnabled } from "../mock-mode";
import { AiWorkspace } from "./ai-workspace";

export const dynamic = "force-dynamic";

export default function AiPage() {
  if (!mockDataEnabled) {
    return (
      <AppShell activeRoute="/ai">
        <main className="page-frame" aria-label="AI Çalışma Alanı">
          <section className="page-heading">
            <div>
              <h1>AI Çalışma Alanı</h1>
              <p>Verified AI workbench with citations, confidence, masking, and refusal states.</p>
            </div>
            <StatusBadge tone="info">SPEC-004 · wip</StatusBadge>
          </section>
          <AiWorkspace />
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell activeRoute="/ai">
      <main className="page-frame" aria-label="AI Çalışma Alanı">
        <section className="page-heading">
          <div>
            <h1>AI Çalışma Alanı</h1>
            <p>Verified AI workbench with citations, confidence, masking, and refusal states.</p>
          </div>
          <StatusBadge tone="warning">API adaptörü bekleniyor</StatusBadge>
        </section>
        <MockDataUnavailable surface="AI Çalışma Alanı" />
      </main>
    </AppShell>
  );
}
