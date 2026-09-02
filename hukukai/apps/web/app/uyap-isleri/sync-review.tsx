"use client";

import type { UyapSyncDiff, UyapSyncReview } from "@hukukai/contracts";
import { useCallback, useEffect, useState } from "react";
import { isApiFailure, requestApi } from "../api-client-client";
import { StatusBadge } from "../ui-badges";

type SyncReviewPanelProps = {
  refreshKey: number;
  onResolved?: (reviewId: string) => void;
};

const actionLabels: Record<UyapSyncDiff["action"], string> = {
  add: "Eklenecek",
  update: "Güncellenecek",
  noop: "Değişiklik yok",
};

const actionTones: Record<UyapSyncDiff["action"], "neutral" | "warning" | "success"> = {
  add: "warning",
  update: "warning",
  noop: "success",
};

const statusLabels: Record<UyapSyncReview["status"], string> = {
  pending_review: "İnceleme bekliyor",
  approved: "Onaylandı",
  rejected: "Reddedildi",
  auto_applied: "Otomatik uygulandı",
};

const statusTones: Record<
  UyapSyncReview["status"],
  "neutral" | "warning" | "success" | "danger" | "info"
> = {
  pending_review: "warning",
  approved: "success",
  rejected: "danger",
  auto_applied: "info",
};

export function SyncReviewPanel({ refreshKey: _refreshKey, onResolved }: SyncReviewPanelProps) {
  const [reviews, setReviews] = useState<UyapSyncReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    const result = await requestApi<{ items: UyapSyncReview[] }>("/api/uyap.sync.list", {
      permission: "matter:read",
    });
    if (!isApiFailure(result)) {
      setReviews(result.items.filter((r) => r.status === "pending_review"));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleApprove = async (index: number) => {
    const review = reviews[index];
    if (!review) return;
    const result = await requestApi<{ status: string }>("/api/uyap.sync.approve", {
      method: "POST",
      body: { reviewId: review.id },
      permission: "matter:write",
    });
    if (!isApiFailure(result)) {
      onResolved?.(review.snapshot.url);
      fetchReviews();
    }
  };

  const handleReject = async (index: number) => {
    const review = reviews[index];
    if (!review) return;
    const result = await requestApi<{ status: string }>("/api/uyap.sync.reject", {
      method: "POST",
      body: { reviewId: review.id },
      permission: "matter:write",
    });
    if (!isApiFailure(result)) {
      onResolved?.(review.snapshot.url);
      fetchReviews();
    }
  };

  if (loading) {
    return (
      <section className="sync-review-panel" aria-label="UYAP senkron inceleme">
        <h2>Senkron İnceleme</h2>
        <p>Yükleniyor...</p>
      </section>
    );
  }

  if (reviews.length === 0) {
    return (
      <section className="sync-review-panel" aria-label="UYAP senkron inceleme">
        <h2>Senkron İnceleme</h2>
        <p className="empty-state">İnceleme bekleyen senkron farkı yok.</p>
      </section>
    );
  }

  return (
    <section className="sync-review-panel" aria-label="UYAP senkron inceleme">
      <h2>Senkron İnceleme</h2>
      <p className="panel-description">
        UYAP portalından çekilen veriler yerel kayıtlarla karşılaştırılır. Farkları inceleyip
        onaylayın.
      </p>
      <div className="sync-review-list">
        {reviews.map((review, index) => {
          const key = `${review.snapshot.url}-${index}`;
          const isExpanded = expandedId === key;
          return (
            <div key={key} className="sync-review-card">
              {/* biome-ignore lint/a11y/noStaticElementInteractions: clickable row */}
              {/* biome-ignore lint/a11y/useKeyWithClickEvents: clickable row */}
              <div
                className="sync-review-header"
                onClick={() => setExpandedId(isExpanded ? null : key)}
              >
                <div>
                  <span className="sync-review-page-type">{review.snapshot.pageType}</span>
                  <span className="sync-review-url">{review.snapshot.url}</span>
                </div>
                <div className="sync-review-meta">
                  <StatusBadge tone={statusTones[review.status]}>
                    {statusLabels[review.status]}
                  </StatusBadge>
                  <span className="sync-diff-count">{review.diffs.length} fark</span>
                </div>
              </div>

              {isExpanded && (
                <div className="sync-review-diffs">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Alan</th>
                        <th>UYAP Değeri</th>
                        <th>Yerel Değer</th>
                        <th>İşlem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {review.diffs.map((diff, di) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: stable index
                        <tr key={di}>
                          <td>{diff.field}</td>
                          <td>{diff.uyapValue}</td>
                          <td>{diff.localValue ?? "—"}</td>
                          <td>
                            <StatusBadge tone={actionTones[diff.action]}>
                              {actionLabels[diff.action]}
                            </StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="sync-review-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleApprove(index)}
                    >
                      Onayla ve Uygula
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleReject(index)}
                    >
                      Reddet
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
