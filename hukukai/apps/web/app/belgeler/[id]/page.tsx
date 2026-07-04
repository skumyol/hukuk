import { AppShell } from "../../app-shell";
import { DocumentViewer } from "../../document-viewer";
import { fetchCitations, fetchPresignDownload } from "../../document-viewer-api";

type DocumentViewerPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; highlight?: string }>;
};

export default async function DocumentViewerPage({
  params,
  searchParams,
}: DocumentViewerPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const page = query.page;
  const highlight = query.highlight;
  const initialPage = page ? Number.parseInt(page, 10) : 1;
  const [download, citations] = await Promise.all([fetchPresignDownload(id), fetchCitations(id)]);

  return (
    <AppShell activeRoute="/belgeler">
      <div className="panel panel--flush">
        <div className="document-viewer-page-header">
          <h1>Belge Görüntüleyici</h1>
        </div>
        <DocumentViewer
          documentId={id}
          initialPage={initialPage}
          highlightSnippet={highlight ?? undefined}
          initialDownloadUrl={download?.downloadUrl}
          initialCitations={citations}
        />
      </div>
    </AppShell>
  );
}
