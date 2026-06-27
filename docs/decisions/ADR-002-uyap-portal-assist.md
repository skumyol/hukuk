# ADR-002: UYAP Portal-Assist Boundaries

## Decision

UYAP-related automation starts as user-driven portal assist. HukukAI must not store UYAP credentials or perform unsupported background activity.

## Rationale

High-volume enforcement users need UYAP speed, but legal and operational risk is high. The safe launch posture is a helper that operates under the user's own session and requires confirmation for UYAP-affecting actions.

## Consequences

- Every UYAP job has a user confirmation record.
- Failures are auditable and replayable.
- Official integration can be added later without changing the product model.
