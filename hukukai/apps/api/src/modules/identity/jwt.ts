import { exportJWK, jwtVerify, SignJWT } from "jose";

const ALG = "EdDSA";
const KID = process.env.JWT_KID ?? "hukukai-dev-key-1";

// In dev, generate an Ed25519 key pair if not provided
// In prod, keys come from SOPS-encrypted secrets (D10)
let privateKey: CryptoKey | null = null;
let publicKey: CryptoKey | null = null;
let jwks: Record<string, unknown> | null = null;

async function getKeys() {
  if (privateKey && publicKey) return { privateKey, publicKey };

  const pem = process.env.JWT_PRIVATE_KEY;

  if (pem) {
    // Parse PEM to get raw key bytes, then import as extractable CryptoKey
    const pemContents = pem
      .replace(/-----BEGIN PRIVATE KEY-----/, "")
      .replace(/-----END PRIVATE KEY-----/, "")
      .replace(/\s/g, "");
    const der = Buffer.from(pemContents, "base64");

    privateKey = await crypto.subtle.importKey("pkcs8", der, { name: "Ed25519" }, true, ["sign"]);

    // Derive public key from the private key's JWK (remove private 'd' field)
    const privJwk = await crypto.subtle.exportKey("jwk", privateKey);
    const { d: _d, ...pubJwk } = privJwk as Record<string, unknown>;
    publicKey = await crypto.subtle.importKey(
      "jwk",
      { ...pubJwk, key_ops: ["verify"], use: "sig" },
      { name: "Ed25519" },
      true,
      ["verify"],
    );
  } else {
    // Dev fallback: generate Ed25519 key pair
    const keyPair = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
    privateKey = keyPair.privateKey;
    publicKey = keyPair.publicKey;
  }

  const jwk = await exportJWK(publicKey);
  jwks = { keys: [{ ...jwk, kid: KID, alg: ALG, use: "sig" }] };

  return { privateKey, publicKey };
}

export type JwtClaims = {
  sub: string; // user_id
  tenant_id: string;
  roles: string[];
  sid: string; // session id
  mfa_verified: boolean;
  iat: number;
  exp: number;
};

export async function signSessionJwt(params: {
  userId: string;
  tenantId: string;
  roles: string[];
  sessionId: string;
  mfaVerified?: boolean;
  ttlSeconds?: number;
}): Promise<string> {
  const { privateKey } = await getKeys();
  const ttl = params.ttlSeconds ?? 15 * 60; // 15 min default (SPEC-006 §4)

  return new SignJWT({
    sub: params.userId,
    tenant_id: params.tenantId,
    roles: params.roles,
    sid: params.sessionId,
    mfa_verified: params.mfaVerified ?? false,
  })
    .setProtectedHeader({ alg: ALG, kid: KID })
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(privateKey);
}

export async function verifySessionJwt(token: string): Promise<JwtClaims> {
  const { publicKey } = await getKeys();

  const { payload } = await jwtVerify(token, publicKey, {
    algorithms: [ALG],
  });

  return {
    sub: payload.sub as string,
    tenant_id: payload.tenant_id as string,
    roles: payload.roles as string[],
    sid: payload.sid as string,
    mfa_verified: Boolean(payload.mfa_verified),
    iat: payload.iat as number,
    exp: payload.exp as number,
  };
}

export async function getJwks() {
  if (!jwks) await getKeys();
  if (!jwks) throw new Error("JWKS unavailable");
  return jwks;
}

// Refresh token generation (opaque, stored server-side, httpOnly cookie)
export function generateRefreshToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
