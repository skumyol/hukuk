import { afterEach, describe, expect, test } from "bun:test";
import {
  decryptString,
  decryptTenantDataKey,
  encryptString,
  encryptWithDek,
  decryptWithDek,
  generateTenantDataKey,
  dataKeyFingerprint,
  rotateTenantDataKey,
  EnvelopeEncryptionError,
} from "./envelope-encryption";

const TEST_MASTER_KEY = "test-master-key-for-envelope-encryption-v1";

afterEach(() => {
  delete process.env.TENANT_MASTER_KEY;
});

describe("envelope-encryption", () => {
  test("generateTenantDataKey produces 60-byte encrypted DEK", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { plaintextDek, encryptedDek } = generateTenantDataKey();

    expect(plaintextDek.length).toBe(32);
    expect(encryptedDek.length).toBe(60); // 12 iv + 32 ciphertext + 16 tag
  });

  test("decryptTenantDataKey round-trips correctly", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { plaintextDek, encryptedDek } = generateTenantDataKey();
    const decrypted = decryptTenantDataKey(encryptedDek);

    expect(decrypted.equals(plaintextDek)).toBe(true);
  });

  test("decryptTenantDataKey fails with wrong master key", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { encryptedDek } = generateTenantDataKey();

    process.env.TENANT_MASTER_KEY = "wrong-key";
    expect(() => decryptTenantDataKey(encryptedDek)).toThrow(EnvelopeEncryptionError);
  });

  test("decryptTenantDataKey rejects corrupted data", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const corrupted = Buffer.alloc(60, 0);
    expect(() => decryptTenantDataKey(corrupted)).toThrow(EnvelopeEncryptionError);
  });

  test("decryptTenantDataKey rejects wrong length", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    expect(() => decryptTenantDataKey(Buffer.alloc(32))).toThrow(EnvelopeEncryptionError);
  });

  test("encryptWithDek / decryptWithDek round-trips binary data", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { plaintextDek } = generateTenantDataKey();
    const data = Buffer.from("sensitive müvekkil data — Türkçe içerik", "utf8");

    const encrypted = encryptWithDek(plaintextDek, data);
    const decrypted = decryptWithDek(plaintextDek, encrypted);

    expect(decrypted.equals(data)).toBe(true);
  });

  test("encryptString / decryptString round-trips with base64 encoding", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { plaintextDek } = generateTenantDataKey();
    const value = "Av. Ahmet Yılmaz — avukat@hukukai.com";

    const encrypted = encryptString(plaintextDek, value);
    const decrypted = decryptString(plaintextDek, encrypted);

    expect(decrypted).toBe(value);
    // Encrypted value should be base64 and not contain plaintext
    expect(encrypted).not.toContain("Ahmet");
    expect(encrypted).not.toContain("avukat");
  });

  test("decryptWithDek fails with wrong DEK", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { plaintextDek: dek1 } = generateTenantDataKey();
    const { plaintextDek: dek2 } = generateTenantDataKey();

    const data = Buffer.from("test data", "utf8");
    const encrypted = encryptWithDek(dek1, data);

    expect(() => decryptWithDek(dek2, encrypted)).toThrow(EnvelopeEncryptionError);
  });

  test("rotateTenantDataKey produces new key that decrypts with master", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { encryptedDek: oldEncrypted } = generateTenantDataKey();
    const { newEncryptedDek } = rotateTenantDataKey(oldEncrypted);

    // New key should decrypt successfully
    const newDek = decryptTenantDataKey(newEncryptedDek);
    expect(newDek.length).toBe(32);

    // New encrypted key should differ from old
    expect(newEncryptedDek.equals(oldEncrypted)).toBe(false);
  });

  test("dataKeyFingerprint is deterministic 16-char hex", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { encryptedDek } = generateTenantDataKey();
    const fp = dataKeyFingerprint(encryptedDek);

    expect(fp).toHaveLength(16);
    expect(fp).toMatch(/^[0-9a-f]{16}$/);
    expect(dataKeyFingerprint(encryptedDek)).toBe(fp);
  });

  test("different tenants get different DEKs", () => {
    process.env.TENANT_MASTER_KEY = TEST_MASTER_KEY;
    const { plaintextDek: dek1, encryptedDek: enc1 } = generateTenantDataKey();
    const { plaintextDek: dek2, encryptedDek: enc2 } = generateTenantDataKey();

    expect(dek1.equals(dek2)).toBe(false);
    expect(enc1.equals(enc2)).toBe(false);
  });

  test("operations throw when TENANT_MASTER_KEY is not set", () => {
    expect(() => generateTenantDataKey()).toThrow(EnvelopeEncryptionError);
  });
});
