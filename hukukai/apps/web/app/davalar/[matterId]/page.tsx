import { MatterWorkspace } from "../../matter-workspace";
import { getMatterWorkspaceScreen } from "../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterPage({ params }: { params: Promise<{ matterId: string }> }) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);
  return <MatterWorkspace matterId={matterId} activeTab="Özet" screen={screen} />;
}
