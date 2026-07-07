"use client";

import type { BridgeEvent, TebligatMetadata, UetsScanInboxResult } from "@hukukai/contracts";
import type { BridgeClient } from "../helper-bridge";
import { useCallback, useState } from "react";

type UetsInboxProps = {
  client: BridgeClient;
};

type ScanState = "idle" | "scanning" | "scanned" | "fetching" | "error";

export function UetsInbox({ client }: UetsInboxProps) {
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [tebligatlar, setTebligatlar] = useState<TebligatMetadata[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fetchingId, setFetchingId] = useState<string | null>(null);

  const hasUetsCapability = client.capabilities.includes("uets.ingest");

  const handleScan = useCallback(() => {
    if (!hasUetsCapability) return;
    setScanState("scanning");
    setError(null);
    setTebligatlar([]);

    const cmdId = `scan-${Date.now()}`;
    const timeout = setTimeout(() => {
      setScanState("error");
      setError("Tarama zaman aşımına uğradı.");
    }, 10000);

    client.onEvent((event: BridgeEvent) => {
      if (event.id !== cmdId) return;
      if (event.type === "result") {
        clearTimeout(timeout);
        const data = event.data as unknown as UetsScanInboxResult;
        setTebligatlar(data?.tebligatlar ?? []);
        setScanState("scanned");
      } else if (event.type === "error") {
        clearTimeout(timeout);
        setError(event.reason);
        setScanState("error");
      }
    });

    client.sendCommand({
      id: cmdId,
      name: "uets.scanInbox",
      params: {},
    });
  }, [client, hasUetsCapability]);

  const handleFetch = useCallback(
    (tebligatId: string) => {
      setFetchingId(tebligatId);
      setError(null);

      const cmdId = `fetch-${tebligatId}-${Date.now()}`;
      const timeout = setTimeout(() => {
        setFetchingId(null);
        setError("Tebligat indirme zaman aşımına uğradı.");
      }, 15000);

      client.onEvent((event: BridgeEvent) => {
        if (event.id !== cmdId) return;
        if (event.type === "result") {
          clearTimeout(timeout);
          setFetchingId(null);
        } else if (event.type === "error") {
          clearTimeout(timeout);
          setError(event.reason);
          setFetchingId(null);
        }
      });

      client.sendCommand({
        id: cmdId,
        name: "uets.fetchTebligat",
        params: { tebligatId },
      });
    },
    [client],
  );

  if (!hasUetsCapability) {
    return (
      <section className="uets-inbox">
        <h2>E-Tebligat (UETS)</h2>
        <p className="empty-state">
          Helper UETS yeteneği sunmuyor. Helper sürümünüzü güncelleyin.
        </p>
      </section>
    );
  }

  return (
    <section className="uets-inbox">
      <div className="uets-inbox-header">
        <h2>E-Tebligat (UETS)</h2>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleScan}
          disabled={scanState === "scanning"}
        >
          {scanState === "scanning" ? "Taranıyor..." : "Kutuyu Tara"}
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      {scanState === "scanned" && tebligatlar.length === 0 && (
        <p className="empty-state">Yeni tebligat yok.</p>
      )}

      {tebligatlar.length > 0 && (
        <table className="tebligat-table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Gönderen</th>
              <th>Tür</th>
              <th>Durum</th>
              <th>Özet</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {tebligatlar.map((t) => (
              <tr key={t.tebligatId}>
                <td>{t.tebligatTarihi}</td>
                <td>{t.gonderen}</td>
                <td>{t.tebligatTuru}</td>
                <td>
                  <span className={`tag ${t.durum === "okundu" ? "done" : "todo"}`}>
                    {t.durum}
                  </span>
                </td>
                <td>{t.ozet ?? "—"}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => handleFetch(t.tebligatId)}
                    disabled={fetchingId === t.tebligatId}
                  >
                    {fetchingId === t.tebligatId ? "İndiriliyor..." : "İndir"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
