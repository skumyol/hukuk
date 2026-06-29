# SPEC-016: UYAP Kurumsal Web Servisi (Enterprise Mode)

**Status:** planned (enterprise tier — not MVP)
**Implements:** ADR-002 (`kurumsal_ws` mode), SPEC-003 §1b, `system-architecture.md` Layer 5
**Depends on:** SPEC-001 (`job`, `uyap_artifact`), SPEC-008 (job/worker)

## 1. Purpose

Defines the **official** UYAP integration path — the **Kurumsal UYAP Web Servisleri** (SOAP/XML over a dedicated TT VPN) — as an additive **enterprise** mode for institutions that qualify. It is **not** the MVP path (that's `portal_assist`, SPEC-003); it's the second integration mode the architecture anticipates so large büros / corporate legal departments can use the official API instead of portal automation.

## 2. Eligibility & access (hard gates — verified)

- Available **only to institutions with >4000 files** (private; >2000 public). A solo/small avukat does **not** qualify → they use `portal_assist`.
- Requires: a signed contract (e-İmza), İmza Sirküleri, Ticaret Sicil Gazetesi, application via the UYAP system, a **per-file-count fee**, and a **test → production** onboarding.
- Transport is a **dedicated TT VPN (lease line)** + SSL; SOAP/XML payloads.

These gates mean this mode is a **sales/onboarding-driven, per-tenant enablement**, not a self-serve feature.

## 3. Architectural shape

- **Server-to-UYAP**, not helper-based. Unlike `portal_assist`, no native helper / loopback bridge is involved — our API/worker talks to the UYAP web service over the institution's VPN. (The helper/e-İmza path remains for actions the web service doesn't cover.)
- **Same `job` / `uyap_artifact` model:** operations run as jobs (`kind='uyap_kurumsal_ws'`), with retries/audit (SPEC-008). Results (file data, safahat, documents) land as `uyap_artifact` / `document`, same as `portal_assist`.
- **Per-tenant credentials/VPN config** held in the secret store (SPEC-007 / D10); enabled only for tenants that have completed the official onboarding.
- **Adapter boundary:** a `UyapBackend` interface with two implementations — `PortalAssistBackend` (SPEC-003) and `KurumsalWsBackend` (this spec). Business logic (sync a dosya, pull safahat, import documents) is written against the interface, so enabling enterprise mode is a config + adapter swap, not a rewrite.

## 4. Capabilities (subject to the official WSDL)

The exact operations are defined by UYAP's WSDL (available only post-contract). Expected: query dava/icra files, pull file details + safahat, list/retrieve documents, push documents. Map each WSDL operation to a job kind and to our domain writes (CourtFile/Hearing/Deadline/Document as `needs_review` suggestions, same human-confirm rule as everything else).

## 5. Data flow & KVKK

- Even via the official service, **incoming data is tenant personal data** → stored under RLS (SPEC-001), in the EU/TR-resident stack per ADR-006.
- The VPN/SOAP transport is institution-to-UYAP; no third-party LLM/OCR sees it unless it goes through the normal masked/consented AI path (ADR-005).
- Auto-created deadlines/hearings/documents are `needs_review` (never silently confirmed), identical to `portal_assist`.

## 6. Open questions

- The actual WSDL/operation set (obtainable only after the official contract) — spec is a framework until then.
- Whether to host the VPN endpoint on the tenant's TR-resident stack (ADR-006) by default.
- Billing/eligibility workflow (sales-assisted enablement).

> **Status note:** kept as `planned` because it requires an institutional contract + VPN and >4000-file eligibility. The value of writing it now is that `job_kind`, the `UyapBackend` adapter, and the domain writes are designed so this slots in without rework.
