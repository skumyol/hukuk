"use client";

import type { DeadlineComputeResponse } from "@hukukai/contracts";
import { useState } from "react";
import { type ApiFailure, isApiFailure } from "../../../api-client-client";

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
  const ruleOptions = legalRules.filter(
    (r) => !selectedJurisdiction || r.jurisdiction === selectedJurisdiction,
  );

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
    <div
      className="live-form"
      style={{ borderTop: "2px solid var(--color-border)", paddingTop: "1rem" }}
    >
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

      {error ? <div className="compute-error">{error}</div> : null}

      {result ? (
        <div className="compute-result">
          <div className="compute-result-header">
            <strong className="compute-vade">
              Vade: {new Date(result.dueDate).toLocaleDateString("tr-TR")}
            </strong>
            {result.requiresLawyerReview ? (
              <span className="compute-lawyer-badge">lawyer_draft — avukat onayı gerekli</span>
            ) : null}
          </div>
          <div className="compute-basis">Dayanak: {result.basis}</div>

          {result.steps.length > 0 ? (
            <details>
              <summary style={{ cursor: "pointer", fontSize: "0.875rem" }}>
                Hesaplama adımları ({result.steps.length})
              </summary>
              <ol className="compute-steps">
                {result.steps.map((step, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: stable index
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </details>
          ) : null}

          {result.warnings.length > 0 ? (
            <div className="compute-warnings">
              {result.warnings.map((w, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: stable index
                <div key={i} className="compute-warning">
                  ⚠ {w}
                </div>
              ))}
            </div>
          ) : null}

          <div className="compute-persist-row">
            <input
              type="text"
              placeholder="Süre etiketi (örn. İstinaf başvuru süresi)"
              value={labelRef}
              onChange={(e) => setLabel(e.target.value)}
              className="compute-persist-input"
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
          <p className="compute-persist-hint">
            Kaydedilen süre <code>needs_review</code> ve <code>ai_suggested</code> olarak
            işaretlenir.
          </p>
        </div>
      ) : null}
    </div>
  );
}
