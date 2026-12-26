import { Injectable, Logger } from "@nestjs/common";

export interface ApifyActorRunResponse {
  runId: string;
  defaultDatasetId: string;
  status: string;
  actorId: string;
}

export interface ApifyRunDetails {
  id: string;
  status: string;
  defaultDatasetId: string;
  startedAt?: string;
  finishedAt?: string;
  usageTotalUsd?: number;
}

export interface ApifyWebhookSpec {
  eventTypes: Array<"ACTOR.RUN.SUCCEEDED" | "ACTOR.RUN.FAILED">;
  requestUrl: string;
  headersTemplate?: string;
  payloadTemplate?: string;
}

const APIFY_API_BASE = "https://api.apify.com/v2";

@Injectable()
export class ApifyClientService {
  private readonly logger = new Logger(ApifyClientService.name);

  getApiToken(): string {
    return (process.env.APIFY_API_TOKEN ?? "").trim();
  }

  getWebhookSecret(): string {
    return (process.env.APIFY_WEBHOOK_SECRET ?? "").trim();
  }

  isConfigured(): boolean {
    return this.getApiToken().length > 0;
  }

  getPublicWebhookUrl(sourceId?: string): string | null {
    const publicBase = (
      process.env.PUBLIC_API_URL ??
      process.env.RENDER_EXTERNAL_URL ??
      ""
    )
      .trim()
      .replace(/\/+$/, "");

    if (!publicBase || /localhost|127\.0\.0\.1/i.test(publicBase)) {
      return null;
    }

    const apiBase = publicBase.endsWith("/api/v1")
      ? publicBase
      : `${publicBase}/api/v1`;
    const qs = new URLSearchParams();
    if (sourceId) qs.set("sourceId", sourceId);
    const secret = this.getWebhookSecret();
    if (secret) qs.set("secret", secret);

    const query = qs.toString();
    return `${apiBase}/discovery/apify/webhook${query ? `?${query}` : ""}`;
  }

  async startActorRun(
    actorId: string,
    input: Record<string, unknown>,
    options?: {
      sourceId?: string;
      maxTotalChargeUsd?: number;
      fetchImpl?: typeof fetch;
    },
  ): Promise<ApifyActorRunResponse> {
    const token = this.getApiToken();
    if (!token) {
      throw new Error(
        "Chưa cấu hình APIFY_API_TOKEN trong biến môi trường (.env / Render).",
      );
    }

    const fetchFn = options?.fetchImpl ?? fetch;
    const normalizedActorId = actorId.trim().replace(/\//g, "~");
    const params = new URLSearchParams({ waitForFinish: "0" });
    if (
      typeof options?.maxTotalChargeUsd === "number" &&
      options.maxTotalChargeUsd > 0
    ) {
      params.set("maxTotalChargeUsd", options.maxTotalChargeUsd.toFixed(3));
    }

    const webhookUrl = this.getPublicWebhookUrl(options?.sourceId);
    if (webhookUrl) {
      const secret = this.getWebhookSecret();
      const webhookSpec: ApifyWebhookSpec[] = [
        {
          eventTypes: ["ACTOR.RUN.SUCCEEDED", "ACTOR.RUN.FAILED"],
          requestUrl: webhookUrl,
          ...(secret
            ? {
                headersTemplate: JSON.stringify({
                  "x-apify-webhook-secret": secret,
                }),
              }
            : {}),
        },
      ];
      params.set(
        "webhooks",
        Buffer.from(JSON.stringify(webhookSpec), "utf8").toString("base64"),
      );
    }

    const url = `${APIFY_API_BASE}/acts/${encodeURIComponent(normalizedActorId)}/runs?${params.toString()}`;
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(25_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      this.logger.warn(
        `Apify startActorRun(${normalizedActorId}) failed (${res.status}): ${errText.slice(0, 300)}`,
      );
      throw new Error(
        `Apify trả về HTTP ${res.status} khi khởi chạy ${normalizedActorId}: ${errText.slice(0, 220)}`,
      );
    }

    const json = (await res.json()) as {
      data?: { id?: string; defaultDatasetId?: string; status?: string };
    };
    const data = json?.data;
    if (!data?.id || !data?.defaultDatasetId) {
      throw new Error("Apify response thiếu runId hoặc defaultDatasetId.");
    }

    return {
      runId: data.id,
      defaultDatasetId: data.defaultDatasetId,
      status: data.status ?? "RUNNING",
      actorId: normalizedActorId,
    };
  }

  async getRunStatus(
    runId: string,
    fetchImpl: typeof fetch = fetch,
  ): Promise<ApifyRunDetails> {
    const token = this.getApiToken();
    if (!token) {
      throw new Error("Chưa cấu hình APIFY_API_TOKEN.");
    }

    const res = await fetchImpl(
      `${APIFY_API_BASE}/actor-runs/${encodeURIComponent(runId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `Không kiểm tra được trạng thái Apify Run (${res.status}): ${errText.slice(0, 200)}`,
      );
    }

    const json = (await res.json()) as { data?: ApifyRunDetails };
    if (!json?.data?.id) {
      throw new Error("Phản hồi Apify Run không hợp lệ.");
    }
    return json.data;
  }

  async getDatasetItems(
    datasetId: string,
    limit = 40,
    fetchImpl: typeof fetch = fetch,
  ): Promise<Array<Record<string, unknown>>> {
    const token = this.getApiToken();
    if (!token) {
      throw new Error("Chưa cấu hình APIFY_API_TOKEN.");
    }

    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const res = await fetchImpl(
      `${APIFY_API_BASE}/datasets/${encodeURIComponent(datasetId)}/items?clean=true&format=json&limit=${safeLimit}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(25_000),
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(
        `Không tải được Apify Dataset ${datasetId} (${res.status}): ${errText.slice(0, 200)}`,
      );
    }

    const data = await res.json();
    return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  }
}
