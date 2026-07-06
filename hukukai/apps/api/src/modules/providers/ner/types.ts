// SPEC-004 §6 — NER (Named Entity Recognition) provider interface
// Used by the masking gateway to detect person names and addresses in text.
// Structured PII (TCKN, IBAN, etc.) is handled by regex patterns in masking.ts.
// NER handles the entities that regex cannot reliably detect.

export type NerEntityType = "person" | "address" | "organization";

export type NerEntity = {
  text: string;
  type: NerEntityType;
  start: number;
  end: number;
};

export interface NerProvider {
  id: string;
  extract(text: string): Promise<NerEntity[]>;
}
