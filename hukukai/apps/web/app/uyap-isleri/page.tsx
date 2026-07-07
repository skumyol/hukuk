"use client";

import { useCallback, useState } from "react";
import { AppShell } from "../app-shell";
import { useHelperDiscovery } from "../helper-bridge";
import { HelperStatusCard } from "./helper-status";
import { JobQueue } from "./job-queue";
import { UetsInbox } from "./uets-inbox";

export default function UyapIsleriPage() {
  const { state, info, client, pair, disconnect, rediscover } = useHelperDiscovery();
  const [refreshKey, setRefreshKey] = useState(0);

  const handleConfirm = useCallback((jobId: string) => {
    setRefreshKey((k) => k + 1);
  }, []);

  return (
    <AppShell activeRoute="/uyap-isleri">
      <main className="page-frame">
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
            <UetsInbox client={client} />
            <JobQueue onConfirm={handleConfirm} refreshKey={refreshKey} />
          </>
        )}

        {state !== "paired" && (
          <section className="job-queue-placeholder">
            <p className="empty-state">
              İş kuyruğunu ve E-Tebligat kutusunu görmek için helper ile eşleştirin.
            </p>
          </section>
        )}
      </main>
    </AppShell>
  );
}
