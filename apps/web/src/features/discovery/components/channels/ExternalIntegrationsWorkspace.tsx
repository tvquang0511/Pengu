"use client";

import type { DiscoveryIntegrationsStatusDto } from "@/features/discovery/types";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface ExternalIntegrationsWorkspaceProps {
  integrations: DiscoveryIntegrationsStatusDto | null;
}

export function ExternalIntegrationsWorkspace({
  integrations,
}: ExternalIntegrationsWorkspaceProps) {
  const toast = useToast();

  const ingestUrl =
    integrations?.ingestWebhook.endpointUrl ||
    "http://localhost:4000/api/v1/discovery/ingest";
  const telegramWebhookUrl =
    integrations?.telegramBot.webhookUrl ||
    "https://<DOMAIN_BACKEND>/api/v1/discovery/webhooks/telegram";

  const curlSample = `curl -X POST "${ingestUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <DISCOVERY_INGEST_API_KEY>" \\
  -d '{"title":"Câu chuyện từ n8n","originalText":"Nội dung tâm sự...","sourceName":"n8n"}'`;

  const setWebhookCmd = `curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"${telegramWebhookUrl}","secret_token":"<TELEGRAM_WEBHOOK_SECRET>"}'`;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Đã copy ${label}`);
    } catch {
      toast.error("Không copy được vào Clipboard");
    }
  };

  return (
    <div className="space-y-5">
      <div className="border border-hairline bg-surface p-4">
        <EyebrowLabel index="PUSH">KÊNH ĐẨY VÀO (PUSH INTEGRATIONS)</EyebrowLabel>
        <h3 className="mt-1 text-base font-bold text-ink">
          Telegram Bot & Cổng Ingest API (n8n / iOS Shortcuts)
        </h3>
        <p className="mt-1 text-xs text-ink-secondary">
          Khác với các kênh đi quét định kỳ, hai cổng này cho phép bạn{" "}
          <strong>đẩy câu chuyện từ điện thoại hoặc luồng tự động hóa ngoài</strong>{" "}
          thẳng vào Hộp duyệt và tự động chấm điểm AI.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Card 1: Webhook Ingest API */}
        <section className="flex flex-col justify-between border border-hairline bg-surface p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm font-bold text-ink">
                1. Cổng Ingest API (n8n / Shortcuts)
              </strong>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  integrations?.ingestWebhook.configured
                    ? "text-[var(--status-ok)]"
                    : "text-[var(--status-warn)]"
                }`}
              >
                {integrations?.ingestWebhook.configured
                  ? "ĐANG BẬT"
                  : "THIẾU DISCOVERY_INGEST_API_KEY"}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-ink-secondary">
              Gửi HTTP <code>POST</code> kèm header <code>x-api-key</code> để đẩy
              link bài viết hoặc văn bản tâm sự vào Hộp duyệt.
            </p>

            <div>
              <span className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Endpoint URL
              </span>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-ink">
                  {ingestUrl}
                </code>
                <StudioButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void copyText(ingestUrl, "Endpoint URL")}
                >
                  Copy
                </StudioButton>
              </div>
            </div>

            <div>
              <span className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Lệnh cURL mẫu
              </span>
              <pre className="overflow-x-auto border border-hairline bg-canvas p-2.5 font-mono text-[11px] leading-relaxed text-ink-secondary">
                {curlSample}
              </pre>
            </div>
          </div>

          <div className="mt-4 flex justify-end border-t border-hairline pt-3">
            <StudioButton
              variant="secondary"
              size="sm"
              onClick={() => void copyText(curlSample, "lệnh cURL mẫu")}
            >
              Copy cURL mẫu
            </StudioButton>
          </div>
        </section>

        {/* Card 2: Telegram Bot */}
        <section className="flex flex-col justify-between border border-hairline bg-surface p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm font-bold text-ink">
                2. Telegram Bot trực tiếp
              </strong>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  integrations?.telegramBot.configured
                    ? "text-[var(--status-ok)]"
                    : "text-[var(--status-warn)]"
                }`}
              >
                {integrations?.telegramBot.configured
                  ? "ĐÃ KẾT NỐI"
                  : "THIẾU TELEGRAM_BOT_TOKEN"}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-ink-secondary">
              Nhắn trực tiếp link YouTube/báo mạng hoặc đoạn tâm sự cho Bot trên
              điện thoại → Bot tự lưu vào Hộp duyệt và phản hồi ngay trong chat.
            </p>

            <dl className="grid grid-cols-2 gap-2 border border-hairline bg-canvas p-3 font-mono text-[11px]">
              <div>
                <dt className="text-ink-muted">Webhook Secret</dt>
                <dd className="text-ink">
                  {integrations?.telegramBot.hasWebhookSecret
                    ? "Đã cấu hình"
                    : "Chưa đặt"}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Chat ID được phép</dt>
                <dd className="text-ink">
                  {integrations?.telegramBot.allowedChatCount
                    ? `${integrations.telegramBot.allowedChatCount} tài khoản`
                    : "Mở (nên giới hạn)"}
                </dd>
              </div>
            </dl>

            <div>
              <span className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Lệnh đăng ký Webhook (chạy 1 lần sau khi deploy HTTPS)
              </span>
              <pre className="overflow-x-auto border border-hairline bg-canvas p-2.5 font-mono text-[11px] leading-relaxed text-ink-secondary">
                {setWebhookCmd}
              </pre>
            </div>
          </div>

          <div className="mt-4 flex justify-end border-t border-hairline pt-3">
            <StudioButton
              variant="secondary"
              size="sm"
              onClick={() => void copyText(setWebhookCmd, "lệnh setWebhook")}
            >
              Copy lệnh setWebhook
            </StudioButton>
          </div>
        </section>
      </div>
    </div>
  );
}
