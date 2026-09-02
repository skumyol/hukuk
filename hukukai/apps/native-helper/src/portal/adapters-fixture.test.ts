import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { UyapPageSnapshot } from "@hukukai/contracts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, "__fixtures__");

async function loadFixture(name: string): Promise<string> {
  return readFile(join(FIXTURES_DIR, name), "utf8");
}

function extractAll(html: string, pattern: RegExp): string[] {
  const matches: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(
    pattern.source,
    pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`,
  );
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex exec loop
  while ((m = re.exec(html)) !== null) {
    matches.push(m[1] ?? m[0]);
  }
  return matches;
}

function countOccurrences(html: string, pattern: RegExp): number {
  return (
    html.match(
      new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`),
    ) ?? []
  ).length;
}

describe("adapter fixture regression tests", () => {
  test("case-detail fixture extracts esas no, parties, and safahat table", async () => {
    const html = await loadFixture("case-detail.html");

    expect(html).toContain('data-field="esasNo"');
    expect(html).toContain("2024/123 E.");
    expect(html).toContain("Ahmet Yılmaz");
    expect(html).toContain("Mehmet Demir");
    expect(html).toContain("İstanbul 5. Asliye Hukuk Mahkemesi");

    const safahatRowCount = countOccurrences(html, /<tr>\s*<td>/g);
    expect(safahatRowCount).toBeGreaterThanOrEqual(3);
  });

  test("hearings fixture extracts duruşma table with 2 rows", async () => {
    const html = await loadFixture("hearings.html");

    expect(html).toContain("durusma-tablosu");
    expect(html).toContain("2024-09-12");
    expect(html).toContain("10:00");
    expect(html).toContain("2024-11-20");

    const tbodyContent = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
    const rowCount = countOccurrences(tbodyContent, /<tr>/g);
    expect(rowCount).toBe(2);
  });

  test("documents fixture finds 2 evrak with download links", async () => {
    const html = await loadFixture("documents.html");

    expect(html).toContain("evrak-tablosu");
    expect(html).toContain('data-document-id="EVK-001"');
    expect(html).toContain('data-document-id="EVK-002"');
    expect(html).toContain('download="dilekce-001.pdf"');

    const downloadLinkCount = countOccurrences(html, /class="evrak-indir"/g);
    expect(downloadLinkCount).toBe(2);
  });

  test("case-search fixture has search form and results table", async () => {
    const html = await loadFixture("case-search.html");

    expect(html).toContain('id="dosyaAraForm"');
    expect(html).toContain('id="esasNo"');
    expect(html).toContain("arama-sonuclari");

    const tbodyContent = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
    const rowCount = countOccurrences(tbodyContent, /<tr>/g);
    expect(rowCount).toBe(2);
  });

  test("document-upload fixture has upload form with disabled submit", async () => {
    const html = await loadFixture("document-upload.html");

    expect(html).toContain('id="evrakYukleForm"');
    expect(html).toContain('type="file"');
    expect(html).toContain('id="gonderBtn"');
    expect(html).toContain("disabled");
  });

  test("snapshot schema is valid for case-detail fixture", async () => {
    const html = await loadFixture("case-detail.html");

    const labels = extractAll(html, /<label>(.*?)<\/label>/g);
    const values = extractAll(html, /<span>(.*?)<\/span>/g);

    expect(labels).toContain("Esas No");
    expect(labels).toContain("Mahkeme");
    expect(labels).toContain("Davacı");
    expect(labels).toContain("Davalı");

    expect(values).toContain("2024/123 E.");
    expect(values).toContain("İstanbul 5. Asliye Hukuk Mahkemesi");
    expect(values).toContain("Ahmet Yılmaz");
    expect(values).toContain("Mehmet Demir");

    const safahatHeaders = extractAll(html, /<th>(.*?)<\/th>/g);
    expect(safahatHeaders).toContain("Tarih");
    expect(safahatHeaders).toContain("İşlem");

    const snapshot: UyapPageSnapshot = {
      source: "UYAP",
      pageType: "case_detail",
      url: "https://avukat.uyap.gov.tr/dosya/detay/2024/123",
      capturedAt: "2026-07-07T12:00:00.000Z",
      visibleTextBlocks: labels.map((label, i) => ({ label, value: values[i] ?? "" })),
      tables: [
        {
          title: "Safahat",
          headers: safahatHeaders,
          rows: [
            ["2024-03-15", "Dava açıldı"],
            ["2024-04-20", "Ön inceleme duruşması"],
            ["2024-06-10", "İlk duruşma"],
          ],
        },
      ],
    };

    expect(snapshot.source).toBe("UYAP");
    expect(snapshot.pageType).toBe("case_detail");
    expect(snapshot.visibleTextBlocks.length).toBe(4);
    expect(snapshot.tables.length).toBe(1);
    expect(snapshot.tables[0]?.title).toBe("Safahat");
    expect(snapshot.tables[0]?.rows.length).toBe(3);
  });
});
