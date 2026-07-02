import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import { getMatterWorkspaceScreen } from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterAiPage({ params }: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="AI" screen={screen}>
      {screen.state === "ready" ? (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>AI çalışma alanı</h2>
              <p>Kaynaklı hukuki yardım ve doğrulama sözleşmesi sonraki slice'da bağlanacak.</p>
            </div>
            <StatusBadge tone="info">Sonraki slice</StatusBadge>
          </div>
        </section>
      ) : null}
    </MatterWorkspace>
  );
}
