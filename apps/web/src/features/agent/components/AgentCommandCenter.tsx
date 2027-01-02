"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  agentApi,
  type AgentPersonaDto,
  type ExtensionPresenceDto,
  type PickerStoryItem,
} from "@/features/agent/api/agent.api";
import { StoryPickerModal } from "@/features/agent/components/StoryPickerModal";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface BrandKitOption {
  id: string;
  name: string;
  isDefault: boolean;
}

interface RoutingCredentialOption {
  id: string;
  label: string;
  category: "LLM" | "IMAGE";
  provider: string;
  model: string | null;
}

interface AgentCommandCenterProps {
  personas: AgentPersonaDto[];
  brandKits: BrandKitOption[];
  credentials: RoutingCredentialOption[];
  initialStory: PickerStoryItem | null;
  submitting: boolean;
  onLaunch: (payload: {
    goalType: "FULL_PIPELINE" | "FROM_STORY" | "DISCOVERY_TRIAGE";
    storyId: string | null;
    personaId: string | null;
    brandKitId: string | null;
    autonomyMode: string;
    artworkStrategy: string;
    userInstruction: string;
    routingOverrides: Record<
      string,
      { credentialId?: string; provider?: string; model?: string }
    >;
  }) => Promise<void>;
  onOpenSchedules: () => void;
}

const OVERRIDE_TASKS: Array<{
  taskKey: string;
  label: string;
  category: "LLM" | "IMAGE";
}> = [
  { taskKey: "AGENT_PLANNER", label: "Bộ não Agent", category: "LLM" },
  { taskKey: "STORY_LOCALIZE", label: "Dịch song ngữ", category: "LLM" },
  { taskKey: "STORYBOARD_WRITE", label: "Viết Storyboard", category: "LLM" },
  { taskKey: "PANEL_IMAGE", label: "Vẽ ảnh khung tranh", category: "IMAGE" },
];

export function AgentCommandCenter({
  personas,
  brandKits,
  credentials,
  initialStory,
  submitting,
  onLaunch,
  onOpenSchedules,
}: AgentCommandCenterProps) {
  const [prompt, setPrompt] = useState("");
  const [attachedStory, setAttachedStory] = useState<PickerStoryItem | null>(
    initialStory,
  );
  const [showStoryPicker, setShowStoryPicker] = useState(false);
  const [personaId, setPersonaId] = useState<string>(
    personas[0]?.id ?? "healing-doodle",
  );
  const [brandKitId, setBrandKitId] = useState<string>("");
  const [autonomyMode, setAutonomyMode] = useState("SEMI_AUTO_PUBLISH_GATE");
  const [artworkStrategy, setArtworkStrategy] = useState("API_AUTO");
  const [extensionPresence, setExtensionPresence] =
    useState<ExtensionPresenceDto | null>(null);
  const [showAdvancedApi, setShowAdvancedApi] = useState(false);

  useEffect(() => {
    if (artworkStrategy !== "PAUSE_FOR_WEB_EXTENSION") return;
    let active = true;
    const poll = () => {
      agentApi
        .getExtensionStatus()
        .then((res) => {
          if (active) setExtensionPresence(res);
        })
        .catch(() => {
          if (active)
            setExtensionPresence({
              online: false,
              activeStreams: 0,
              lastSeenAt: null,
            });
        });
    };
    poll();
    const timer = window.setInterval(poll, 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [artworkStrategy]);
  const [runOverrides, setRunOverrides] = useState<
    Record<string, { target: string; model: string }>
  >({});

  const buildOverridesPayload = () => {
    const out: Record<
      string,
      { credentialId?: string; provider?: string; model?: string }
    > = {};
    for (const [taskKey, draft] of Object.entries(runOverrides)) {
      const entry: { credentialId?: string; provider?: string; model?: string } =
        {};
      if (draft.target.startsWith("cred:")) {
        entry.credentialId = draft.target.slice(5);
      } else if (draft.target.startsWith("sys:")) {
        entry.provider = draft.target.slice(4);
      }
      if (draft.model.trim()) entry.model = draft.model.trim();
      if (entry.credentialId || entry.provider || entry.model) {
        out[taskKey] = entry;
      }
    }
    return out;
  };

  const handleSubmit = async (
    forcedGoal?: "FULL_PIPELINE" | "FROM_STORY" | "DISCOVERY_TRIAGE",
    forcedInstruction?: string,
    forcedArtwork?: string,
  ) => {
    const finalInstruction = (forcedInstruction ?? prompt).trim();
    const goalType =
      forcedGoal ?? (attachedStory ? "FROM_STORY" : "FULL_PIPELINE");

    await onLaunch({
      goalType,
      storyId: goalType === "FROM_STORY" ? attachedStory?.id ?? null : null,
      personaId: personaId || null,
      brandKitId: brandKitId || null,
      autonomyMode,
      artworkStrategy: forcedArtwork ?? artworkStrategy,
      userInstruction: finalInstruction,
      routingOverrides: buildOverridesPayload(),
    });
  };

  const activePersona = personas.find((p) => p.id === personaId);

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4">
      <div className="space-y-2">
        <EyebrowLabel index="07">AGENT STUDIO</EyebrowLabel>
        <h1 className="font-serif text-[32px] leading-tight font-normal tracking-[-0.03em] text-ink sm:text-[38px]">
          Hôm nay bạn muốn Pengu sản xuất bộ truyện nào?
        </h1>
        <p className="text-sm text-ink-secondary">
          Nhập yêu cầu tự nhiên, chọn truyện có sẵn, hoặc dán thẳng cốt truyện
          thô. Pengu Agent sẽ tự biên tập, kiểm định chất lượng, vẽ tranh và chờ
          bạn nghiệm thu trực quan ngay trên cùng màn hình.
        </p>
      </div>

      {/* Natural Language Composer Box */}
      <div className="border border-line-strong bg-surface p-4 shadow-sm">
        {attachedStory && (
          <div className="mb-3 flex items-center justify-between gap-2 border border-vermilion/40 bg-vermilion/5 px-3 py-2 text-xs">
            <div className="min-w-0 truncate">
              <span className="font-mono uppercase text-vermilion">
                TRUYỆN ĐÍNH KÈM:
              </span>{" "}
              <strong className="text-ink">{attachedStory.title}</strong>
            </div>
            <button
              type="button"
              onClick={() => setAttachedStory(null)}
              className="shrink-0 font-mono text-ink-secondary hover:text-ink"
            >
              Gỡ bỏ
            </button>
          </div>
        )}

        <textarea
          rows={4}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="VD: Lấy bài điểm cao nhất trong Hộp duyệt hôm nay, làm 8 khung theo hướng Doodle tối giản, kết ấm áp... Hoặc dán thẳng một câu chuyện/tâm sự của bạn vào đây."
          className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
        />

        {/* Smart Context Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStoryPicker(true)}
              className="border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs text-ink transition hover:border-line-strong"
            >
              {attachedStory ? "Đổi truyện..." : "+ Đính kèm truyện"}
            </button>

            <select
              aria-label="Chọn Nhân sự AI"
              value={personaId}
              onChange={(e) => setPersonaId(e.target.value)}
              className="sc-input py-1.5 text-xs"
            >
              <option value="">Theo Brand Kit mặc định</option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  Persona: {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Mức đồng hành"
              value={autonomyMode}
              onChange={(e) => setAutonomyMode(e.target.value)}
              className="sc-input py-1.5 text-xs"
            >
              <option value="SEMI_AUTO_PUBLISH_GATE">
                Tự làm trọn gói (Hỏi trước khi đăng)
              </option>
              <option value="COPILOT_CHECKPOINTS">
                Làm cùng tôi (Duyệt kịch bản &amp; đăng)
              </option>
              <option value="FULL_AUTONOMOUS">
                Tự động hoàn toàn
              </option>
            </select>

            <select
              aria-label="Nguồn vẽ tranh"
              value={artworkStrategy}
              onChange={(e) => setArtworkStrategy(e.target.value)}
              className="sc-input py-1.5 text-xs"
            >
              <option value="API_AUTO">Vẽ tự động bằng AI</option>
              <option value="PAUSE_FOR_WEB_EXTENSION">
                Đợi đẩy ảnh Gemini Web ($0)
              </option>
            </select>

            {brandKits.length > 0 && (
              <select
                aria-label="Brand Kit"
                value={brandKitId}
                onChange={(e) => setBrandKitId(e.target.value)}
                className="sc-input py-1.5 text-xs"
              >
                <option value="">Kênh mặc định</option>
                {brandKits.map((k) => (
                  <option key={k.id} value={k.id}>
                    Kênh: {k.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvancedApi((v) => !v)}
              className="font-mono text-xs text-ink-secondary underline decoration-hairline underline-offset-4 hover:text-ink"
            >
              {showAdvancedApi ? "Ẩn nâng cao" : "Nâng cao"}
            </button>
            <StudioButton
              variant="primary"
              disabled={submitting}
              onClick={() => void handleSubmit()}
            >
              {submitting ? "Đang giao việc..." : "Giao việc cho Agent →"}
            </StudioButton>
          </div>
        </div>

        {artworkStrategy === "PAUSE_FOR_WEB_EXTENSION" && (
          <div
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 border px-3 py-2 font-mono text-[11px] ${
              extensionPresence?.online
                ? "border-[var(--status-ok)]/50 bg-[var(--status-ok)]/5 text-ink"
                : "border-[var(--status-warn)]/60 bg-[var(--status-warn)]/5 text-ink"
            }`}
          >
            <span>
              CHROME EXTENSION:{" "}
              <strong>
                {extensionPresence?.online
                  ? "ĐÃ KẾT NỐI (Tự nhận lệnh & vẽ Gemini Web)"
                  : "CHƯA PHÁT HIỆN KẾT NỐI"}
              </strong>
            </span>
            {!extensionPresence?.online && (
              <span className="text-ink-secondary">
                Mở Chrome &amp; bật Pengu Web AI Assistant trước khi giao việc
              </span>
            )}
          </div>
        )}

        {activePersona && (
          <div className="mt-2.5 font-mono text-[11px] text-ink-muted">
            Định hướng áp dụng: {activePersona.name} ·{" "}
            {activePersona.recommendedDirection} ({activePersona.defaultPanelCount}{" "}
            khung) — {activePersona.toneSummary}
          </div>
        )}

        {/* Collapsible Advanced API Overrides */}
        {showAdvancedApi && (
          <div className="mt-4 space-y-3 border-t border-hairline pt-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase text-ink-secondary">
                Tùy biến API cho riêng nhiệm vụ này (Non-Strict)
              </span>
              <Link
                href="/settings?tab=ai"
                className="font-mono text-[11px] text-vermilion hover:underline"
              >
                Cài đặt mặc định ở 06 Hệ thống →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {OVERRIDE_TASKS.map((task) => {
                const draft = runOverrides[task.taskKey] ?? {
                  target: "AUTO",
                  model: "",
                };
                const creds = credentials.filter(
                  (c) => c.category === task.category,
                );
                return (
                  <div
                    key={task.taskKey}
                    className="space-y-1.5 border border-hairline bg-canvas p-2.5"
                  >
                    <span className="block font-mono text-[11px] text-ink-secondary">
                      {task.label}
                    </span>
                    <select
                      value={draft.target}
                      onChange={(e) =>
                        setRunOverrides((prev) => ({
                          ...prev,
                          [task.taskKey]: { ...draft, target: e.target.value },
                        }))
                      }
                      className="sc-input w-full text-xs"
                    >
                      <option value="AUTO">Theo mặc định Settings</option>
                      {creds.map((c) => (
                        <option key={c.id} value={`cred:${c.id}`}>
                          {c.label} ({c.provider})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={draft.model}
                      onChange={(e) =>
                        setRunOverrides((prev) => ({
                          ...prev,
                          [task.taskKey]: { ...draft, model: e.target.value },
                        }))
                      }
                      placeholder="Model ghi đè (bỏ trống = mặc định)"
                      className="sc-input w-full font-mono text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4 One-Click Quick Recipes */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <EyebrowLabel index="RECIPES">MẪU NHIỆM VỤ NHANH (1-CLICK)</EyebrowLabel>
          <button
            type="button"
            onClick={onOpenSchedules}
            className="font-mono text-xs text-ink-secondary underline decoration-hairline underline-offset-4 hover:text-ink"
          >
            Thiết lập lịch tự động hàng ngày →
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void handleSubmit(
                "FULL_PIPELINE",
                "Chọn câu chuyện có điểm số và cảm xúc cao nhất trong Hộp duyệt hôm nay, chuyển thể thành bộ truyện hoàn chỉnh và soạn sẵn bài đăng Facebook & Instagram.",
                "API_AUTO",
              )
            }
            className="sc-panel p-4 text-left transition hover:border-vermilion"
          >
            <span className="font-mono text-[11px] text-vermilion">
              01 / SẢN XUẤT TRỌN GÓI
            </span>
            <strong className="mt-1 block text-sm font-semibold text-ink">
              Lấy bài điểm cao nhất hôm nay &amp; làm trọn bộ Comic
            </strong>
            <p className="mt-1 text-xs text-ink-secondary">
              Tự chọn bài từ Hộp duyệt, kiểm định Linter, vẽ tranh, dàn slide
              1080×1350 và chờ bạn duyệt đăng.
            </p>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setAttachedStory(null);
              setPrompt(
                "Hãy chuyển thể câu chuyện sau thành bộ truyện 8 khung giàu cảm xúc:\n\n[Dán câu chuyện của bạn vào đây]",
              );
            }}
            className="sc-panel p-4 text-left transition hover:border-vermilion"
          >
            <span className="font-mono text-[11px] text-vermilion">
              02 / TỪ CỐT TRUYỆN THÔ
            </span>
            <strong className="mt-1 block text-sm font-semibold text-ink">
              Dán một tâm sự hoặc ý tưởng để dựng thành tranh
            </strong>
            <p className="mt-1 text-xs text-ink-secondary">
              Không cần vào mục Săn truyện. Dán trực tiếp đoạn văn vào ô lệnh,
              Agent tự lưu bản thảo và sản xuất luôn.
            </p>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void handleSubmit(
                "FULL_PIPELINE",
                "Chọn 1 truyện hay nhất, viết Storyboard đạt chuẩn Linter >= 80, sau đó dừng lại chuẩn bị sẵn prompt để tôi đẩy ảnh từ Gemini Web ($0).",
                "PAUSE_FOR_WEB_EXTENSION",
              )
            }
            className="sc-panel p-4 text-left transition hover:border-vermilion"
          >
            <span className="font-mono text-[11px] text-vermilion">
              03 / CHẾ ĐỘ $0 GEMINI WEB
            </span>
            <strong className="mt-1 block text-sm font-semibold text-ink">
              Chuẩn bị sẵn Storyboard chuẩn Linter chờ đẩy ảnh miễn phí
            </strong>
            <p className="mt-1 text-xs text-ink-secondary">
              Agent lo sạch phần kịch bản &amp; kiểm định, dừng đúng lúc vẽ
              tranh để bạn dùng Chrome Extension đẩy ảnh.
            </p>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void handleSubmit(
                "DISCOVERY_TRIAGE",
                "Quét các nguồn truyện miễn phí đang bật, lọc và đề xuất Top 5 câu chuyện tiềm năng nhất kèm lý do ngắn gọn.",
                "API_AUTO",
              )
            }
            className="sc-panel p-4 text-left transition hover:border-vermilion"
          >
            <span className="font-mono text-[11px] text-vermilion">
              04 / SĂN &amp; SƠ TUYỂN
            </span>
            <strong className="mt-1 block text-sm font-semibold text-ink">
              Quét nguồn mới &amp; gợi ý Top 5 truyện đáng làm nhất
            </strong>
            <p className="mt-1 text-xs text-ink-secondary">
              Chạy nhanh trong 30 giây, không tốn Credit vẽ ảnh — giúp bạn chọn
              đề tài trước khi sản xuất.
            </p>
          </button>
        </div>
      </section>

      <StoryPickerModal
        open={showStoryPicker}
        selectedId={attachedStory?.id ?? null}
        onSelect={(s) => setAttachedStory(s)}
        onClose={() => setShowStoryPicker(false)}
      />
    </div>
  );
}
