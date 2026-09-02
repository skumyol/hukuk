"use client";

import { useCallback, useState } from "react";
import { useHelperDiscovery } from "../helper-bridge";
import { HelperStatusCard } from "./helper-status";
import { JobQueue } from "./job-queue";
import { SyncReviewPanel } from "./sync-review";
import { UetsInbox } from "./uets-inbox";

export function UyapIsleriContent() {
  const { state, info, client, pair, disconnect, rediscover } = useHelperDiscovery();
  const [refreshKey, setRefreshKey] = useState(0);

  const handleConfirm = useCallback((_jobId: string) => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleSyncResolved = useCallback((_reviewId: string) => {
    setRefreshKey((k) => k + 1);
  }, []);

  return (
    <main className="page-frame" aria-label="UYAP İşleri">
      <section className="page-heading">
        <div>
          <h1>UYAP İşleri</h1>
          <p>UYAP-adjacent işleri güvenli biçimde incele ve onayla.</p>
        </div>
      </section>

      <HelperStatusCard
        state={state}
        info={info}
        onPair={pair}
        onDisconnect={disconnect}
        onRediscover={rediscover}
      />

      {state === "paired" && client && (
        <>
          <SyncReviewPanel refreshKey={refreshKey} onResolved={handleSyncResolved} />
          <UetsInbox client={client} />
          <JobQueue onConfirm={handleConfirm} refreshKey={refreshKey} />
        </>
      )}

      {state !== "paired" && (
        <section className="job-queue-placeholder">
          <p className="empty-state">
            İş kuyruğunu, senkron incelemeyi ve E-Tebligat kutusunu görmek için helper ile
            eşleştirin.
          </p>
        </section>
      )}
    </main>
  );
}
