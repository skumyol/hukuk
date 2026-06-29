# ADR-006: Data Residency

**Status:** Accepted with default; business sign-off pending. Implements `system-architecture.md` D1 / Layer 0.
**Related:** ADR-004 (RLS shared DB vs. db-per-tenant), ADR-005 (AI inference region).

## Context

The product serves Turkish law offices and markets itself as KVKK-aligned. Some customers — especially larger firms and anyone holding state/corporate-sensitive matters — may **contractually require that data physically reside in Turkey**. The MVP runs on a **Hetzner VPS in the EU** (Germany/Finland — close to Turkey, low cost); no major provider (Hetzner, AWS, GCP) offers a Turkey region. KVKK permits cross-border transfer under specific conditions (consent, or adequate safeguards), so EU hosting is workable but is not the same as in-country residency. This decision reconciles the marketing posture, the legal reality, and the infrastructure — for the VPS MVP now and the cloud migration later.

## Decision

**Two-tier residency model.**

1. **Default (Standard / pilot / SMB tenants): EU-hosted, KVKK-safeguarded.** Data lives on the **Hetzner EU VPS** (and, post-migration, an EU region of AWS/GCP) in the shared multi-tenant DB (ADR-004). KVKK posture: explicit data-processing terms, documented safeguards, recorded processing/transfer basis for cross-border processing (including explicit consent where required, and standard contracts/safeguards where applicable), encryption at rest/in transit, and data-subject rights (export/delete) implemented. **Marketing language is corrected from "Turkey-hosted" to "EU-hosted (Hetzner), KVKK-aligned."**

2. **Enterprise / residency-required tenants: TR-resident single-tenant deployment.** For customers whose contracts require in-country data, offer a **dedicated single-tenant deployment** on **Turkish infrastructure** (a Turkish IaaS/datacenter, or customer on-prem). This reuses the **database-per-tenant** path kept open in ADR-004 and the **single-node deployment topology** the VPS MVP already uses. Same application, isolated stack, data in Turkey.

3. **Topology stays portable.** No host-specific assumptions are hard-coded. Host, region, endpoints, and provider services are config variables, so the TR-resident stack (and the future cloud stack) is a deployment variant, not a fork. The single-node Docker Compose MVP is itself a template for the single-tenant TR deployment.

## Rationale

This avoids two failure modes: (a) over-promising "data in Turkey" while running in the EU (a claim that fails diligence), and (b) blocking the product on the absence of a Turkey region anywhere. The default tier ships now on cheap EU infrastructure with honest KVKK framing; the enterprise tier wins residency-strict customers without compromising the main architecture. KVKK explicitly contemplates cross-border transfer with safeguards/consent, so the default tier is lawful when implemented correctly — but we let customers who need strict residency pay for it rather than forcing it on everyone.

## Alternatives considered

- **Claim "Turkey-hosted" while hosting in the EU** — rejected: false; fails customer/legal diligence.
- **Turkish infrastructure for everyone from day one** — rejected for default: higher cost/ops burden, slows the MVP. Reserved for the enterprise tier where it's required.
- **US/global hosting with a DPA** — rejected: weakest KVKK posture; needless cross-border exposure.
- **EU hosting but pretend residency is solved** — rejected: residency and "EU-hosted" are different promises; we state which we make.

## Consequences

- **Sales/marketing must use the corrected claim** for the default tier and position TR-residency as an enterprise option.
- The **AI inference posture (ADR-005)** aligns: EU-hosted (or masked) inference for the default tier; the TR-resident tier likely restricts private-data inference to **local-helper / TR-hosted models** only.
- Deployment must stay **host/region-parameterized**; a periodic "can we stand up the single-tenant TR stack" drill validates portability.
- KVKK obligations (aydınlatma metni, consent records, VERBİS considerations, data-subject export/delete) are implemented in the product regardless of tier.

## Open questions (sign-off)

- Does any **pilot or near-term anchor customer** contractually require data in Turkey? If yes, the TR-resident stack moves earlier in the roadmap.
- Which Turkish IaaS/datacenter for the enterprise tier (evaluate when first required).
- Legal review of the exact KVKK cross-border basis used for the default tier (consent vs. safeguards).
- **VERBİS registration is a launch blocker, not just an open question** — tracked in `docs/product/launch-blockers.md` (L1). Confirm applicability with counsel and register (if required) before any real tenant goes live.
