import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";

// SPEC-007 §3 (D10) — Per-tenant envelope encryption.
//
// Each tenant gets a Data Encryption Key (DEK) — a random 256-bit AES key.
// The DEK is encrypted by a Key Encryption Key (KEK) derived from the
// SOPS-managed TENANT_MASTER_KEY env var using scrypt.
//
// The encrypted DEK is stored in tenant.encrypted_data_key (bytea).
// Plaintext DEKs are never persisted — they are decrypted in-memory on demand.
//
// Crypto:
//   KEK = scrypt(TENANT_MASTER_KEY, salt="hukukai-tenant-kek", N=16384, keyLen=32)
//   DEK = randomBytes(32)
//   encryptedDEK = AES-256-GCM(KEK, iv=randomBytes(12), plaintext=DEK)
//   stored = iv(12) + ciphertext(32) + tag(16) = 60 bytes

const KEK_SALT = "hukukai-tenant-kek";
const KEK_KEY_LEN = 32;
const DEK_LEN = 32;
const IV_LEN = 12;
const TAG_LEN = 16;
const ENCRYPTED_DEK_LEN = IV_LEN + DEK_LEN + TAG_LEN;

export class EnvelopeEncryptionError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function getKek(): Buffer {
  const masterKey = process.env.TENANT_MASTER_KEY;
  if (!masterKey) {
    throw new EnvelopeEncryptionError(
      "MASTER_KEY_NOT_SET",
      "TENANT_MASTER_KEY env var is not set — cannot derive KEK",
    );
  }
  return scryptSync(masterKey, KEK_SALT, KEK_KEY_LEN);
}

export function generateTenantDataKey(): { plaintextDek: Buffer; encryptedDek: Buffer } {
  const kek = getKek();
  const iv = randomBytes(IV_LEN);
  const plaintextDek = randomBytes(DEK_LEN);

  const cipher = createCipheriv("aes-256-gcm", kek, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextDek), cipher.final()]);
  const tag = cipher.getAuthTag();

  const encryptedDek = Buffer.concat([iv, ciphertext, tag]);
  return { plaintextDek, encryptedDek };
}

export function decryptTenantDataKey(encryptedDek: Buffer): Buffer {
  if (encryptedDek.length !== ENCRYPTED_DEK_LEN) {
    throw new EnvelopeEncryptionError(
      "INVALID_DEK_LENGTH",
      `Encrypted DEK must be ${ENCRYPTED_DEK_LEN} bytes, got ${encryptedDek.length}`,
    );
  }

  const kek = getKek();
  const iv = encryptedDek.subarray(0, IV_LEN);
  const ciphertext = encryptedDek.subarray(IV_LEN, IV_LEN + DEK_LEN);
  const tag = encryptedDek.subarray(IV_LEN + DEK_LEN);

  const decipher = createDecipheriv("aes-256-gcm", kek, iv);
  decipher.setAuthTag(tag);

  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new EnvelopeEncryptionError(
      "DEK_DECRYPT_FAILED",
      "Failed to decrypt tenant data key — master key may be wrong or data is corrupted",
    );
  }
}

export function encryptWithDek(plaintextDek: Buffer, data: Buffer): Buffer {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", plaintextDek, iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, ciphertext, tag]);
}

export function decryptWithDek(plaintextDek: Buffer, encryptedData: Buffer): Buffer {
  if (encryptedData.length < IV_LEN + TAG_LEN + 1) {
    throw new EnvelopeEncryptionError(
      "INVALID_DATA_LENGTH",
      "Encrypted data too short",
    );
  }

  const iv = encryptedData.subarray(0, IV_LEN);
  const tag = encryptedData.subarray(encryptedData.length - TAG_LEN);
  const ciphertext = encryptedData.subarray(IV_LEN, encryptedData.length - TAG_LEN);

  const decipher = createDecipheriv("aes-256-gcm", plaintextDek, iv);
  decipher.setAuthTag(tag);

  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new EnvelopeEncryptionError(
      "DATA_DECRYPT_FAILED",
      "Failed to decrypt data — DEK may be wrong or data is corrupted",
    );
  }
}

export function encryptString(plaintextDek: Buffer, value: string): string {
  const encrypted = encryptWithDek(plaintextDek, Buffer.from(value, "utf8"));
  return encrypted.toString("base64");
}

export function decryptString(plaintextDek: Buffer, encryptedValue: string): string {
  return decryptWithDek(plaintextDek, Buffer.from(encryptedValue, "base64")).toString("utf8");
}

export function rotateTenantDataKey(
  oldEncryptedDek: Buffer,
): { newPlaintextDek: Buffer; newEncryptedDek: Buffer; reencryptedData?: Map<string, Buffer> } {
  const oldDek = decryptTenantDataKey(oldEncryptedDek);
  const { plaintextDek: newDek, encryptedDek: newEncryptedDek } = generateTenantDataKey();
  return { newPlaintextDek: newDek, newEncryptedDek };
}

export function dataKeyFingerprint(encryptedDek: Buffer): string {
  return createHash("sha256").update(encryptedDek).digest("hex").slice(0, 16);
}
