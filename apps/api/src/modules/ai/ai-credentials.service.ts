import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import { decryptToken, encryptToken } from "../publish/token-crypto.util.js";

export type AiCredentialCategory = "LLM" | "IMAGE";
export type AiCredentialProvider =
  | "openai"
  | "gemini"
  | "cloudflare"
  | "huggingface"
  | "together";

export interface ResolvedAiCredential {
  id: string;
  ownerId: string;
  label: string;
  category: AiCredentialCategory;
  provider: AiCredentialProvider;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  extraConfig: Record<string, unknown>;
  isDefault: boolean;
  source: "BYOK" | "SYSTEM_ENV";
}

export interface PublicAiCredentialDto {
  id: string;
  ownerId: string;
  label: string;
  category: string;
  provider: string;
  maskedKey: string;
  baseUrl: string | null;
  model: string | null;
  extraConfig: Record<string, unknown>;
  isEnabled: boolean;
  isDefault: boolean;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestError: string | null;
  createdAt: string;
  updatedAt: string;
}

const VALID_CATEGORIES = new Set<string>(["LLM", "IMAGE"]);
const VALID_PROVIDERS = new Set<string>([
  "openai",
  "gemini",
  "cloudflare",
  "huggingface",
  "together",
]);

function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

@Injectable()
export class AiCredentialsService implements OnModuleInit {
  private readonly logger = new Logger(AiCredentialsService.name);
  private readonly cache = new Map<string, ResolvedAiCredential[]>();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.refreshCache("default");
  }

  private getEncryptionSecret(): string {
    return (
      (process.env.AI_CREDENTIAL_SECRET ?? "").trim() ||
      (process.env.SOCIAL_TOKEN_SECRET ?? "").trim() ||
      (process.env.META_APP_SECRET ?? "").trim() ||
      "pengu-local-dev-ai-credential-secret-change-in-prod"
    );
  }

  async refreshCache(ownerId = "default"): Promise<ResolvedAiCredential[]> {
    try {
      const rows = await this.prisma.aiCredential.findMany({
        where: { ownerId, isEnabled: true },
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      });

      const secret = this.getEncryptionSecret();
      const resolved: ResolvedAiCredential[] = [];

      for (const row of rows) {
        try {
          const apiKey = decryptToken(row.encryptedApiKey, secret).trim();
          if (!apiKey) continue;
          resolved.push({
            id: row.id,
            ownerId: row.ownerId,
            label: row.label,
            category: row.category as AiCredentialCategory,
            provider: row.provider as AiCredentialProvider,
            apiKey,
            baseUrl: row.baseUrl?.trim() || undefined,
            model: row.model?.trim() || undefined,
            extraConfig:
              (row.extraConfig as Record<string, unknown> | null) ?? {},
            isDefault: row.isDefault,
            source: "BYOK",
          });
        } catch (err) {
          this.logger.warn(
            `Không giải mã được AiCredential ${row.id} (${row.label}): ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      this.cache.set(ownerId, resolved);
      return resolved;
    } catch (err) {
      this.logger.warn(
        `AiCredentialsService.refreshCache skipped (migration may not be applied yet): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return this.cache.get(ownerId) ?? [];
    }
  }

  /**
   * Fast synchronous lookup from in-memory decrypted cache for provider execution.
   * Priority: default BYOK key for (ownerId, category, provider) -> any enabled BYOK key -> undefined (caller falls back to .env).
   */
  getCachedCredential(
    category: AiCredentialCategory,
    provider: AiCredentialProvider,
    ownerId = "default",
  ): ResolvedAiCredential | undefined {
    const list = this.cache.get(ownerId) ?? [];
    return (
      list.find(
        (c) =>
          c.category === category &&
          c.provider === provider &&
          c.isDefault,
      ) ??
      list.find((c) => c.category === category && c.provider === provider)
    );
  }

  /**
   * Returns the user's preferred active LLM/IMAGE provider if they marked one as Default.
   */
  getPreferredCachedCredential(
    category: AiCredentialCategory,
    ownerId = "default",
  ): ResolvedAiCredential | undefined {
    const list = this.cache.get(ownerId) ?? [];
    return (
      list.find((c) => c.category === category && c.isDefault) ??
      list.find((c) => c.category === category)
    );
  }

  /**
   * Fast synchronous lookup of a specific BYOK credential by ID from in-memory cache.
   */
  getCachedCredentialById(
    id: string,
    ownerId = "default",
  ): ResolvedAiCredential | undefined {
    if (!id) return undefined;
    const list = this.cache.get(ownerId) ?? [];
    return list.find((c) => c.id === id);
  }

  async listPublicCredentials(
    ownerId = "default",
  ): Promise<PublicAiCredentialDto[]> {
    const rows = await this.prisma.aiCredential.findMany({
      where: { ownerId },
      orderBy: [{ category: "asc" }, { isDefault: "desc" }, { createdAt: "desc" }],
    });
    return rows.map((r) => ({
      id: r.id,
      ownerId: r.ownerId,
      label: r.label,
      category: r.category,
      provider: r.provider,
      maskedKey: r.maskedKey,
      baseUrl: r.baseUrl,
      model: r.model,
      extraConfig: (r.extraConfig as Record<string, unknown> | null) ?? {},
      isEnabled: r.isEnabled,
      isDefault: r.isDefault,
      lastTestedAt: r.lastTestedAt ? r.lastTestedAt.toISOString() : null,
      lastTestStatus: r.lastTestStatus,
      lastTestError: r.lastTestError,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async createCredential(
    payload: {
      label: string;
      category?: string;
      provider: string;
      apiKey: string;
      baseUrl?: string;
      model?: string;
      extraConfig?: Record<string, unknown>;
      isDefault?: boolean;
    },
    ownerId = "default",
  ): Promise<PublicAiCredentialDto> {
    const label = (payload.label ?? "").trim();
    const category = (payload.category ?? "LLM").trim().toUpperCase();
    const provider = (payload.provider ?? "").trim().toLowerCase();
    const apiKey = (payload.apiKey ?? "").trim();

    if (!label) throw new BadRequestException("Tên gợi nhớ không được để trống.");
    if (!VALID_CATEGORIES.has(category)) {
      throw new BadRequestException("category phải là LLM hoặc IMAGE.");
    }
    if (!VALID_PROVIDERS.has(provider)) {
      throw new BadRequestException(
        `provider không hợp lệ (${provider}). Hỗ trợ: openai, gemini, cloudflare, huggingface, together.`,
      );
    }
    if (apiKey.length < 6) {
      throw new BadRequestException("API Key không hợp lệ (quá ngắn).");
    }

    const encryptedApiKey = encryptToken(apiKey, this.getEncryptionSecret());
    const maskedKey = maskApiKey(apiKey);
    const shouldBeDefault = Boolean(payload.isDefault);

    if (shouldBeDefault) {
      await this.prisma.aiCredential.updateMany({
        where: { ownerId, category },
        data: { isDefault: false },
      });
    }

    const created = await this.prisma.aiCredential.create({
      data: {
        ownerId,
        label,
        category,
        provider,
        encryptedApiKey,
        maskedKey,
        baseUrl: payload.baseUrl?.trim() || null,
        model: payload.model?.trim() || null,
        extraConfig: (payload.extraConfig ?? {}) as any,
        isEnabled: true,
        isDefault: shouldBeDefault,
      },
    });

    await this.refreshCache(ownerId);

    return {
      id: created.id,
      ownerId: created.ownerId,
      label: created.label,
      category: created.category,
      provider: created.provider,
      maskedKey: created.maskedKey,
      baseUrl: created.baseUrl,
      model: created.model,
      extraConfig: (created.extraConfig as Record<string, unknown>) ?? {},
      isEnabled: created.isEnabled,
      isDefault: created.isDefault,
      lastTestedAt: null,
      lastTestStatus: null,
      lastTestError: null,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateCredential(
    id: string,
    payload: Partial<{
      label: string;
      apiKey: string;
      baseUrl: string;
      model: string;
      extraConfig: Record<string, unknown>;
      isEnabled: boolean;
      isDefault: boolean;
    }>,
    ownerId = "default",
  ): Promise<PublicAiCredentialDto> {
    const existing = await this.prisma.aiCredential.findFirst({
      where: { id, ownerId },
    });
    if (!existing) {
      throw new NotFoundException(`AiCredential "${id}" không tồn tại.`);
    }

    if (payload.isDefault) {
      await this.prisma.aiCredential.updateMany({
        where: { ownerId, category: existing.category },
        data: { isDefault: false },
      });
    }

    const data: Record<string, unknown> = {};
    if (typeof payload.label === "string" && payload.label.trim()) {
      data.label = payload.label.trim();
    }
    if (typeof payload.baseUrl === "string") {
      data.baseUrl = payload.baseUrl.trim() || null;
    }
    if (typeof payload.model === "string") {
      data.model = payload.model.trim() || null;
    }
    if (payload.extraConfig && typeof payload.extraConfig === "object") {
      data.extraConfig = payload.extraConfig;
    }
    if (typeof payload.isEnabled === "boolean") {
      data.isEnabled = payload.isEnabled;
      if (!payload.isEnabled) data.isDefault = false;
    }
    if (typeof payload.isDefault === "boolean") {
      data.isDefault = payload.isDefault;
      if (payload.isDefault) data.isEnabled = true;
    }
    if (typeof payload.apiKey === "string" && payload.apiKey.trim().length >= 6) {
      const cleanKey = payload.apiKey.trim();
      data.encryptedApiKey = encryptToken(cleanKey, this.getEncryptionSecret());
      data.maskedKey = maskApiKey(cleanKey);
    }

    const updated = await this.prisma.aiCredential.update({
      where: { id: existing.id },
      data: data as any,
    });

    await this.refreshCache(ownerId);

    return {
      id: updated.id,
      ownerId: updated.ownerId,
      label: updated.label,
      category: updated.category,
      provider: updated.provider,
      maskedKey: updated.maskedKey,
      baseUrl: updated.baseUrl,
      model: updated.model,
      extraConfig: (updated.extraConfig as Record<string, unknown>) ?? {},
      isEnabled: updated.isEnabled,
      isDefault: updated.isDefault,
      lastTestedAt: updated.lastTestedAt ? updated.lastTestedAt.toISOString() : null,
      lastTestStatus: updated.lastTestStatus,
      lastTestError: updated.lastTestError,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteCredential(id: string, ownerId = "default") {
    const existing = await this.prisma.aiCredential.findFirst({
      where: { id, ownerId },
    });
    if (!existing) {
      throw new NotFoundException(`AiCredential "${id}" không tồn tại.`);
    }
    await this.prisma.aiCredential.delete({ where: { id: existing.id } });
    await this.refreshCache(ownerId);
    return { deletedId: id };
  }

  async testCredential(id: string, ownerId = "default") {
    const row = await this.prisma.aiCredential.findFirst({
      where: { id, ownerId },
    });
    if (!row) {
      throw new NotFoundException(`AiCredential "${id}" không tồn tại.`);
    }

    const apiKey = decryptToken(row.encryptedApiKey, this.getEncryptionSecret()).trim();
    const startedAt = Date.now();
    let ok = false;
    let errorMessage: string | null = null;
    let detail = "";

    try {
      if (row.provider === "openai") {
        const baseUrl = (row.baseUrl?.trim() || "https://api.openai.com/v1").replace(
          /\/$/,
          "",
        );
        const model = row.model?.trim() || "gpt-4o-mini";
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: "Reply with OK only." }],
            max_tokens: 10,
            temperature: 0,
          }),
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => res.statusText);
          throw new Error(`HTTP ${res.status}: ${text.slice(0, 180)}`);
        }
        ok = true;
        detail = `Model ${model} phản hồi thành công`;
      } else if (row.provider === "gemini") {
        const model = row.model?.trim() || "gemini-2.5-flash";
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "Reply OK" }] }],
            generationConfig: { maxOutputTokens: 8 },
          }),
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => res.statusText);
          throw new Error(`HTTP ${res.status}: ${text.slice(0, 180)}`);
        }
        ok = true;
        detail = `Gemini ${model} phản hồi thành công`;
      } else if (row.provider === "cloudflare") {
        const extra = (row.extraConfig as Record<string, unknown> | null) ?? {};
        const accountId = String(extra.accountId ?? "").trim();
        if (!accountId) {
          throw new Error("Thiếu Cloudflare Account ID trong extraConfig.accountId.");
        }
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/models/search?per_page=1`,
          {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(15_000),
          },
        );
        if (!res.ok) {
          const text = await res.text().catch(() => res.statusText);
          throw new Error(`HTTP ${res.status}: ${text.slice(0, 180)}`);
        }
        ok = true;
        detail = "Cloudflare Workers AI xác thực thành công";
      } else if (row.provider === "huggingface") {
        const res = await fetch("https://huggingface.co/api/whoami-v2", {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: Token HuggingFace không hợp lệ`);
        }
        ok = true;
        detail = "HuggingFace Token hợp lệ";
      } else if (row.provider === "together") {
        const res = await fetch("https://api.together.xyz/v1/models", {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: Together AI key không hợp lệ`);
        }
        ok = true;
        detail = "Together AI key hợp lệ";
      }
    } catch (err) {
      ok = false;
      errorMessage = err instanceof Error ? err.message : String(err);
    }

    const latencyMs = Date.now() - startedAt;

    await this.prisma.aiCredential.update({
      where: { id: row.id },
      data: {
        lastTestedAt: new Date(),
        lastTestStatus: ok ? "OK" : "FAILED",
        lastTestError: errorMessage,
      },
    });

    return {
      id: row.id,
      ok,
      status: ok ? "OK" : "FAILED",
      latencyMs,
      detail: ok ? detail : errorMessage,
    };
  }
}
