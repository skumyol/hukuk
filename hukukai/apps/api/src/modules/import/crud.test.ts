import { describe, expect, test } from "bun:test";
import {
  dedupeKey,
  parseCsv,
  validateClientRow,
  validateImportRow,
  validateMatterRow,
  validateTckn,
  validateVkn,
} from "./parser";

describe("CSV import — parsing", () => {
  test("parseCsv parses simple CSV", () => {
    const csv =
      "kind,displayName,vkn\nperson,Ayse Kaya,12345678901\norganization,Kaya AŞ,1234567890";
    const { headers, rows } = parseCsv(csv);
    expect(headers).toEqual(["kind", "displayName", "vkn"]);
    expect(rows).toHaveLength(2);
    expect(rows[0].kind).toBe("person");
    expect(rows[0].displayName).toBe("Ayse Kaya");
  });

  test("parseCsv handles quoted fields with commas", () => {
    const csv = 'name,notes\n"Kaya, Ayse","some, notes"';
    const { rows } = parseCsv(csv);
    expect(rows[0].name).toBe("Kaya, Ayse");
    expect(rows[0].notes).toBe("some, notes");
  });

  test("parseCsv handles empty input", () => {
    const { headers, rows } = parseCsv("");
    expect(headers).toEqual([]);
    expect(rows).toEqual([]);
  });
});

describe("CSV import — validation", () => {
  test("validateTckn accepts valid TCKN", () => {
    expect(validateTckn("10000000146")).toBe(true);
  });

  test("validateTckn rejects invalid TCKN", () => {
    expect(validateTckn("12345678901")).toBe(false);
    expect(validateTckn("12345")).toBe(false);
    expect(validateTckn("")).toBe(false);
  });

  test("validateVkn accepts 10-digit VKN", () => {
    expect(validateVkn("1234567890")).toBe(true);
  });

  test("validateVkn rejects invalid VKN", () => {
    expect(validateVkn("12345")).toBe(false);
    expect(validateVkn("1234567891")).toBe(false);
    expect(validateVkn("")).toBe(false);
  });

  test("validateClientRow rejects missing displayName", () => {
    const errors = validateClientRow({ kind: "person", displayName: "" });
    expect(errors).toContain("displayName is required");
  });

  test("validateClientRow rejects invalid kind", () => {
    const errors = validateClientRow({ kind: "company", displayName: "Test" });
    expect(errors.some((e) => e.includes("kind"))).toBe(true);
  });

  test("validateMatterRow requires clientId and title", () => {
    const errors = validateMatterRow({ kind: "litigation" });
    expect(errors).toContain("clientId is required");
    expect(errors).toContain("title is required");
  });

  test("validateMatterRow rejects malformed UUID fields before database insert", () => {
    const errors = validateMatterRow({
      clientId: "client-1",
      ownerUserId: "owner-1",
      title: "Test",
      kind: "litigation",
    });
    expect(errors).toContain("clientId must be a valid UUID");
    expect(errors).toContain("ownerUserId must be a valid UUID");
  });

  test("validateMatterRow rejects invalid kind", () => {
    const errors = validateMatterRow({ clientId: "c1", title: "Test", kind: "criminal" });
    expect(errors.some((e) => e.includes("kind"))).toBe(true);
  });

  test("validateImportRow rejects malformed party references", () => {
    const errors = validateImportRow("party", {
      matterId: "matter-1",
      clientId: "client-1",
      role: "davaci",
      displayName: "Ayse Kaya",
    });
    expect(errors).toContain("matterId must be a valid UUID");
    expect(errors).toContain("clientId must be a valid UUID");
  });

  test("validateImportRow rejects malformed deadline references", () => {
    const errors = validateImportRow("deadline", {
      matterId: "matter-1",
      label: "Istinaf",
      dueAt: "2026-07-01",
    });
    expect(errors).toContain("matterId must be a valid UUID");
  });
});

describe("CSV import — dedupe", () => {
  test("dedupeKey for client uses vkn when present", () => {
    const key = dedupeKey("client", { vkn: "1234567890", displayName: "Test" });
    expect(key).toBe("client:vkn:1234567890");
  });

  test("dedupeKey for client falls back to name", () => {
    const key = dedupeKey("client", { displayName: "Test Client" });
    expect(key).toBe("client:name:test client");
  });

  test("dedupeKey for matter uses referenceCode", () => {
    const key = dedupeKey("matter", { referenceCode: "2026/123", title: "Test" });
    expect(key).toBe("matter:ref:2026/123");
  });

  test("dedupeKey for deadline uses matterId+label+dueAt", () => {
    const key = dedupeKey("deadline", {
      matterId: "m1",
      label: "Istinaf",
      dueAt: "2026-07-01",
    });
    expect(key).toBe("deadline:m1:istinaf:2026-07-01T00:00:00.000Z");
  });

  test("dedupeKey returns undefined for missing fields", () => {
    expect(dedupeKey("client", { displayName: "" })).toBeUndefined();
    expect(dedupeKey("matter", { title: "Test" })).toBeUndefined();
  });
});
