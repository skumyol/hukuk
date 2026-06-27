# ADR-006: Data Residency

**Status:** Accepted with default; business sign-off pending. Implements `system-architecture.md` D1 / Layer 0.
**Related:** ADR-004 (RLS shared DB vs. db-per-tenant), ADR-005 (AI inference region).

## Context

The product serves Turkish law offices and markets itself as Turkey/KVKK-aligned. Some customers — especially larger firms and anyone holding state/corporate-sensitive matters — may **contractually require that data physically reside in Turkey**. The chosen infrastructure is AWS, which **has no Turkey region**; the nearest mature region is **eu-central-1 (Frankfurt)**. KVKK permits cross-border transfer under specific conditions (consent, or adequate safeguards), so EU hosting is workable but is not the same as in-country residency. This decision reconciles the marketing posture, the legal reality, and the infrastructure.

## Decision

**Two-tier residency model.**

1. **Default (Standard / pilot / SMB tenants): EU-hosted, KVKK-safeguarded.** Data lives in **AWS eu-central-1 (Frankfurt)** in the shared multi-tenant cluster (ADR-004). KVKK posture: explicit data-processing terms, documented safeguards, consent capture for any cross-border processing (incl. AI per ADR-005), encryption at rest/in transit, and data-subject rights (export/delete) implemented. **Marketing language is corrected from "Turkey-hosted" to "EU-hosted (Frankfurt), KVKK-compliant."**

2. **Enterprise / residency-required tenants: TR-resident single-tenant deployment.** For customers whose contracts require in-country data, offer a **dedicated single-tenant deployment** on **Turkish infrastructure** (a Turkish IaaS/datacenter, or customer on-prem). This reuses the **database-per-tenant** path already kept open in ADR-004 and the **single-tenant topology** kept reproducible via Terraform (ADR / D21). Same application, isolated stack, data in Turkey.

3. **Topology stays portable.** No Frankfurt-only assumptions are hard-coded. Region, endpoints, and provider-specific services are config/IaC variables so the TR-resident stack is a deployment variant, not a fork.

## Rationale

This avoids two failure modes: (a) over-promising "data in Turkey" while running on AWS Frankfurt (a claim that fails diligence), and (b) blocking the whole product on the absence of an AWS Turkey region. The default tier ships now on solid EU infrastructure with honest KVKK framing; the enterprise tier wins residency-strict customers without compromising the main architecture. KVKK explicitly contemplates cross-border transfer with safeguards/consent, so the default tier is lawful when implemented correctly — but we let customers who need strict residency pay for it rather than forcing it on everyone.

## Alternatives considered

- **Claim "Turkey-hosted" on AWS Frankfurt** — rejected: false; fails customer/legal diligence.
- **Turkish cloud for everyone from day one** — rejected for default: fewer managed services (no Bedrock/Aurora-equivalent maturity), higher ops burden, slows MVP. Reserved for the enterprise tier where it's required.
- **US/global region with DPA** — rejected: weakest KVKK posture; needless cross-border exposure.
- **EU region but pretend residency is solved** — rejected: residency and "EU-hosted" are different promises; we state which we make.

## Consequences

- **Sales/marketing must use the corrected claim** for the default tier and position TR-residency as an enterprise option.
- The **AI inference region (ADR-005)** aligns: EU-region inference for the default tier; the TR-resident tier likely restricts private-data inference to **local-helper / TR-hosted models** only.
- Terraform and the app must remain **provider/region-parameterized**; a periodic "can we stand up the single-tenant TR stack" drill validates portability.
- KVKK obligations (aydınlatma metni, consent records, VERBİS considerations, data-subject export/delete) are implemented in the product regardless of tier.

## Open questions (sign-off)

- Does any **pilot or near-term anchor customer** contractually require data in Turkey? If yes, the TR-resident stack moves earlier in the roadmap.
- Which Turkish IaaS/datacenter for the enterprise tier (evaluate when first required).
- Legal review of the exact KVKK cross-border basis used for the default tier (consent vs. safeguards) and VERBİS registration triggers.
