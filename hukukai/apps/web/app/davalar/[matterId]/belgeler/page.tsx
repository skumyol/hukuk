import type { DocumentItem } from "@hukukai/contracts";
import Link from "next/link";
import { StatusBadge } from "../../../app-shell";
import { fetchDocumentList, reprocessDocumentAction } from "../../../belgeler-api";
import { DocumentUploadForm } from "../../../document-upload-form";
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

  const documents = screen.state === "ready" ? await fetchDocumentList(matterId) : [];

  return (
    <MatterWorkspace matterId={matterId} activeTab="Belgeler" screen={screen}>
      {screen.state === "ready" ? <DocumentsTab matterId={matterId} documents={documents} /> : null}
    </MatterWorkspace>
  );
}

function DocumentsTab({ matterId, documents }: { matterId: string; documents: DocumentItem[] }) {
  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Belgeler</h2>
          <p>Belge yükle, OCR durumunu izle, görüntüleyicide aç.</p>
        </div>
        <DocumentUploadForm matterId={matterId} onUploaded={() => {}} />
      </div>

      {documents.length === 0 ? (
        <section className="empty-panel">
          <h2>Henüz belge yok</h2>
          <p>Bu dosya için ilk belgeyi yükleyin.</p>
        </section>
      ) : (
        <div className="table-wrap">
          <table className="data-table data-table--compact">
            <thead>
              <tr>
                <th>Dosya adı</th>
                <th>Kaynak</th>
                <th>Durum</th>
                <th>OCR güveni</th>
                <th>Sayfa</th>
                <th>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <strong>{doc.originalFilename}</strong>
                  </td>
                  <td>{doc.sourceKind}</td>
                  <td>
                    <StatusBadge tone={statusTone(doc.status)}>
                      {statusLabel(doc.status)}
                    </StatusBadge>
                  </td>
                  <td className="mono">
                    {doc.ocrConfidence ? `${(Number(doc.ocrConfidence) * 100).toFixed(0)}%` : "-"}
                  </td>
                  <td className="mono">{doc.pageCount ?? "-"}</td>
                  <td>
                    <div className="table-actions">
                      <Link href={`/belgeler/${doc.id}`} className="table-action">
                        Görüntüle
                      </Link>
                      {(doc.status === "needs_review" || doc.status === "failed") && (
                        <form action={reprocessDocumentAction} style={{ display: "inline" }}>
                          <input type="hidden" name="matterId" value={matterId} />
                          <input type="hidden" name="documentId" value={doc.id} />
                          <button type="submit" className="table-action">
                            Yeniden işle
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function statusTone(status: string): "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "ready":
      return "success";
    case "processing":
      return "info";
    case "needs_review":
      return "warning";
    case "failed":
      return "danger";
    case "quarantined":
      return "danger";
    default:
      return "info";
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case "uploaded":
      return "Yüklendi";
    case "processing":
      return "İşleniyor";
    case "ready":
      return "Hazır";
    case "needs_review":
      return "İnceleme gerekli";
    case "failed":
      return "Başarısız";
    case "quarantined":
      return "Karantina";
    default:
      return status;
  }
}
