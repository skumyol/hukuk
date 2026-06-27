# Architecture Review Snapshot

## Verdict

The previous local-first desktop AI assistant was technically thoughtful but strategically misaligned with the chosen target: cloud web-first, high-volume Turkish legal practice ERP.

## What Changed

- Web app is now the primary interface.
- API/database layer is the system of record.
- Native helper is a companion, not the main product.
- ERP/enforcement workflows are first-class.
- AI is embedded into verified legal workflows.

## Remaining Risks

- UYAP integration must stay user-driven and legally reviewed.
- Broad ERP scope is large; implementation must still ship in slices.
- AI quality requires evals, citations, and rejection paths.
- Compliance posture requires audit, consent, tenant isolation, export, deletion, and retention from the start.
