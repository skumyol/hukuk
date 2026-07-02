import { StatusBadge } from "../../../app-shell";
import { MatterWorkspace } from "../../../matter-workspace";
import {
  createTaskAction,
  getMatterWorkspaceScreen,
  type MatterWorkspaceData,
} from "../../../matter-workspace-api";

export const dynamic = "force-dynamic";

export default async function MatterTasksPage({
  params,
}: {
  params: Promise<{ matterId: string }>;
}) {
  const { matterId } = await params;
  const screen = await getMatterWorkspaceScreen(matterId);

  return (
    <MatterWorkspace matterId={matterId} activeTab="Görevler" screen={screen}>
      {screen.state === "ready" ? <TasksTab data={screen.data} matterId={matterId} /> : null}
    </MatterWorkspace>
  );
}

function TasksTab({ data, matterId }: { data: MatterWorkspaceData; matterId: string }) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Görevler</h2>
          <p>Dosya bazlı görev listesi ve oluşturma.</p>
        </div>
      </div>

      <div className="live-grid">
        <form className="live-form" action={createTaskAction}>
          <div>
            <h3>Görev oluştur</h3>
            <p>`task.create` ile audit yazar.</p>
          </div>
          <input type="hidden" name="matterId" value={matterId} />
          <label>
            Başlık
            <input name="title" required placeholder="Bilirkişi raporu incele" />
          </label>
          <label>
            Son tarih
            <input name="dueAt" type="date" />
          </label>
          <button className="primary-button" type="submit">
            Görev oluştur
          </button>
        </form>

        {data.tasks.length === 0 ? (
          <section className="empty-panel">
            <h2>Henüz görev yok</h2>
            <p>Bu dosya için ilk görevi oluşturun.</p>
          </section>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  <th>Başlık</th>
                  <th>Durum</th>
                  <th>Son tarih</th>
                  <th>Öncelik</th>
                </tr>
              </thead>
              <tbody>
                {data.tasks.map((task) => (
                  <tr key={task.id}>
                    <td>
                      <strong>{task.title}</strong>
                    </td>
                    <td>
                      <StatusBadge
                        tone={
                          task.status === "done"
                            ? "success"
                            : task.status === "blocked"
                              ? "danger"
                              : task.status === "cancelled"
                                ? "neutral"
                                : "warning"
                        }
                      >
                        {task.status}
                      </StatusBadge>
                    </td>
                    <td className="mono">
                      {task.dueAt ? new Date(task.dueAt).toLocaleDateString("tr-TR") : "-"}
                    </td>
                    <td>{task.priority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
