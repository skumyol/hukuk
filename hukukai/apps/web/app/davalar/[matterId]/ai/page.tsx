import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import { getMatterWorkspaceScreen } from "../../../matter-workspace-api";
import { MatterAiChat } from "./matter-ai-chat";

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
              <p>Dosya bağlamında kaynaklı hukuki yardım — doğrulama sözleşmesi ile.</p>
            </div>
            <StatusBadge tone="success">Aktif</StatusBadge>
          </div>
          <div className="panel-body">
            <MatterAiChat matterId={matterId} />
          </div>
        </section>
      ) : null}
    </MatterWorkspace>
  );
}
