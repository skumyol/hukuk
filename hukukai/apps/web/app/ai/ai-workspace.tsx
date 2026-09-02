"use client";

import type { AiAskResponse, AiMode } from "@hukukai/contracts";
import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "../ui-badges";
import { askAi } from "./ai-api";

const MODES: { value: AiMode; label: string; description: string }[] = [
  { value: "qa", label: "Soru-cevap", description: "Belgelerden kaynaklı cevap" },
  {
    value: "missing_doc_check",
    label: "Eksik belge",
    description: "Dosya için eksik belge tespiti",
  },
  { value: "draft", label: "Dilekçe taslağı", description: "AI destekli dilekçe taslağı" },
];

export function AiWorkspace() {
  const [mode, setMode] = useState<AiMode>("qa");
  const [matterId, setMatterId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiAskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    const response = await askAi({
      mode,
      message: message.trim(),
      matterId: matterId.trim() || undefined,
    });

    setLoading(false);

    if ("error" in response) {
      setError(response.error);
    } else {
      setResult(response);
    }
  }

  return (
    <div className="ai-workspace">
      {/* biome-ignore lint/a11y/useSemanticElements: intentional div */}
      <div className="mode-switch mode-switch--vertical" role="group" aria-label="AI modları">
        {MODES.map((m) => (
          <button
            key={m.value}
            className="mode-button"
            data-active={mode === m.value || undefined}
            aria-pressed={mode === m.value || undefined}
            onClick={() => setMode(m.value)}
            type="button"
          >
            <strong>{m.label}</strong>
            <span>{m.description}</span>
          </button>
        ))}
      </div>

      <div className="ai-main">
        <form onSubmit={handleSubmit} className="ai-form">
          <label htmlFor="ai-matter" className="form-label">
            Dosya (opsiyonel — özel belgeler için)
          </label>
          <input
            id="ai-matter"
            type="text"
            className="form-input"
            placeholder="Dosya ID"
            value={matterId}
            onChange={(e) => setMatterId(e.target.value)}
          />

          <label htmlFor="ai-message" className="form-label">
            Soru
          </label>
          <textarea
            id="ai-message"
            className="form-textarea"
            placeholder="Hukuki sorunuzu yazın..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            required
          />

          <button type="submit" className="primary-button" disabled={loading || !message.trim()}>
            {loading ? "Sorgulanıyor..." : "Sor"}
          </button>
        </form>

        {error && (
          <div className="ai-error">
            <strong>Hata:</strong> {error}
          </div>
        )}

        {result && <AiResult result={result} />}
      </div>
    </div>
  );
}

function AiResult({ result }: { result: AiAskResponse }) {
  if (result.status === "rejected") {
    return (
      <article className="ai-answer ai-answer--refusal">
        <StatusBadge tone="danger">reddedildi</StatusBadge>
        <h3>Yanıt reddedildi</h3>
        {result.notice && <p>{result.notice}</p>}
        <p className="ai-meta">
          Güven: {(result.confidence * 100).toFixed(0)}% ·{" "}
          {result.dataClass === "private" ? "özel" : "kamusal"} veri
          {result.masked && " · maskeli"}
        </p>
      </article>
    );
  }

  return (
    <article className="ai-answer">
      <StatusBadge tone={result.verification === "verified" ? "success" : "warning"}>
        {result.verification === "verified" ? "doğrulandı" : "uyarı"}
      </StatusBadge>

      {result.answer && (
        <div className="ai-answer-text">
          <pre className="ai-answer-pre">{result.answer}</pre>
        </div>
      )}

      {result.citations.length > 0 && (
        <div className="citation-row">
          <strong>Atıflar:</strong>
          {result.citations.map((c, i) => (
            <Link
              // biome-ignore lint/suspicious/noArrayIndexKey: stable index
              key={`${c.documentId}-${i}`}
              href={`/belgeler/${c.documentId}${c.page ? `?page=${c.page}` : ""}`}
              className={`citation-chip ${c.verification === "warning" ? "citation-chip--warning" : ""}`}
            >
              {c.page ? `s. ${c.page}` : "belge"}
              {c.verification === "warning" && " (düşük güven)"}
            </Link>
          ))}
        </div>
      )}

      {result.claims.length > 0 && (
        <div className="ai-claims">
          <strong>İddialar:</strong>
          <ul className="claim-list">
            {result.claims.map((claim, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: stable index
              <li key={i} className={`claim-item claim-item--${claim.verification}`}>
                <StatusBadge
                  tone={
                    claim.verification === "verified"
                      ? "success"
                      : claim.verification === "warning"
                        ? "warning"
                        : "danger"
                  }
                >
                  {claim.verification}
                </StatusBadge>
                <span>{claim.claimText}</span>
                {claim.reason && <span className="claim-reason">{claim.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.notice && <p className="ai-notice">{result.notice}</p>}

      <p className="ai-meta">
        Güven: {(result.confidence * 100).toFixed(0)}% ·{" "}
        {result.dataClass === "private" ? "özel" : "kamusal"} veri
        {result.masked && " · maskeli"}
        {result.provider && ` · ${result.provider}`}
        {result.model && ` · ${result.model}`}
      </p>
    </article>
  );
}
