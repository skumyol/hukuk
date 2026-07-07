import { describe, expect, test } from "bun:test";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type PlaywrightModule = {
  chromium: {
    launch(options?: { headless?: boolean }): Promise<{
      newPage(): Promise<{
        goto(url: string): Promise<unknown>;
        locator(selector: string): {
          count(): Promise<number>;
          first(): { textContent(): Promise<string | null> };
        };
        title(): Promise<string>;
      }>;
      close(): Promise<void>;
    }>;
  };
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "../../native-helper/src/portal/__fixtures__");
const dynamicImport = new Function("specifier", "return import(specifier)") as (
  specifier: string,
) => Promise<unknown>;

async function loadPlaywright(): Promise<PlaywrightModule | null> {
  try {
    return (await dynamicImport("playwright")) as PlaywrightModule;
  } catch {
    return null;
  }
}

async function withFixturePage<T>(
  fixtureName: string,
  fn: (
    page: Awaited<
      ReturnType<Awaited<ReturnType<PlaywrightModule["chromium"]["launch"]>>["newPage"]>
    >,
  ) => Promise<T>,
): Promise<T | "skipped"> {
  const playwright = await loadPlaywright();
  if (!playwright) return "skipped";

  let browser: Awaited<ReturnType<PlaywrightModule["chromium"]["launch"]>>;
  try {
    browser = await playwright.chromium.launch({ headless: true });
  } catch (error) {
    if (String(error).includes("Executable doesn't exist")) return "skipped";
    throw error;
  }
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(fixturesDir, fixtureName)).toString());
    return await fn(page);
  } finally {
    await browser.close();
  }
}

describe("UYAP extension browser fixture harness", () => {
  test("case detail fixture renders extractable case fields in a real browser", async () => {
    const result = await withFixturePage("case-detail.html", async (page) => {
      expect(await page.title()).toContain("UYAP");
      expect(await page.locator('[data-field="esasNo"]').count()).toBeGreaterThan(0);
      expect(await page.locator("table#safahatTable tbody tr").count()).toBeGreaterThanOrEqual(3);
      expect(await page.locator("text=Ahmet Yılmaz").count()).toBeGreaterThan(0);
      return "checked";
    });

    if (result === "skipped") {
      console.warn(
        "[uyap-extension] Playwright browser unavailable; browser fixture harness skipped",
      );
    }
  }, 15_000);

  test("documents fixture exposes browser-clickable document links", async () => {
    const result = await withFixturePage("documents.html", async (page) => {
      expect(await page.locator("table#evrakTable tbody tr").count()).toBe(2);
      expect(await page.locator("a.evrak-indir").count()).toBe(2);
      const firstLinkText = await page.locator("a.evrak-indir").first().textContent();
      expect(firstLinkText?.trim().length).toBeGreaterThan(0);
      return "checked";
    });

    if (result === "skipped") {
      console.warn(
        "[uyap-extension] Playwright browser unavailable; browser fixture harness skipped",
      );
    }
  }, 15_000);
});
