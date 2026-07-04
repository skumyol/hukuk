import { describe, expect, test } from "bun:test";
import { deriveUdfMetaSuggestions } from "./udf-meta-suggestions";

describe("UDF meta suggestions", () => {
  test("creates needs_review matter suggestions from known matter fields", () => {
    const suggestions = deriveUdfMetaSuggestions({
      referenceCode: "M-2026-42",
      "Dosya No": "2026/123",
      ignored: "value",
    });

    expect(suggestions).toEqual([
      {
        kind: "matter",
        field: "referenceCode",
        value: "M-2026-42",
        reviewStatus: "needs_review",
      },
      {
        kind: "matter",
        field: "Dosya No",
        value: "2026/123",
        reviewStatus: "needs_review",
      },
    ]);
  });

  test("creates needs_review court file suggestions from known court fields", () => {
    const suggestions = deriveUdfMetaSuggestions({
      caseNo: "2026/123",
      courtName: "Istanbul 3. Asliye Hukuk Mahkemesi",
      uyap_file_ref: "UYAP-REF-1",
    });

    expect(suggestions).toEqual([
      {
        kind: "court_file",
        field: "caseNo",
        value: "2026/123",
        reviewStatus: "needs_review",
      },
      {
        kind: "court_file",
        field: "courtName",
        value: "Istanbul 3. Asliye Hukuk Mahkemesi",
        reviewStatus: "needs_review",
      },
      {
        kind: "court_file",
        field: "uyap_file_ref",
        value: "UYAP-REF-1",
        reviewStatus: "needs_review",
      },
    ]);
  });

  test("ignores blank or unknown metadata", () => {
    expect(
      deriveUdfMetaSuggestions({
        caseNo: " ",
        author: "Av. Mehmet",
      }),
    ).toEqual([]);
  });
});
