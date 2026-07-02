import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import { getMatterWorkspaceScreen } from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterDocumentsPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Belgeler" screen={screen}>
      {screen.state === "ready" ? (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Belgeler</h2>
              <p>Belge yönetimi, OCR ve PDF.js görüntüleyici sonraki slice'da bağlanacak.</p>
            </div>
            <StatusBadge tone="info">Sonraki slice</StatusBadge>
          </div>
        </section>
      ) : null}
    </MatterWorkspace>
  );
}
