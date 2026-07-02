import { exportJWK, importPKCS8, importSPKI, jwtVerify, SignJWT } from "jose";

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
    privateKey = await importPKCS8(pem, ALG);
    // Extract public key from private
    const jwk = await exportJWK(privateKey);
    publicKey = await importSPKI(
      // For EdDSA, we can derive public from JWK
      JSON.stringify({ ...jwk, key_ops: ["verify"] }),
      ALG,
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
  iat: number;
  exp: number;
};

export async function signSessionJwt(params: {
  userId: string;
  tenantId: string;
  roles: string[];
  sessionId: string;
  ttlSeconds?: number;
}): Promise<string> {
  const { privateKey } = await getKeys();
  const ttl = params.ttlSeconds ?? 15 * 60; // 15 min default (SPEC-006 §4)

  return new SignJWT({
    sub: params.userId,
    tenant_id: params.tenantId,
    roles: params.roles,
    sid: params.sessionId,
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
