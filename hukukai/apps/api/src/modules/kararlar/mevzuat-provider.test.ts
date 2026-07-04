import { describe, expect, test } from "bun:test";
import { StubMevzuatProvider, getMevzuatProvider, setMevzuatProvider } from "./mevzuat-provider";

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
