export type UdfMetaSuggestionKind = "matter" | "court_file";

export type UdfMetaSuggestion = {
  kind: UdfMetaSuggestionKind;
  field: string;
  value: string;
  reviewStatus: "needs_review";
};

const MATTER_FIELD_KEYS = new Set([
  "matter",
  "matterid",
  "matter_id",
  "referans",
  "reference",
  "referencecode",
  "reference_code",
  "dosya",
  "dosyano",
  "dosya_no",
  "fileno",
  "file_no",
]);

const COURT_FILE_FIELD_KEYS = new Set([
  "caseno",
  "case_no",
  "esas",
  "esasno",
  "esas_no",
  "karar",
  "kararno",
  "karar_no",
  "court",
  "courtname",
  "court_name",
  "courtunit",
  "court_unit",
  "mahkeme",
  "mahkemeadi",
  "mahkeme_adi",
  "uyapfileref",
  "uyap_file_ref",
]);

export function deriveUdfMetaSuggestions(
  meta?: Record<string, string>,
): UdfMetaSuggestion[] {
  if (!meta) return [];

  const suggestions: UdfMetaSuggestion[] = [];
  for (const [field, rawValue] of Object.entries(meta)) {
    const value = rawValue.trim();
    if (!value) continue;

    const key = normalizeMetaKey(field);
    if (MATTER_FIELD_KEYS.has(key)) {
      suggestions.push({ kind: "matter", field, value, reviewStatus: "needs_review" });
      continue;
    }

    if (COURT_FILE_FIELD_KEYS.has(key)) {
      suggestions.push({ kind: "court_file", field, value, reviewStatus: "needs_review" });
    }
  }

  return suggestions;
}

function normalizeMetaKey(field: string): string {
  return field
    .trim()
    .toLowerCase()
    .replace(/[\s.-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}
