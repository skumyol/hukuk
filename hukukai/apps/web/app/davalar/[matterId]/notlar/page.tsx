import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  addNoteAction,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterNotesPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Notlar" screen={screen}>
      {screen.state === "ready" ? <NotesTab data={screen.data} matterId={matterId} /> : null}
    </MatterWorkspace>
  );
}

function NotesTab({ data, matterId }: { data: MatterWorkspaceData; matterId: string }) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Notlar</h2>
          <p>Hukuki kaynak ve operasyonel notlar farklı türlerle gösterilir.</p>
        </div>
      </div>

      <div className="live-grid">
        <form className="live-form" action={addNoteAction}>
          <div>
            <h3>Not ekle</h3>
            <p>`note.add` ile audit yazar.</p>
          </div>
          <input type="hidden" name="matterId" value={matterId} />
          <label>
            Tür
            <select name="type" defaultValue="legal_source">
              <option value="legal_source">Hukuki kaynak</option>
              <option value="operational">Operasyonel</option>
            </select>
          </label>
          <label>
            İçerik
            <textarea name="body" required rows={4} placeholder="Not içeriği..." />
          </label>
          <button className="primary-button" type="submit">
            Not ekle
          </button>
        </form>

        {data.notes.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz not yok</h2>
            <p>Bu dosya için ilk notu ekleyin.</p>
          </section>
        ) : (
          <div className="compact-list">
            {data.notes.map((note) => (
              <article className="compact-row compact-row--stacked" key={note.id}>
                <div>
                  <StatusBadge tone={note.type === "legal_source" ? "info" : "neutral"}>
                    {note.type === "legal_source" ? "Hukuki kaynak" : "Operasyonel"}
                  </StatusBadge>
                  <p>{note.body}</p>
                  <span className="mono">{new Date(note.createdAt).toLocaleString("tr-TR")}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
