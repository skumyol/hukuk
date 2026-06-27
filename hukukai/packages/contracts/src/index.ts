import type { EnforcementFile, Matter, UyapJob } from "@hukukai/domain";

export type NativeHelperCapability =
  | "uyap.portalAssist"
  | "signature.handoff"
  | "localFiles.pickAndHash"
  | "ocr.localExtract"
  | "ai.localDrafting";

export type DashboardMetric = {
  label: string;
  value: string;
};

export type WorkQueueItem = {
  id: string;
  title: string;
  owner: string;
  status: string;
  risk: "normal" | "high";
};

export type DashboardResponse = {
  metrics: DashboardMetric[];
  workQueue: WorkQueueItem[];
  recentMatters: Matter[];
  enforcementFiles: EnforcementFile[];
  uyapJobs: UyapJob[];
};

export const mockDashboard: DashboardResponse = {
  metrics: [
    { label: "Açık icra dosyası", value: "128" },
    { label: "Bugünkü UYAP işleri", value: "34" },
    { label: "Riskli süre", value: "7" },
    { label: "Tahsilat bekleyen", value: "₺2.4M" },
  ],
  workQueue: [
    {
      id: "wq-1",
      title: "Toplu MERNİS sorgusu kullanıcı onayı bekliyor",
      owner: "Operasyon",
      status: "Onay bekliyor",
      risk: "normal",
    },
    {
      id: "wq-2",
      title: "AI: 12 takipte eksik belge tespit edildi",
      owner: "Avukat incelemesi",
      status: "Riskli",
      risk: "high",
    },
  ],
  recentMatters: [],
  enforcementFiles: [],
  uyapJobs: [],
};
