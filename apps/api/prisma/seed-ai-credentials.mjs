import "dotenv/config";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import pg from "pg";

function maskApiKey(rawKey) {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

function getEncryptionSecret() {
  return (
    (process.env.AI_CREDENTIAL_SECRET ?? "").trim() ||
    (process.env.SOCIAL_TOKEN_SECRET ?? "").trim() ||
    (process.env.META_APP_SECRET ?? "").trim() ||
    "pengu-local-dev-ai-credential-secret-change-in-prod"
  );
}

function encryptToken(plainText, secret) {
  const key = createHash("sha256").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing in apps/api/.env");
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const ownerId = "default";
    const secret = getEncryptionSecret();
    const envPreferred = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase();

    const entries = [];

    const openaiKey = (
      process.env.OPENAI_API_KEY ??
      process.env.FITAI_API_KEY ??
      ""
    ).trim();
    const openaiBaseUrl = (
      process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
    ).trim();
    const openaiModel = (process.env.OPENAI_MODEL ?? "gpt-4o-mini").trim();

    if (openaiKey.length >= 6) {
      const isFitAi = /hcmus|fit/i.test(openaiBaseUrl);
      entries.push({
        label: isFitAi
          ? `FIT-AI (${openaiModel} · Hệ thống)`
          : `OpenAI (${openaiModel} · Hệ thống)`,
        category: "LLM",
        provider: "openai",
        apiKey: openaiKey,
        baseUrl: openaiBaseUrl,
        model: openaiModel,
        extraConfig: {},
        isDefault: envPreferred === "openai" || isFitAi,
      });
    }

    const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
    const geminiModel = (process.env.GEMINI_MODEL ?? "gemini-2.5-flash").trim();
    if (geminiKey.length >= 6) {
      entries.push({
        label: `Google Gemini (${geminiModel} · Hệ thống)`,
        category: "LLM",
        provider: "gemini",
        apiKey: geminiKey,
        baseUrl: null,
        model: geminiModel,
        extraConfig: {},
        isDefault: entries.every((e) => e.category !== "LLM" || !e.isDefault),
      });
    }

    const cfToken = (process.env.CLOUDFLARE_API_TOKEN ?? "").trim();
    const cfAccountId = (process.env.CLOUDFLARE_ACCOUNT_ID ?? "").trim();
    const cfModel = (
      process.env.CLOUDFLARE_IMAGE_MODEL ??
      "@cf/black-forest-labs/flux-1-schnell"
    ).trim();
    if (cfToken.length >= 6 && cfAccountId.length >= 6) {
      entries.push({
        label: "Cloudflare Workers AI Flux (Hệ thống)",
        category: "IMAGE",
        provider: "cloudflare",
        apiKey: cfToken,
        baseUrl: null,
        model: cfModel,
        extraConfig: { accountId: cfAccountId },
        isDefault: true,
      });
    }

    const hfToken = (process.env.HUGGINGFACE_API_TOKEN ?? "").trim();
    if (hfToken.length >= 6) {
      entries.push({
        label: "HuggingFace Flux (Hệ thống)",
        category: "IMAGE",
        provider: "huggingface",
        apiKey: hfToken,
        baseUrl: null,
        model: (
          process.env.HUGGINGFACE_IMAGE_MODEL ??
          "black-forest-labs/FLUX.1-schnell"
        ).trim(),
        extraConfig: {},
        isDefault: false,
      });
    }

    const togetherKey = (process.env.TOGETHER_API_KEY ?? "").trim();
    if (togetherKey.length >= 6) {
      entries.push({
        label: "Together AI Flux (Hệ thống)",
        category: "IMAGE",
        provider: "together",
        apiKey: togetherKey,
        baseUrl: null,
        model: (
          process.env.TOGETHER_IMAGE_MODEL ??
          "black-forest-labs/FLUX.1-schnell-Free"
        ).trim(),
        extraConfig: {},
        isDefault: false,
      });
    }

    const existingRes = await client.query(
      `SELECT id, category, provider, "maskedKey" FROM ai_credentials WHERE "ownerId" = $1`,
      [ownerId],
    );
    const existing = existingRes.rows;

    for (const entry of entries) {
      const maskedKey = maskApiKey(entry.apiKey);
      const duplicate = existing.find(
        (e) =>
          e.category === entry.category &&
          e.provider === entry.provider &&
          e.maskedKey === maskedKey,
      );

      if (duplicate) {
        console.log(
          `SKIPPED (exists): [${entry.category}/${entry.provider}] ${entry.label} (${maskedKey})`,
        );
        continue;
      }

      if (entry.isDefault) {
        await client.query(
          `UPDATE ai_credentials SET "isDefault" = false WHERE "ownerId" = $1 AND category = $2`,
          [ownerId, entry.category],
        );
      }

      const encryptedApiKey = encryptToken(entry.apiKey, secret);
      await client.query(
        `INSERT INTO ai_credentials ("ownerId", label, category, provider, "encryptedApiKey", "maskedKey", "baseUrl", model, "extraConfig", "isEnabled", "isDefault")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, true, $10)`,
        [
          ownerId,
          entry.label,
          entry.category,
          entry.provider,
          encryptedApiKey,
          maskedKey,
          entry.baseUrl,
          entry.model,
          JSON.stringify(entry.extraConfig ?? {}),
          entry.isDefault,
        ],
      );

      console.log(
        `SEEDED: [${entry.category}/${entry.provider}] ${entry.label} (${maskedKey})${entry.isDefault ? " [DEFAULT]" : ""}`,
      );
    }

    const countRes = await client.query(
      `SELECT COUNT(*)::int AS total FROM ai_credentials WHERE "ownerId" = $1`,
      [ownerId],
    );
    console.log(
      `DONE. Total AiCredential rows for owner="${ownerId}": ${countRes.rows[0].total}`,
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
