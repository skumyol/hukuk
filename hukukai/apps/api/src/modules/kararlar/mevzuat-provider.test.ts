import { describe, expect, test } from "bun:test";
import {
  extractArticle,
  getMevzuatProvider,
  resolveLawNumber,
  StubMevzuatProvider,
  setMevzuatProvider,
} from "./mevzuat-provider";

describe("MevzuatProvider — Stub", () => {
  test("fetch returns legislation text with freshness stamp", async () => {
    const provider = new StubMevzuatProvider();
    const result = await provider.fetch({
      kanun: "Türk Borçlar Kanunu",
      madde: "1",
    });

    expect(result.title).toBe("Türk Borçlar Kanunu");
    expect(result.articleNo).toBe("1");
    expect(result.text).toContain("Madde 1");
    expect(result.fetchedAt).toBeDefined();
    expect(result.staleWarning).toBe(false);
  });

  test("fetch uses defaults when params missing", async () => {
    const provider = new StubMevzuatProvider();
    const result = await provider.fetch({});

    expect(result.title).toBeDefined();
    expect(result.articleNo).toBeDefined();
    expect(result.text).toBeDefined();
  });

  test("fetch includes query in text", async () => {
    const provider = new StubMevzuatProvider();
    const result = await provider.fetch({ query: "sözleşme" });

    expect(result.text).toContain("sözleşme");
  });
});

describe("MevzuatProvider — singleton", () => {
  test("getMevzuatProvider returns stub by default", () => {
    setMevzuatProvider(null as unknown as import("./mevzuat-provider").MevzuatProvider);
    const provider = getMevzuatProvider();
    expect(provider).toBeDefined();
  });
});

describe("MevzuatProvider — govtr helpers", () => {
  test("resolveLawNumber accepts numeric law numbers and common Turkish abbreviations", () => {
    expect(resolveLawNumber("6098")).toBe("6098");
    expect(resolveLawNumber("Türk Borçlar Kanunu")).toBe("6098");
    expect(resolveLawNumber("HMK")).toBe("6100");
    expect(resolveLawNumber("KVKK")).toBe("6698");
  });

  test("extractArticle returns the requested article block", () => {
    const text = `
MADDE 1- Birinci madde metni.
Devam satırı.

MADDE 2- İkinci madde metni.
`;
    expect(extractArticle(text, "1")).toContain("Birinci madde");
    expect(extractArticle(text, "1")).not.toContain("İkinci madde");
  });
});
