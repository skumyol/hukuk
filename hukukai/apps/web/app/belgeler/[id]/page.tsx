"use client";

import { useSearchParams } from "next/navigation";
import { use } from "react";
import { AppShell } from "../../app-shell";
import { DocumentViewer } from "../../document-viewer";

type DocumentViewerPageProps = {
  params: Promise<{ id: string }>;
};

export default function DocumentViewerPage({ params }: DocumentViewerPageProps) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const page = searchParams.get("page");
  const highlight = searchParams.get("highlight");
  const initialPage = page ? Number.parseInt(page, 10) : 1;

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
        />
      </div>
    </AppShell>
  );
}
