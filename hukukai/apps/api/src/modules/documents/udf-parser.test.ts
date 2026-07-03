import { describe, expect, test } from "bun:test";
import { deflateSync } from "node:zlib";
import { parseUdf } from "./udf-parser";

// Helper: create a minimal ZIP containing the given files
function makeZip(files: { name: string; data: Uint8Array; compress?: boolean }[]): Uint8Array {
  const chunks: number[] = [];

  for (const file of files) {
    // Local file header
    const nameBytes = new TextEncoder().encode(file.name);
    const fileData = file.data;
    const compressed = file.compress ? deflateSync(Buffer.from(fileData)) : fileData;
    const compressionMethod = file.compress ? 8 : 0;

    // Signature: PK\x03\x04 = bytes 0x50, 0x4B, 0x03, 0x04
    chunks.push(0x50, 0x4b, 0x03, 0x04);
    // Version needed
    chunks.push(0x14, 0x00);
    // Flags
    chunks.push(0x00, 0x00);
    // Compression method
    chunks.push(compressionMethod & 0xff, (compressionMethod >> 8) & 0xff);
    // Mod time + date (zeros)
    chunks.push(0x00, 0x00, 0x00, 0x00);
    // CRC-32 (0 for simplicity — UDF parser doesn't verify)
    chunks.push(0x00, 0x00, 0x00, 0x00);
    // Compressed size
    const compSize = compressed.length;
    chunks.push(
      compSize & 0xff,
      (compSize >> 8) & 0xff,
      (compSize >> 16) & 0xff,
      (compSize >> 24) & 0xff,
    );
    // Uncompressed size
    const uncompSize = fileData.length;
    chunks.push(
      uncompSize & 0xff,
      (uncompSize >> 8) & 0xff,
      (uncompSize >> 16) & 0xff,
      (uncompSize >> 24) & 0xff,
    );
    // Filename length
    const nameLen = nameBytes.length;
    chunks.push(nameLen & 0xff, (nameLen >> 8) & 0xff);
    // Extra field length
    chunks.push(0x00, 0x00);
    // Filename
    for (const b of nameBytes) chunks.push(b);
    // File data
    for (const b of compressed) chunks.push(b);
  }

  return new Uint8Array(chunks);
}

describe("UDF parser — valid files", () => {
  test("parses content.xml with text pool and element references", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><content><text>Bu bir dava dilekçesidir. Davalı taraf borcu kabul etmemektedir.</text><e o="0" l="24"/><e o="25" l="38"/></content>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.text).toContain("dava dilekçesidir");
    expect(result.text).toContain("kabul etmemektedir");
    expect(result.pages.length).toBeGreaterThanOrEqual(1);
  });

  test("parses content.xml with generic text extraction (no element refs)", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><content><p>Birinci paragraf</p><p>İkinci paragraf</p></content>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.text).toContain("Birinci paragraf");
    expect(result.text).toContain("İkinci paragraf");
  });

  test("parses meta.xml and extracts metadata", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><content><text>Test content</text></content>`,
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
      `<?xml version="1.0"?><content><text>Sıkıştırılmış içerik</text></content>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml, compress: true }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.text).toContain("Sıkıştırılmış içerik");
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
      `<?xml version="1.0"?><content><text>Content without meta</text></content>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.malformed).toBe(false);
    expect(result.meta).toEqual({});
    expect(result.text).toContain("Content without meta");
  });

  test("decodes XML entities", () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><content><text>Av. &amp; Müvekkil &lt;test&gt;</text></content>`,
    );
    const zip = makeZip([{ name: "content.xml", data: contentXml }]);
    const result = parseUdf(zip);

    expect(result.text).toContain("Av. & Müvekkil <test>");
  });
});
