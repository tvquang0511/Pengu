import { z } from "zod";

export const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  DATABASE_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().optional(),
  REDIS_HOST: z.string().min(1).default("localhost"),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_PASSWORD: z.string().optional(),
  BULLMQ_DRAIN_DELAY_SEC: z.coerce.number().int().min(1).optional().default(30),
  BULLMQ_STALLED_INTERVAL_MS: z.coerce.number().int().min(5000).optional().default(300000),
  BULLMQ_CONCURRENCY: z.coerce.number().int().min(1).max(10).optional().default(1),

  LLM_PROVIDER: z
    .enum(["auto", "gemini", "openai", "fallback", ""])
    .optional()
    .default("auto"),
  IMAGE_PROVIDER: z
    .enum(["auto", "gemini", "openai", "cloudflare", "pollinations", "huggingface", "together", "fallback", ""])
    .optional()
    .default("auto"),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),
  GEMINI_IMAGE_MODEL: z.string().optional(),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().optional().default("gpt-4o-mini"),

  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_IMAGE_MODEL: z
    .string()
    .optional()
    .default("@cf/black-forest-labs/flux-1-schnell"),
  CLOUDFLARE_FLUX_STEPS: z.coerce.number().int().min(1).max(8).optional().default(4),

  POLLINATIONS_MODEL: z.string().optional().default("flux"),
  HUGGINGFACE_API_TOKEN: z.string().optional(),
  HUGGINGFACE_IMAGE_MODEL: z.string().optional().default("black-forest-labs/FLUX.1-schnell"),
  TOGETHER_API_KEY: z.string().optional(),
  TOGETHER_IMAGE_MODEL: z.string().optional().default("black-forest-labs/FLUX.1-schnell-Free"),

  STORAGE_PROVIDER: z
    .enum(["local", "s3", "r2", "minio", ""])
    .optional()
    .default("local"),
  STORAGE_LOCAL_PATH: z.string().min(1).default("./storage"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional().default("auto"),
  S3_BUCKET: z.string().optional().default("storycanvas-assets"),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_BASE_URL: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().optional().default("true"),
  LOG_DIR: z.string().min(1).default("./logs"),
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error"])
    .optional()
    .default("info"),

  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_OAUTH_REDIRECT_URI: z.string().optional(),
  FRONTEND_PUBLIC_URL: z.string().optional().default("http://localhost:3000"),
  SOCIAL_TOKEN_SECRET: z.string().optional(),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): AppEnv {
  const parsed = EnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
