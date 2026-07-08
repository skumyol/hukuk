# Upstream References — Official UYAP Integration & Open-Source We Can Use

Research on how UYAP integration actually works in Turkey, and the open-source projects we can reuse or learn from. **Always verify each project's license before vendoring code** (several have no published LICENSE — usable as reference, not necessarily as redistributed code).

## Official UYAP integration — the real picture

There is **no public developer API for the UYAP *Avukat* Portal.** Two official paths exist, and they bound our design:

1. **Avukat Portal (individual lawyers) — portal-assist only.**
   Lawyers authenticate to `avukat.uyap.gov.tr` with **e-İmza / m-İmza / e-Devlet** and do everything through the web portal (open dava/icra, send signed documents, query safahat, hearings). There is **no API** for third parties. Every commercial vendor (Zirve, **SHA Yazılım "UYAP Toplu Sorgu"**, Av. Asistan, etc.) therefore performs **portal-assist / automation under the lawyer's own e-İmza session** — exactly what ADR-002 / SPEC-003 specify. This confirms portal-assist is the correct *and only* path for the MVP and for small/solo offices.

2. **Kurumsal UYAP Web Servisleri (institutions) — the official SOAP API, but gated.**
   An official **SOAP/XML over SSL** web-service exists, delivered over a dedicated **TT VPN (lease line)**. It is restricted to institutions with **> 4000 files (private companies)** / > 2000 (public), requires a signed contract (e-İmza), İmza Sirküleri, Ticaret Sicil Gazetesi, a per-file-count fee, and a test→production onboarding. This is a **high-volume enterprise path**, not a general ISV API — suitable later for a large büro or corporate legal department, not for a single pilot avukat.

**Design consequence:** model **two UYAP modes** — `portal_assist` (helper + e-İmza, all users, MVP) and `kurumsal_ws` (official SOAP/VPN, enterprise tier, >4000 files). Mode 2 is additive: it plugs into the same `job`/artifact model, just with an official transport instead of portal automation. (Encoded in SPEC-003 §1b.)

## Open-source we can use / take inspiration from

| Project | What it is | How we use it | License |
|---|---|---|---|
| **saidsurucu/UDF-Toolkit** (Python, ~74★) | UDF↔DOCX/PDF/MD, DOCX→UDF, scanned-PDF→UDF, **+ `Docs.md` documenting the UDF format** | Basis for our UDF **parser** (SPEC-005 §5, recovers the lost `parser_legacy`) **and** UDF **generation** ("draft dilekçe → export `.udf` to file to UYAP") | ⚠ no published LICENSE — use the format docs freely; **contact author before reusing code** |
| **saidsurucu/yargi-mcp** | MCP server for Yargıtay/Danıştay/AYM/Bedesten/emsal | Already our kararlar tool layer (SPEC-012 §5) | check repo |
| **mertcelen/udf-okuyucu** (JS) | Client-side UDF reader | In-browser UDF viewing (SPEC-010 viewer) | check repo |
| **flathub `tr.gov.uyap.Editor`** | Official UYAP Editör packaged (Flatpak) | Reference for UDF fidelity / round-trip testing | official tool |
| **DeepSeek-OCR** (open weights) | VLM OCR | OCR adapter, self-hostable for private docs (SPEC-005 §4a) | open weights (check terms) |
| **Mistral AI** (API) | LLM + OCR + Voxtral speech-to-text | **Implemented:** OCR via Mistral Document AI (EU-hosted, `@mistralai/mistralai` SDK), Voxtral voice model via OpenRouter | check terms |
| **OpenRouter** (API) | OpenAI-compatible gateway to multiple LLM/voice model families | **Implemented:** LLM, voice (Voxtral), and NER (llama-3.1) via `openai` SDK with `baseURL=https://openrouter.ai/api/v1` | check terms |
| **Ollama** (local) | Local LLM runtime — run models on-prem, no data leaves machine | **Implemented:** embedding (`qwen3-embedding:0.6b`), NER (`llama3.1:8b`), reranker (`bge-reranker-v2-m3`) — fully local, KVKK-safe | MIT |
| **OpenAI Whisper** (open) | Speech-to-text | Audio transcription, self-host for KVKK (SPEC-015) | MIT |
| **Ory Kratos** | Self-hosted identity | Auth (SPEC-006) | Apache-2.0 |
| **pgvector**, **Vercel AI SDK**, **Graphile Worker** | vector search, AI orchestration, job queue | SPEC-001/004/008 | OSI |

## e-İmza / m-İmza (the signing handoff)

Turkish qualified e-signature uses **smart cards / USB tokens** driven by vendor **PKCS#11** middleware (e.g. AKİS / ESYA-class). The native helper's `signature.handoff` (SPEC-003) should **drive the user's existing e-İmza middleware via PKCS#11** (or the lawyer's browser e-İmza flow) — never reimplement signing crypto. This keeps signing in the certified path and the private key on the card.

## Net takeaways

- Portal-assist (helper + e-İmza) is validated as the right MVP path; the official SOAP web service is a real **enterprise** add-on for >4000-file institutions.
- The **UDF-Toolkit + its format docs** de-risk the single most differentiating piece (native `.udf` read *and* write) — we don't start from zero.
- Sign via existing **PKCS#11 e-İmza middleware**, not custom crypto.
