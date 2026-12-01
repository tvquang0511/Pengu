import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import path from "node:path";
import type { AppEnv } from "./env.schema.js";

function maskSecret(value?: string | null): string {
  if (!value || !value.trim()) return "(not set)";
  const trimmed = value.trim();
  if (trimmed.length <= 8) return "***";
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`;
}

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<AppEnv, true>) {}

  get nodeEnv(): string {
    return this.config.get("NODE_ENV", { infer: true }) ?? "development";
  }

  get port(): number {
    return (
      this.config.get("API_PORT", { infer: true }) ??
      this.config.get("PORT", { infer: true }) ??
      4000
    );
  }

  get redisHost(): string {
    return this.config.get("REDIS_HOST", { infer: true }) ?? "localhost";
  }

  get redisPort(): number {
    return this.config.get("REDIS_PORT", { infer: true }) ?? 6379;
  }

  get storageDir(): string {
    const raw =
      this.config.get("STORAGE_LOCAL_PATH", { infer: true }) ?? "./storage";
    return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
  }

  get logDir(): string {
    const raw = this.config.get("LOG_DIR", { infer: true }) ?? "./logs";
    return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
  }

  getSafeConfigSummary() {
    const dbUrl = this.config.get("DATABASE_URL", { infer: true });
    let safeDbUrl = "(not set)";
    if (dbUrl) {
      try {
        const parsed = new URL(dbUrl);
        if (parsed.password) parsed.password = "***";
        safeDbUrl = parsed.toString();
      } catch {
        safeDbUrl = "(configured)";
      }
    }

    return {
      nodeEnv: this.nodeEnv,
      port: this.port,
      databaseUrl: safeDbUrl,
      redis: {
        host: this.redisHost,
        port: this.redisPort,
      },
      providers: {
        llmPreferred: this.config.get("LLM_PROVIDER", { infer: true }) || "auto",
        imagePreferred:
          this.config.get("IMAGE_PROVIDER", { infer: true }) || "auto",
        geminiApiKey: maskSecret(
          this.config.get("GEMINI_API_KEY", { infer: true }),
        ),
        geminiModel: this.config.get("GEMINI_MODEL", { infer: true }),
        openaiApiKey: maskSecret(
          this.config.get("OPENAI_API_KEY", { infer: true }),
        ),
        openaiModel: this.config.get("OPENAI_MODEL", { infer: true }),
        cloudflareAccountId: maskSecret(
          this.config.get("CLOUDFLARE_ACCOUNT_ID", { infer: true }),
        ),
        cloudflareApiToken: maskSecret(
          this.config.get("CLOUDFLARE_API_TOKEN", { infer: true }),
        ),
        cloudflareImageModel: this.config.get("CLOUDFLARE_IMAGE_MODEL", {
          infer: true,
        }),
      },
      paths: {
        storageProvider:
          this.config.get("STORAGE_PROVIDER", { infer: true }) || "local",
        storageDir: this.storageDir,
        s3Endpoint:
          this.config.get("S3_ENDPOINT", { infer: true }) || "(not set)",
        s3Bucket:
          this.config.get("S3_BUCKET", { infer: true }) || "storycanvas-assets",
        s3PublicBaseUrl:
          this.config.get("S3_PUBLIC_BASE_URL", { infer: true }) || "(not set)",
        logDir: this.logDir,
      },
    };
  }
}
