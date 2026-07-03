import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";
import { parseUdf } from "./udf-parser";

// Helper: create a ZIP with central directory records (PK\x01\x02)
function makeZip(files: { name: string; data: Uint8Array; compress?: boolean }[]): Uint8Array {
  const localHeaders: number[] = [];
  const centralDirEntries: number[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new TextEncoder().encode(file.name);
    const fileData = file.data;
    const compressed = file.compress ? deflateRawSync(Buffer.from(fileData)) : fileData;
    const compressionMethod = file.compress ? 8 : 0;
    const compSize = compressed.length;
    const uncompSize = fileData.length;
    const nameLen = nameBytes.length;
    const localHeaderOffset = offset;

    // Local file header
    const localHeader: number[] = [];
    localHeader.push(0x50, 0x4b, 0x03, 0x04);
    localHeader.push(0x14, 0x00);
    localHeader.push(0x00, 0x00);
    localHeader.push(compressionMethod & 0xff, (compressionMethod >> 8) & 0xff);
    localHeader.push(0x00, 0x00, 0x00, 0x00);
    localHeader.push(0x00, 0x00, 0x00, 0x00);
    localHeader.push(
      compSize & 0xff,
      (compSize >> 8) & 0xff,
      (compSize >> 16) & 0xff,
      (compSize >> 24) & 0xff,
    );
    localHeader.push(
      uncompSize & 0xff,
      (uncompSize >> 8) & 0xff,
      (uncompSize >> 16) & 0xff,
      (uncompSize >> 24) & 0xff,
    );
    localHeader.push(nameLen & 0xff, (nameLen >> 8) & 0xff);
    localHeader.push(0x00, 0x00);
    for (const b of nameBytes) localHeader.push(b);
    for (const b of compressed) localHeader.push(b);

    localHeaders.push(...localHeader);
    offset += localHeader.length;

    // Central directory entry
    const cd: number[] = [];
    cd.push(0x50, 0x4b, 0x01, 0x02);
    cd.push(0x14, 0x00);
    cd.push(0x14, 0x00);
    cd.push(0x00, 0x00);
    cd.push(compressionMethod & 0xff, (compressionMethod >> 8) & 0xff);
    cd.push(0x00, 0x00, 0x00, 0x00);
    cd.push(0x00, 0x00, 0x00, 0x00);
    cd.push(
      compSize & 0xff,
      (compSize >> 8) & 0xff,
      (compSize >> 16) & 0xff,
      (compSize >> 24) & 0xff,
    );
    cd.push(
      uncompSize & 0xff,
      (uncompSize >> 8) & 0xff,
      (uncompSize >> 16) & 0xff,
      (uncompSize >> 24) & 0xff,
    );
    cd.push(nameLen & 0xff, (nameLen >> 8) & 0xff);
    cd.push(0x00, 0x00);
    cd.push(0x00, 0x00);
    cd.push(0x00, 0x00);
    cd.push(0x00, 0x00);
    cd.push(0x00, 0x00, 0x00, 0x00);
    cd.push(
      localHeaderOffset & 0xff,
      (localHeaderOffset >> 8) & 0xff,
      (localHeaderOffset >> 16) & 0xff,
      (localHeaderOffset >> 24) & 0xff,
    );
    for (const b of nameBytes) cd.push(b);

    centralDirEntries.push(...cd);
  }

  // End of central directory
  const cdOffset = offset;
  const cdSize = centralDirEntries.length;
  const eocd: number[] = [];
  eocd.push(0x50, 0x4b, 0x05, 0x06);
  eocd.push(0x00, 0x00);
  eocd.push(0x00, 0x00);
  eocd.push(files.length & 0xff, (files.length >> 8) & 0xff);
  eocd.push(files.length & 0xff, (files.length >> 8) & 0xff);
  eocd.push(cdSize & 0xff, (cdSize >> 8) & 0xff, (cdSize >> 16) & 0xff, (cdSize >> 24) & 0xff);
  eocd.push(
    cdOffset & 0xff,
    (cdOffset >> 8) & 0xff,
    (cdOffset >> 16) & 0xff,
    (cdOffset >> 24) & 0xff,
  );
  eocd.push(0x00, 0x00);

  return new Uint8Array([...localHeaders, ...centralDirEntries, ...eocd]);
}

const fixtureDir = join(import.meta.dir, "test-fixtures");

describe("UDF parser — valid files (synthetic)", () => {
  test("parses content.xml with CDATA and startOffset/length elements", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Bu bir dava dilekçesidir. Davalı taraf borcu kabul etmemektedir.]]></content><elements><paragraph><content startOffset="0" length="24"/></paragraph><paragraph><content startOffset="25" length="38"/></paragraph></elements></template>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.text).toContain("dava dilekçesidir");
    expect(result.text).toContain("kabul etmemektedir");
    expect(result.pages.length).toBeGreaterThanOrEqual(1);
  });

  test("parses content.xml with CDATA only (no element refs)", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Önemli hukuki metin.]]></content></template>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.text).toContain("Önemli hukuki metin");
  });

  test("parses meta.xml and extracts metadata", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Test content]]></content></template>`,
    );
    const metaXml = new TextEncoder().encode(
      `<?xml version="1.0"?><meta><property name="author">Av. Mehmet</property><property name="caseNo">2026/123</property></meta>`,
    );
    const zip = makeZip([
      { name: "content.xml", data: contentXml },
      { name: "meta.xml", data: metaXml },
    ]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.meta.author).toBe("Av. Mehmet");
    expect(result.meta.caseNo).toBe("2026/123");
  });

  test("handles compressed (deflate) content.xml", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Sıkıştırılmış içerik]]></content></template>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml, compress: true }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.text).toContain("Sıkıştırılmış içerik");
  });
});

describe("UDF parser — real UDF fixtures from adalet.gov.tr", () => {
  test("parses cezaevindeki-tarafa-evrak-gonderme.udf", () => {
    const bytes = new Uint8Array(
      readFileSync(join(fixtureDir, "cezaevindeki-tarafa-evrak-gonderme.udf")),
    );
    const result = parseUdf(bytes);

    expect(result.malformed).toBe(false);
    expect(result.text.length).toBeGreaterThan(100);
    expect(result.text).toContain("CUMHURİYET BAŞSAVCILIĞI");
    expect(result.text).toContain("UZLAŞTIRMA");
  });

  test("parses ek-sure-talep-dilekcesi.udf", () => {
    const bytes = new Uint8Array(readFileSync(join(fixtureDir, "ek-sure-talep-dilekcesi.udf")));
    const result = parseUdf(bytes);

    expect(result.malformed).toBe(false);
    expect(result.text.length).toBeGreaterThan(100);
    expect(result.text).toContain("CUMHURİYET BAŞSAVCILIĞI");
  });

  test("parses segbis-talep-dilekcesi.udf", () => {
    const bytes = new Uint8Array(readFileSync(join(fixtureDir, "segbis-talep-dilekcesi.udf")));
    const result = parseUdf(bytes);

    expect(result.malformed).toBe(false);
    expect(result.text.length).toBeGreaterThan(100);
    expect(result.text).toContain("SEGBİS");
  });
});

describe("UDF parser — error handling", () => {
  test("returns malformed=true when content.xml is missing", () => {
    const metaXml = new TextEncoder().encode(`<?xml version="1.0"?><meta></meta>`);
    const zip = makeZip([{ name: "meta.xml", data: metaXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(true);
    expect(result.text).toBe("");
    expect(result.pages).toEqual([]);
  });

  test("returns malformed=true for empty bytes", () => {
    const result = parseUdf(new Uint8Array(0));
    expect(result.malformed).toBe(true);
  });

  test("tolerates missing meta.xml", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Content without meta]]></content></template>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.meta).toEqual({});
    expect(result.text).toContain("Content without meta");
  });
});
