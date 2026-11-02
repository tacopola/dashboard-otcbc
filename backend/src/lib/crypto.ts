import crypto from "node:crypto";

// Field encryption for secrets stored in columns (TOTP secrets, NRIC/FIN).
// AES-256-GCM. Stored as v1:<keyId>:<iv>:<tag>:<ciphertext> (base64url), the same
// format as Certiva, so the values move over unchanged when this app becomes its tenant #1.
// The context (purpose + tenant id) is bound in as associated data, so a value copied
// to another column won't decrypt. keyId names the key, so a later rotation can keep
// old keys for reading.

export interface FieldCipher {
  encrypt(plaintext: string, context: string): string;
  decrypt(stored: string, context: string): string;
}

// key: 32 random bytes, base64 (openssl rand -base64 32)
export function fieldCipher(base64Key: string, name = "key"): FieldCipher {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error(`${name} must be 32 bytes, base64 encoded`);
  const keyId = crypto.createHash("sha256").update(key).digest("hex").slice(0, 8);
  return {
    encrypt(plaintext, context) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(context));
      const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
      const parts = [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url"));
      return ["v1", keyId, ...parts].join(":");
    },
    decrypt(stored, context) {
      const [version, id, iv, tag, data] = stored.split(":");
      if (version !== "v1" || !data) throw new Error("Not an encrypted value");
      if (id !== keyId) throw new Error(`Encrypted with another key (${id})`);
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([
        decipher.update(Buffer.from(data, "base64url")),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}

export const isEncrypted = (value: string) => value.startsWith("v1:");

// Associated data for each encrypted column. 1 = this company's tenant id in Certiva
export const NRIC_CONTEXT = "nric:1";
export const TOTP_CONTEXT = "totp:1";

// Before this release, TOTP secrets were iv.tag.data (base64), AES-256-GCM with
// key = sha256(`${JWT_SECRET}:totp`) and no associated data. Only the data step
// and the rollback script use these
const legacyKey = (jwtSecret: string) =>
  crypto.createHash("sha256").update(`${jwtSecret}:totp`).digest();

export function decryptLegacyTotp(stored: string, jwtSecret: string): string {
  const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", legacyKey(jwtSecret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function encryptLegacyTotp(base32: string, jwtSecret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", legacyKey(jwtSecret), iv);
  const data = Buffer.concat([cipher.update(base32, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}
