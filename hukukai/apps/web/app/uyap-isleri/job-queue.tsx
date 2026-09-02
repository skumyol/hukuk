"use client";

import type { JobGetResponse } from "@hukukai/contracts";
import { useCallback, useEffect, useState } from "react";
import { isApiFailure, requestApi } from "../api-client-client";
import { StatusBadge } from "../ui-badges";

type JobQueueProps = {
  onConfirm: (jobId: string) => void;
  refreshKey: number;
};

const statusLabels: Record<string, string> = {
  draft: "Taslak",
  queued: "Kuyrukta",
  awaiting_user: "Onay bekliyor",
  running: "Çalışıyor",
  succeeded: "Tamamlandı",
  failed: "Başarısız",
  cancelled: "İptal edildi",
};

const statusTones: Record<string, "neutral" | "warning" | "success" | "danger" | "info"> = {
  draft: "neutral",
  queued: "info",
  awaiting_user: "warning",
  running: "info",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
};

const kindLabels: Record<string, string> = {
  uyap_portal_assist: "Portal Assist",
  uyap_document_send: "Belge Gönderimi",
  uyap_query: "UYAP Sorgu",
  uets_ingest: "UETS Alım",
};

export function JobQueue({ onConfirm, refreshKey: _refreshKey }: JobQueueProps) {
  const [jobs, setJobs] = useState<JobGetResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    const result = await requestApi<{ items: JobGetResponse[]; nextCursor: string | null }>(
      "/api/uyap.job.list",
      { permission: "matter:read" },
    );
    if (!isApiFailure(result)) {
      setJobs(result.items);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleConfirm = async (jobId: string) => {
    const result = await requestApi<{ id: string; confirmedAt: string }>("/api/job.confirm", {
      method: "POST",
      body: { id: jobId },
      permission: "uyap_job:confirm",
    });
    if (!isApiFailure(result)) {
      onConfirm(jobId);
      fetchJobs();
    }
  };

  if (loading) {
    return (
      <section className="job-queue" aria-label="UYAP iş kuyruğu">
        <h2>İş Kuyruğu</h2>
        <p>Yükleniyor...</p>
      </section>
    );
  }

  if (jobs.length === 0) {
    return (
      <section className="job-queue" aria-label="UYAP iş kuyruğu">
        <h2>İş Kuyruğu</h2>
        <p className="empty-state">Henüz UYAP işi yok.</p>
      </section>
    );
  }

  return (
    <section className="job-queue" aria-label="UYAP iş kuyruğu">
      <h2>İş Kuyruğu</h2>
      <table className="data-table">
        <thead>
          <tr>
            <th>Tür</th>
            <th>Durum</th>
            <th>Oluşturma</th>
            <th>Hata</th>
            <th>İşlemler</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id}>
              <td>{kindLabels[job.kind] ?? job.kind}</td>
              <td>
                <StatusBadge tone={statusTones[job.status] ?? "neutral"}>
                  {statusLabels[job.status] ?? job.status}
                </StatusBadge>
              </td>
              <td>{new Date(job.createdAt).toLocaleString("tr-TR")}</td>
              <td>{job.error ?? "—"}</td>
              <td>
                {job.status === "awaiting_user" && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleConfirm(job.id)}
                  >
                    Onayla
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
