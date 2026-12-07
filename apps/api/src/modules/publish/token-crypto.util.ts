import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function resolveSecretKey(explicitSecret?: string): Buffer {
  const raw =
    (explicitSecret ?? process.env.SOCIAL_TOKEN_SECRET ?? "").trim() ||
    (process.env.META_APP_SECRET ?? "").trim() ||
    "pengu-local-dev-social-token-secret-change-in-prod";
  return createHash("sha256").update(raw).digest();
}

export function encryptToken(
  plainText: string,
  explicitSecret?: string,
): string {
  const key = resolveSecretKey(explicitSecret);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptToken(
  cipherText: string,
  explicitSecret?: string,
): string {
  const parts = cipherText.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = resolveSecretKey(explicitSecret);
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(dataB64, "base64url");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
