"use client";

import { useState } from "react";
import type { DeadlineComputeResponse } from "@hukukai/contracts";
import { isApiFailure, type ApiFailure } from "../../../api-client-client";

type LegalRule = {
  id: string;
  ruleKey: string;
  jurisdiction: string;
  triggerEvent: string;
  legalBasis: string;
};

type ComputeAction = (formData: FormData) => Promise<DeadlineComputeResponse | ApiFailure>;
type CreateAction = (formData: FormData) => Promise<void>;

export function DeadlineComputePanel({
  matterId,
  legalRules,
  computeAction,
  createAction,
}: {
  matterId: string;
  legalRules: LegalRule[];
  computeAction: ComputeAction;
  createAction: CreateAction;
}) {
  const [result, setResult] = useState<DeadlineComputeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const jurisdictionOptions = [...new Set(legalRules.map((r) => r.jurisdiction))];
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<string>("");
  const ruleOptions = legalRules.filter((r) => !selectedJurisdiction || r.jurisdiction === selectedJurisdiction);

  async function handleCompute(formData: FormData) {
    setLoading(true);
    setError(null);
    setResult(null);
    const res = await computeAction(formData);
    if (isApiFailure(res)) {
      setError(res.kind === "permission_denied" ? "Yetki yok" : "Hesaplama yapılamadı");
    } else {
      setResult(res);
    }
    setLoading(false);
  }

  function handlePersist() {
    if (!result) return;
    const formData = new FormData();
    formData.set("matterId", matterId);
    formData.set("label", labelRef ?? "Hesaplanan süre");
    formData.set("jurisdiction", selectedJurisdiction);
    formData.set("ruleKey", selectedRuleKey ?? "");
    formData.set("triggerEvent", selectedTriggerEvent ?? "");
    formData.set("triggerDate", selectedTriggerDate ?? "");
    createAction(formData);
  }

  // Track form values for persist
  const [labelRef, setLabel] = useState("");
  const [selectedRuleKey, setSelectedRuleKey] = useState("");
  const [selectedTriggerEvent, setSelectedTriggerEvent] = useState("");
  const [selectedTriggerDate, setSelectedTriggerDate] = useState("");

  return (
    <div className="live-form" style={{ borderTop: "2px solid var(--border, #e0e0e0)", paddingTop: "1rem" }}>
      <div>
        <h3>Süre hesapla</h3>
        <p>SPEC-013 deterministik süre motoru — kural seç, tetik tarihi gir, vadeyi gör.</p>
      </div>

      <form
        action={handleCompute}
        onChange={(e) => {
          const form = e.currentTarget;
          setSelectedJurisdiction(form.jurisdiction.value);
          setSelectedRuleKey(form.ruleKey.value);
          setSelectedTriggerEvent(form.triggerEvent.value);
          setSelectedTriggerDate(form.triggerDate.value);
        }}
      >
        <label>
          Mevzuat
          <select name="jurisdiction" required defaultValue="">
            <option value="" disabled>
              Seçin...
            </option>
            {jurisdictionOptions.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label>
          Kural
          <select name="ruleKey" required defaultValue="">
            <option value="" disabled>
              Seçin...
            </option>
            {ruleOptions.map((r) => (
              <option key={r.id} value={r.ruleKey}>
                {r.ruleKey} ({r.legalBasis})
              </option>
            ))}
          </select>
        </label>
        <label>
          Tetikleme olayı
          <select name="triggerEvent" required defaultValue="">
            <option value="" disabled>
              Seçin...
            </option>
            <option value="tebligat">Tebligat</option>
            <option value="tefhim">Tefhim</option>
            <option value="gerekceli_karar_tebligi">Gerekçeli karar tebliği</option>
            <option value="ilan">İlan</option>
            <option value="ogrenme">Öğrenme</option>
            <option value="mahkeme_karari">Mahkeme kararı</option>
          </select>
        </label>
        <label>
          Tetikleme tarihi
          <input name="triggerDate" type="date" required />
        </label>
        <button className="primary-button" type="submit" disabled={loading}>
          {loading ? "Hesaplanıyor..." : "Hesapla"}
        </button>
      </form>

      {error ? (
        <div style={{ color: "var(--danger, #c00)", fontSize: "0.875rem" }}>{error}</div>
      ) : null}

      {result ? (
        <div
          style={{
            background: "var(--surface-2, #f5f5f5)",
            borderRadius: "0.5rem",
            padding: "1rem",
            marginTop: "0.5rem",
          }}
        >
          <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "0.5rem" }}>
            <strong style={{ fontSize: "1.125rem" }}>
              Vade: {new Date(result.dueDate).toLocaleDateString("tr-TR")}
            </strong>
            {result.requiresLawyerReview ? (
              <span
                style={{
                  background: "#fff3cd",
                  color: "#856404",
                  padding: "0.125rem 0.5rem",
                  borderRadius: "0.25rem",
                  fontSize: "0.75rem",
                }}
              >
                lawyer_draft — avukat onayı gerekli
              </span>
            ) : null}
          </div>
          <div style={{ fontSize: "0.8125rem", color: "var(--text-2, #666)", marginBottom: "0.5rem" }}>
            Dayanak: {result.basis}
          </div>

          {result.steps.length > 0 ? (
            <details>
              <summary style={{ cursor: "pointer", fontSize: "0.875rem" }}>
                Hesaplama adımları ({result.steps.length})
              </summary>
              <ol style={{ fontSize: "0.8125rem", color: "var(--text-2, #555)", paddingLeft: "1.5rem" }}>
                {result.steps.map((step, i) => (
                  <li key={i} style={{ marginBottom: "0.25rem" }}>
                    {step}
                  </li>
                ))}
              </ol>
            </details>
          ) : null}

          {result.warnings.length > 0 ? (
            <div style={{ marginTop: "0.5rem" }}>
              {result.warnings.map((w, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: "0.8125rem",
                    color: "#856404",
                    background: "#fff3cd",
                    padding: "0.25rem 0.5rem",
                    borderRadius: "0.25rem",
                    marginBottom: "0.25rem",
                  }}
                >
                  ⚠ {w}
                </div>
              ))}
            </div>
          ) : null}

          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <input
              type="text"
              placeholder="Süre etiketi (örn. İstinaf başvuru süresi)"
              value={labelRef}
              onChange={(e) => setLabel(e.target.value)}
              style={{ flex: 1, padding: "0.375rem 0.5rem", fontSize: "0.875rem" }}
            />
            <button
              type="button"
              className="primary-button"
              onClick={handlePersist}
              disabled={!labelRef.trim()}
            >
              Süre olarak kaydet
            </button>
          </div>
          <p style={{ fontSize: "0.75rem", color: "var(--text-2, #888)", marginTop: "0.25rem" }}>
            Kaydedilen süre <code>needs_review</code> ve <code>ai_suggested</code> olarak işaretlenir.
          </p>
        </div>
      ) : null}
    </div>
  );
}
