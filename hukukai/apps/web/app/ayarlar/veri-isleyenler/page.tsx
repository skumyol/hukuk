import * as React from "react";
import { AppShell, StatusBadge } from "../../app-shell";
import { listProcessors, type ProcessorRegistryItem } from "../../processor-api";
import type { ApiFailure } from "../../api-client";

export default function VeriIsleyenlerPage() {
  const processorsPromise = listProcessors(true);

  return (
    <AppShell activeRoute="/ayarlar">
      <main className="page-frame" aria-label="Veri İşleyenler">
        <section className="page-heading">
          <div>
            <h1>Veri İşleyenler</h1>
            <p>
              KVKK kapsamında kişisel verileri işleyen tüm veri işleyenler, alt işleyenler ve
              yurt dışına aktarım dayanakları.
            </p>
          </div>
          <StatusBadge tone="info">KVKK m.9</StatusBadge>
        </section>

        <React.Suspense fallback={<div className="loading-state">Yükleniyor…</div>}>
          <ProcessorContent processorsPromise={processorsPromise} />
        </React.Suspense>
      </main>
    </AppShell>
  );
}

async function ProcessorContent({
  processorsPromise,
}: {
  processorsPromise: Promise<{ items: ProcessorRegistryItem[] } | ApiFailure>;
}) {
  const result = await processorsPromise;

  if ("kind" in result && result.kind === "api_unavailable") {
    return (
      <div className="panel">
        <StatusBadge tone="warning">API bağlantısı yok</StatusBadge>
        <p>Veri işleyenler listesi görüntülenemiyor. API servisinin çalıştığından emin olun.</p>
      </div>
    );
  }

  if ("kind" in result && result.kind === "permission_denied") {
    return (
      <div className="panel">
        <StatusBadge tone="danger">Yetki yok</StatusBadge>
        <p>Bu sayfayı görüntülemek için giriş yapmış olmanız gerekir.</p>
      </div>
    );
  }

  const { items } = result as { items: ProcessorRegistryItem[] };

  return (
    <section className="panel panel--flush">
      <div className="panel-header">
        <div>
          <h2>Veri İşleyen Kayıtları</h2>
          <p>
            Sistem genelinde kullanılan veri işleyenler ve büroya özel eklemeler. Aktif DPA'sı
            olmayan kayıtlar uyarı ile işaretlenir.
          </p>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Sağlayıcı</th>
              <th>Hizmet</th>
              <th>Rol</th>
              <th>Ülke/Bölge</th>
              <th>Aktarım Dayanağı</th>
              <th>Standart Sözleşme</th>
              <th>DPA</th>
              <th>Alt İşleyenler</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {items.map((processor) => {
              const dpaMissing = !processor.dpaRef || processor.dpaRef.includes("pending");
              return (
                <tr key={processor.id}>
                  <td>
                    <strong>{processor.name}</strong>
                    {processor.tenantId === null && <span>Sistem</span>}
                  </td>
                  <td>{processor.serviceKind}</td>
                  <td>{processor.role}</td>
                  <td className="mono">
                    {processor.country ?? "—"}
                    {processor.region ? ` / ${processor.region}` : ""}
                  </td>
                  <td>{formatTransferBasis(processor.transferBasis)}</td>
                  <td>
                    {processor.standardContractType ? (
                      <span>{processor.standardContractType}</span>
                    ) : (
                      <span className="mono">—</span>
                    )}
                  </td>
                  <td>
                    {dpaMissing ? (
                      <StatusBadge tone="warning">Bekliyor</StatusBadge>
                    ) : (
                      <StatusBadge tone="success">Var</StatusBadge>
                    )}
                  </td>
                  <td>
                    {processor.subprocessorChain.length > 0
                      ? processor.subprocessorChain.map((sp) => sp.name).join(", ")
                      : "—"}
                  </td>
                  <td>
                    <StatusBadge tone={processor.isActive ? "success" : "neutral"}>
                      {processor.isActive ? "Aktif" : "Pasif"}
                    </StatusBadge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {items.some((p) => !p.dpaRef || p.dpaRef.includes("pending")) && (
        <div className="notice-banner">
          <p>
            DPA'sı bekleyen veri işleyenler için sözleşme imzalanması gereklidir (L4 blocker).
            KVKK Board'a DPA imzalamadan sonra 5 iş günü içinde bildirim yapılmalıdır (L3).
          </p>
        </div>
      )}
    </section>
  );
}

function formatTransferBasis(basis: string): string {
  const labels: Record<string, string> = {
    none: "Yok",
    not_personal_data: "Kişisel veri değil",
    adequacy_decision: "Yeterlilik kararı",
    standard_contract_controller_to_controller: "SC C→C",
    standard_contract_controller_to_processor: "SC C→P",
    standard_contract_processor_to_processor: "SC P→P",
    standard_contract_processor_to_controller: "SC P→C",
    bcr: "BCR",
    undertaking_board_permission: "Taahhüt (Kurul izni)",
    public_body_agreement_board_permission: "Kamu kurumu sözleşmesi (Kurul izni)",
    exceptional_explicit_consent_informed_risks: "İstisnai açık rıza",
    exceptional_contract_with_data_subject: "İstisnai — veri sahibiyle sözleşme",
    exceptional_contract_for_data_subject_benefit: "İstisnai — veri sahibi yararına",
    exceptional_overriding_public_interest: "İstisnai — kamu yararı",
    exceptional_claims: "İstisnai — hak talepleri",
    exceptional_vital_interests: "İstisnai — hayati çıkarlar",
    exceptional_public_register: "İstisnai — kamu kaydı",
    other_do_not_use_without_legal_review: "Diğer (hukuki inceleme gerekli)",
  };
  return labels[basis] ?? basis;
}
