import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { env } from "../config/env";

// Time-based one-time codes (Google Authenticator, Microsoft Authenticator, ...)
// for the IT portal's second sign-in step.

const ISSUER = "OTCBC Tracker";

// Secrets are encrypted at rest with a key derived from JWT_SECRET. Rotating
// JWT_SECRET therefore means IT accounts re-enrol their authenticator app.
const key = crypto.createHash("sha256").update(`${env.JWT_SECRET}:totp`).digest();

export function encryptSecret(base32: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(base32, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(stored: string): string {
  const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function newSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretBase32: string, label = "") {
  return new TOTP({ issuer: ISSUER, label, secret: Secret.fromBase32(secretBase32) });
}

// ponytail: no replay protection — a code can be reused within its ~90s window;
// store the last used time step per user if that ever matters.
export function verifyCode(secretBase32: string, code: string): boolean {
  return totp(secretBase32).validate({ token: code, window: 1 }) !== null;
}

/** QR code (data: URL) the authenticator app scans to enrol. */
export function enrolmentQr(secretBase32: string, email: string): Promise<string> {
  return QRCode.toDataURL(totp(secretBase32, email).toString());
}
