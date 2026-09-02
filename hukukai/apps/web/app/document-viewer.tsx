"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import type { CitationSpanItem } from "@hukukai/contracts";

// Configure PDF.js worker — served from same origin to avoid CDN dependency.
// IMPORTANT: when upgrading pdfjs-dist, re-copy the matching worker from
// node_modules/pdfjs-dist/build/pdf.worker.min.mjs to public/pdf-worker/
// A version mismatch will cause silent rendering failures.
pdfjs.GlobalWorkerOptions.workerSrc = `/pdf-worker/pdf.worker.min.mjs`;

type DocumentViewerProps = {
  documentId: string;
  initialPage?: number;
  highlightSnippet?: string;
  initialDownloadUrl?: string;
  initialCitations?: CitationSpanItem[];
};

export function DocumentViewer({
  // biome-ignore lint/correctness/noUnusedFunctionParameters: reserved for future use
  documentId,
  initialPage = 1,
  highlightSnippet,
  initialDownloadUrl,
  initialCitations = [],
}: DocumentViewerProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [fileUrl] = useState<string | null>(initialDownloadUrl ?? null);
  const [citations] = useState<CitationSpanItem[]>(initialCitations);
  const [searchText, setSearchText] = useState(highlightSnippet ?? "");

  // Reset page when document changes
  useEffect(() => {
    setPageNumber(initialPage);
  }, [initialPage]);

  const onDocumentLoadSuccess = useCallback(
    ({ numPages: n }: { numPages: number }) => {
      setNumPages(n);
      setPageNumber(initialPage);
    },
    [initialPage],
  );

  const goToPage = useCallback(
    (page: number) => {
      if (numPages && page >= 1 && page <= numPages) {
        setPageNumber(page);
      }
    },
    [numPages],
  );

  const searchPattern = useMemo(() => {
    if (!searchText) return null;
    const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(${escaped})`, "gi");
  }, [searchText]);

  const textRenderer = useCallback(
    (textItem: { str: string }) => {
      if (!searchPattern) return textItem.str;
      return textItem.str.replace(searchPattern, "<mark>$1</mark>");
    },
    [searchPattern],
  );

  const file = useMemo(() => (fileUrl ? { url: fileUrl } : null), [fileUrl]);

  // Group citations by page
  const citationsByPage = useMemo(() => {
    const map = new Map<number, CitationSpanItem[]>();
    for (const c of citations) {
      if (c.page) {
        const arr = map.get(c.page) ?? [];
        arr.push(c);
        map.set(c.page, arr);
      }
    }
    return map;
  }, [citations]);

  const pageCitations = citationsByPage.get(pageNumber) ?? [];
  const lowConfidencePages = useMemo(
    () => new Set(citations.filter((c) => c.verification === "refuted").map((c) => c.page)),
    [citations],
  );

  if (!file) {
    return (
      <div className="viewer-error">
        <p>Belge yüklenemedi. Yetki eksik veya belge bulunamadı.</p>
      </div>
    );
  }

  return (
    <div className="document-viewer-container">
      <div className="viewer-toolbar">
        <button
          type="button"
          onClick={() => goToPage(pageNumber - 1)}
          disabled={pageNumber <= 1}
          className="viewer-nav-btn"
        >
          ← Önceki
        </button>
        <span className="viewer-page-info">
          Sayfa {pageNumber || (numPages ? 1 : "--")} / {numPages ?? "--"}
        </span>
        <button
          type="button"
          onClick={() => goToPage(pageNumber + 1)}
          disabled={numPages !== null && pageNumber >= numPages}
          className="viewer-nav-btn"
        >
          Sonraki →
        </button>
        <input
          type="number"
          min={1}
          max={numPages ?? undefined}
          value={pageNumber}
          onChange={(e) => goToPage(Number(e.target.value))}
          className="viewer-page-input"
          aria-label="Sayfa numarası"
        />
        <input
          type="search"
          placeholder="Belge içinde ara…"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className="viewer-search-input"
          aria-label="Belge içinde ara"
        />
      </div>

      {lowConfidencePages.has(pageNumber) && (
        <div className="viewer-low-confidence-banner">
          ⚠ Bu sayfa düşük güvenilirlik seviyesinde işlenmiştir. İçeriği doğrulayınız.
        </div>
      )}

      <div className="viewer-document-wrapper">
        <Document
          file={file}
          onLoadSuccess={onDocumentLoadSuccess}
          loading={<p>Sayfa yükleniyor…</p>}
        >
          <Page pageNumber={pageNumber} customTextRenderer={textRenderer} className="viewer-page" />
        </Document>
      </div>

      {pageCitations.length > 0 && (
        <div className="viewer-citations-panel">
          <h3>Bu sayfaya ait atıflar</h3>
          {pageCitations.map((c) => (
            <div key={c.id} className={`citation-item citation-item--${c.verification}`}>
              <span className="citation-verification-badge">{c.verification}</span>
              {c.snippet && <p className="citation-snippet">{c.snippet}</p>}
            </div>
          ))}
        </div>
      )}

      {numPages && numPages > 1 && (
        <div className="viewer-page-thumbnails">
          {Array.from({ length: Math.min(numPages, 10) }, (_, i) => i + 1).map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => goToPage(p)}
              className={`viewer-thumbnail ${p === pageNumber ? "viewer-thumbnail--active" : ""}`}
            >
              {p}
            </button>
          ))}
          {numPages > 10 && <span className="viewer-thumbnails-more">…{numPages}</span>}
        </div>
      )}
    </div>
  );
}
