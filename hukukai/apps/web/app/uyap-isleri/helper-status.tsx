"use client";

import type { HelperInfo } from "../helper-bridge";
import type { HelperConnectionState } from "../helper-bridge";
import { StatusBadge } from "../ui-badges";

type HelperStatusCardProps = {
  state: HelperConnectionState;
  info: HelperInfo | null;
  onPair: () => void;
  onDisconnect: () => void;
  onRediscover: () => void;
};

const stateLabels: Record<HelperConnectionState, string> = {
  discovering: "Helper aranıyor...",
  not_found: "Helper bulunamadı",
  found: "Helper bulundu",
  pairing: "Eşleştiriliyor...",
  paired: "Eşleştirildi",
  pair_failed: "Eşleştirme başarısız",
  disconnected: "Bağlantı kesildi",
};

const stateTones: Record<HelperConnectionState, "neutral" | "warning" | "success" | "danger" | "info"> = {
  discovering: "info",
  not_found: "warning",
  found: "neutral",
  pairing: "info",
  paired: "success",
  pair_failed: "danger",
  disconnected: "warning",
};

export function HelperStatusCard({ state, info, onPair, onDisconnect, onRediscover }: HelperStatusCardProps) {
  return (
    <section className="helper-status-card" aria-label="Helper durumu">
      <div className="helper-status-header">
        <h2>Native Helper</h2>
        <StatusBadge tone={stateTones[state]}>{stateLabels[state]}</StatusBadge>
      </div>

      {info && (
        <dl className="helper-info-grid">
          <dt>Sürüm</dt>
          <dd>{info.version}</dd>
          <dt>Protokol</dt>
          <dd>v{info.protocolVersion}</dd>
          <dt>Durum</dt>
          <dd>{info.status}</dd>
          <dt>Yetenekler</dt>
          <dd>{info.capabilities.length} adet</dd>
        </dl>
      )}

      {!info && state === "not_found" && (
        <div className="helper-not-found">
          <p>
            Native helper çalışmıyor. UYAP işlerini kullanmak için helper uygulamasını başlatın.
          </p>
          <button type="button" onClick={onRediscover} className="btn btn-secondary">
            Yeniden dene
          </button>
        </div>
      )}

      {info && state === "found" && (
        <button type="button" onClick={onPair} className="btn btn-primary">
          Eşleştir
        </button>
      )}

      {state === "paired" && (
        <button type="button" onClick={onDisconnect} className="btn btn-secondary">
          Bağlantıyı kes
        </button>
      )}

      {state === "pair_failed" && (
        <div className="helper-pair-failed">
          <p>Eşleştirme başarısız. Helper'ın çalıştığından emin olun.</p>
          <button type="button" onClick={onPair} className="btn btn-primary">
            Tekrar dene
          </button>
        </div>
      )}
    </section>
  );
}
