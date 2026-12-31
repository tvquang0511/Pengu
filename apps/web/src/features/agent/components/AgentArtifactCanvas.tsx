"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  agentApi,
  type AgentWorkspaceDto,
  type AgentWorkspacePanelDto,
} from "@/features/agent/api/agent.api";
import { useToast } from "@/providers/ToastProvider";
import { API_BASE_URL } from "@/shared/api/client";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

type ArtifactTab = "story" | "storyboard" | "slides" | "social";

interface AgentArtifactCanvasProps {
  workspace: AgentWorkspaceDto;
  onRefresh: () => Promise<void>;
  onSendQuickCommand: (message: string) => Promise<void>;
  onApprovePublish: (opts: {
    scheduledAt?: string;
    accountIds?: string[];
  }) => Promise<void>;
  busy: boolean;
}

export function AgentArtifactCanvas({
  workspace,
  onRefresh,
  onSendQuickCommand,
  onApprovePublish,
  busy,
}: AgentArtifactCanvasProps) {
  const toast = useToast();
  const { run, story, comic, version, panels, captions, socialAccounts } =
    workspace;

  const hasSlides = panels.some(
    (p) => p.renderedSlideAssetId || p.panelImageAssetId,
  );
  const hasCaptions = Object.keys(captions).length > 0;

  // Auto-select the most relevant tab as the run progresses
  const suggestedTab: ArtifactTab = useMemo(() => {
    if (hasCaptions && run.pendingCheckpoint === "PUBLISH") return "social";
    if (hasSlides) return "slides";
    if (panels.length > 0) return "storyboard";
    return "story";
  }, [hasCaptions, hasSlides, panels.length, run.pendingCheckpoint]);

  const [activeTab, setActiveTab] = useState<ArtifactTab>(suggestedTab);
  const [userPinnedTab, setUserPinnedTab] = useState(false);

  useEffect(() => {
    if (!userPinnedTab) {
      setActiveTab(suggestedTab);
    }
  }, [suggestedTab, userPinnedTab]);

  // Reset tab pinning when switching to a different run
  useEffect(() => {
    setUserPinnedTab(false);
  }, [run.id]);

  // Inline quick panel edit
  const [editingPanelId, setEditingPanelId] = useState<string | null>(null);
  const [editNarration, setEditNarration] = useState("");
  const [editDialogue, setEditDialogue] = useState("");
  const [savingPanel, setSavingPanel] = useState(false);

  // Social preview controls
  const captionKeys = Object.keys(captions);
  const [activePlatform, setActivePlatform] = useState<string>(
    captionKeys[0] ?? "FACEBOOK",
  );
  const [scheduledAt, setScheduledAt] = useState("");
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  useEffect(() => {
    if (captionKeys.length > 0 && !captions[activePlatform]) {
      setActivePlatform(captionKeys[0]);
    }
  }, [captionKeys, captions, activePlatform]);

  const startEditPanel = (p: AgentWorkspacePanelDto) => {
    setEditingPanelId(p.id);
    setEditNarration(p.narration);
    setEditDialogue(p.dialogue?.[0]?.text ?? "");
  };

  const handleSavePanel = async (panelId: string) => {
    setSavingPanel(true);
    try {
      await agentApi.quickEditPanel(run.id, panelId, {
        narration: editNarration,
        dialogueText: editDialogue,
      });
      toast.success("Đã lưu chỉnh sửa lời khung tranh.");
      setEditingPanelId(null);
      await onRefresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không lưu được chỉnh sửa khung.",
      );
    } finally {
      setSavingPanel(false);
    }
  };

  const handleCopyCaption = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Đã sao chép Caption vào Clipboard.");
    } catch {
      toast.error("Không sao chép được.");
    }
  };

  const zipDownloadUrl = comic
    ? `${API_BASE_URL}/comics/${comic.id}/publish/download-zip${version ? `?versionId=${version.id}` : ""}`
    : null;

  const lint = version?.lintReport;

  return (
    <section className="flex h-full min-h-[600px] flex-col border border-hairline bg-surface">
      {/* Artifact Tabs Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4">
        <div className="flex items-center gap-4 overflow-x-auto">
          {(
            [
              { id: "story", num: "01", label: "Bản thảo" },
              {
                id: "storyboard",
                num: "02",
                label: `Storyboard${panels.length ? ` (${panels.length})` : ""}`,
              },
              { id: "slides", num: "03", label: "Tranh & Slides" },
              {
                id: "social",
                num: "04",
                label: `Bài đăng MXH${captionKeys.length ? ` (${captionKeys.length})` : ""}`,
              },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setUserPinnedTab(true);
                }}
                className={`inline-flex items-center gap-1.5 border-b-2 py-3 text-xs whitespace-nowrap transition ${
                  active
                    ? "border-vermilion font-semibold text-ink"
                    : "border-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span className="font-mono text-[10px] text-ink-muted">
                  {t.num}
                </span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 py-2">
          {comic && (
            <Link
              href={`/comics/${comic.id}`}
              className="border border-hairline px-2.5 py-1 font-mono text-[11px] text-ink-secondary transition hover:border-line-strong hover:text-ink"
            >
              Mở Xưởng Truyện →
            </Link>
          )}
        </div>
      </div>

      {/* Artifact Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {/* TAB 01: STORY */}
        {activeTab === "story" && (
          <div className="space-y-4">
            {!story ? (
              <div className="py-12 text-center text-sm text-ink-secondary">
                Agent đang chọn hoặc chuẩn bị bản thảo câu chuyện...
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                  <div>
                    <EyebrowLabel index="STORY">
                      BẢN THẢO ĐANG SẢN XUẤT · {story.language.toUpperCase()}
                    </EyebrowLabel>
                    <h3 className="mt-1 font-serif text-2xl text-ink">
                      {story.title}
                    </h3>
                    {story.direction && (
                      <span className="mt-1 inline-block border border-hairline px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                        Hướng kể chuyện: {story.direction}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/stories/${story.id}`}
                    className="border border-hairline px-3 py-1.5 font-mono text-xs text-ink hover:border-line-strong"
                  >
                    Mở trang Truyện →
                  </Link>
                </div>

                {story.openingHook && (
                  <div className="border-l-2 border-vermilion bg-canvas p-3.5">
                    <span className="font-mono text-[10px] uppercase text-vermilion">
                      CÂU MỞ ĐẦU (HOOK)
                    </span>
                    <p className="mt-1 font-serif text-base text-ink">
                      {story.openingHook}
                    </p>
                  </div>
                )}

                {story.summary && (
                  <div>
                    <span className="font-mono text-[11px] uppercase text-ink-secondary">
                      Tóm tắt kịch bản
                    </span>
                    <p className="mt-1 text-sm leading-relaxed text-ink">
                      {story.summary}
                    </p>
                  </div>
                )}

                <div>
                  <span className="font-mono text-[11px] uppercase text-ink-secondary">
                    Nội dung bản thảo
                  </span>
                  <div className="mt-1.5 max-h-[380px] overflow-y-auto border border-hairline bg-canvas p-4 font-serif text-sm leading-relaxed whitespace-pre-wrap text-ink">
                    {story.previewText}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 02: STORYBOARD */}
        {activeTab === "storyboard" && (
          <div className="space-y-4">
            {panels.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-secondary">
                Chưa có khung Storyboard nào. Agent sẽ tự động phân cảnh ngay
                sau khi hoàn tất bản thảo.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border border-hairline bg-canvas px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                    <span className="text-ink">
                      {panels.length} khung · {comic?.artStyleName ?? "Phong cách mặc định"}
                    </span>
                    {lint && (
                      <span
                        className={`border px-2 py-0.5 ${
                          lint.passed
                            ? "border-[var(--status-ok)] text-[var(--status-ok)]"
                            : "border-vermilion text-vermilion"
                        }`}
                      >
                        Linter: {lint.overallScore}/100 (
                        {lint.passed ? "ĐẠT CHUẨN" : `${lint.errorCount} LỖI`})
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    Bấm Sửa nhanh hoặc nhắn bên khung chat để Agent sửa
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {panels.map((p) => {
                    const isEditing = editingPanelId === p.id;
                    const dialogueText = p.dialogue?.[0]?.text ?? "";
                    return (
                      <article
                        key={p.id}
                        className="flex flex-col justify-between border border-hairline bg-canvas p-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-semibold text-vermilion">
                              KHUNG {String(p.panelNumber).padStart(2, "0")}
                            </span>
                            {!isEditing && (
                              <button
                                type="button"
                                onClick={() => startEditPanel(p)}
                                className="font-mono text-[11px] text-ink-secondary hover:text-ink"
                              >
                                Sửa nhanh
                              </button>
                            )}
                          </div>

                          {isEditing ? (
                            <div className="space-y-2">
                              <div>
                                <label className="block font-mono text-[10px] uppercase text-ink-muted">
                                  Lời dẫn
                                </label>
                                <textarea
                                  rows={2}
                                  value={editNarration}
                                  onChange={(e) =>
                                    setEditNarration(e.target.value)
                                  }
                                  className="sc-input mt-0.5 w-full text-xs"
                                />
                              </div>
                              <div>
                                <label className="block font-mono text-[10px] uppercase text-ink-muted">
                                  Câu thoại (nếu có)
                                </label>
                                <input
                                  type="text"
                                  value={editDialogue}
                                  onChange={(e) =>
                                    setEditDialogue(e.target.value)
                                  }
                                  className="sc-input mt-0.5 w-full text-xs"
                                />
                              </div>
                              <div className="flex gap-2">
                                <StudioButton
                                  variant="primary"
                                  size="sm"
                                  disabled={savingPanel}
                                  onClick={() => void handleSavePanel(p.id)}
                                >
                                  {savingPanel ? "Đang lưu..." : "Lưu"}
                                </StudioButton>
                                <StudioButton
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setEditingPanelId(null)}
                                >
                                  Hủy
                                </StudioButton>
                              </div>
                            </div>
                          ) : (
                            <>
                              {p.narration && (
                                <p className="font-serif text-sm leading-snug text-ink">
                                  “{p.narration}”
                                </p>
                              )}
                              {dialogueText && (
                                <p className="border-l border-hairline pl-2 text-xs italic text-ink-secondary">
                                  {dialogueText}
                                </p>
                              )}
                              <p className="text-xs text-ink-muted">
                                {p.sceneDescription}
                              </p>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 03: SLIDES & ARTWORK */}
        {activeTab === "slides" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <div>
                <EyebrowLabel index="VISUALS">
                  BỘ ẢNH &amp; SLIDE 1080×1350
                </EyebrowLabel>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Hiển thị slide đã dàn chữ nếu đã render, hoặc ảnh minh họa gốc
                  nếu đang trong quá trình vẽ.
                </p>
              </div>
              {zipDownloadUrl &&
                panels.some((p) => p.renderedSlideAssetId) && (
                  <a
                    href={zipDownloadUrl}
                    className="border border-line-strong bg-canvas px-3 py-1.5 font-mono text-xs text-ink transition hover:border-vermilion"
                  >
                    Tải gói ZIP →
                  </a>
                )}
            </div>

            {panels.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-secondary">
                Chưa có khung tranh nào để hiển thị.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {panels.map((p) => {
                  const assetId =
                    p.renderedSlideAssetId ?? p.panelImageAssetId;
                  const isRendered = Boolean(p.renderedSlideAssetId);
                  return (
                    <div
                      key={p.id}
                      className="overflow-hidden border border-hairline bg-canvas"
                    >
                      <div className="relative aspect-[4/5] w-full bg-surface-muted/40">
                        {assetId ? (
                          <img
                            src={`${API_BASE_URL}/assets/${assetId}/content`}
                            alt={`Khung ${p.panelNumber}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center p-4 text-center font-mono text-xs text-ink-muted">
                            <span>KHUNG {String(p.panelNumber).padStart(2, "0")}</span>
                            <span className="mt-1">Chưa có ảnh</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-hairline px-3 py-2 font-mono text-[11px]">
                        <span className="text-ink-secondary">
                          Slide {String(p.panelNumber).padStart(2, "0")} ·{" "}
                          {isRendered
                            ? "Đã dàn chữ"
                            : p.panelImageAssetId
                              ? "Ảnh gốc"
                              : "Đang chờ"}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onSendQuickCommand(
                              `Hãy vẽ lại khung số ${p.panelNumber} đẹp và sát cảnh hơn giúp tôi.`,
                            )
                          }
                          className="text-ink-secondary underline decoration-hairline underline-offset-2 hover:text-vermilion"
                        >
                          Vẽ lại khung này
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 04: SOCIAL PUBLISH PREVIEW */}
        {activeTab === "social" && (
          <div className="space-y-5">
            {captionKeys.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-secondary">
                Agent chưa soạn bài đăng mạng xã hội. Caption sẽ tự xuất hiện
                sau khi hoàn tất xuất slide.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    {captionKeys.map((platform) => (
                      <button
                        key={platform}
                        type="button"
                        onClick={() => setActivePlatform(platform)}
                        className={`border px-3 py-1 font-mono text-xs ${
                          activePlatform === platform
                            ? "border-vermilion bg-vermilion/10 text-ink"
                            : "border-hairline text-ink-secondary"
                        }`}
                      >
                        {platform}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onSendQuickCommand(
                        `Hãy viết lại caption cho ${activePlatform} ngắn gọn, tự nhiên và thu hút bình luận hơn.`,
                      )
                    }
                    className="font-mono text-xs text-ink-secondary underline decoration-hairline underline-offset-4 hover:text-ink"
                  >
                    Nhờ Agent viết lại caption →
                  </button>
                </div>

                {captions[activePlatform] && (
                  <div className="border border-hairline bg-canvas p-4">
                    <div className="flex items-center justify-between border-b border-hairline pb-2">
                      <span className="font-mono text-xs font-semibold text-ink">
                        XEM TRƯỚC BÀI ĐĂNG · {activePlatform}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyCaption(
                            captions[activePlatform].caption,
                          )
                        }
                        className="border border-hairline px-2 py-0.5 font-mono text-[11px] text-ink hover:border-line-strong"
                      >
                        Sao chép
                      </button>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                      {captions[activePlatform].caption}
                    </p>
                  </div>
                )}

                {run.status === "WAITING_APPROVAL" &&
                  run.pendingCheckpoint === "PUBLISH" && (
                    <div className="space-y-3 border border-vermilion bg-vermilion/5 p-4">
                      <EyebrowLabel index="PUBLISH">
                        DUYỆT &amp; LÊN LỊCH ĐĂNG NGAY
                      </EyebrowLabel>

                      {socialAccounts.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="block font-mono text-[11px] text-ink-secondary">
                            Chọn kênh đăng (bỏ trống = dùng mặc định trong Brand Kit):
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {socialAccounts.map((acc) => {
                              const checked = selectedAccountIds.includes(acc.id);
                              return (
                                <button
                                  key={acc.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedAccountIds((prev) =>
                                      prev.includes(acc.id)
                                        ? prev.filter((id) => id !== acc.id)
                                        : [...prev, acc.id],
                                    )
                                  }
                                  className={`border px-2.5 py-1 font-mono text-xs ${
                                    checked
                                      ? "border-vermilion bg-vermilion text-white"
                                      : "border-hairline bg-canvas text-ink"
                                  }`}
                                >
                                  {acc.platform} · {acc.displayName}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block font-mono text-[11px] text-ink-secondary">
                          Hẹn giờ đăng (để trống nếu muốn đăng ngay):
                        </label>
                        <input
                          type="datetime-local"
                          value={scheduledAt}
                          onChange={(e) => setScheduledAt(e.target.value)}
                          className="sc-input mt-1 font-mono text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <StudioButton
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            void onApprovePublish({
                              scheduledAt: scheduledAt
                                ? new Date(scheduledAt).toISOString()
                                : undefined,
                              accountIds:
                                selectedAccountIds.length > 0
                                  ? selectedAccountIds
                                  : undefined,
                            })
                          }
                        >
                          Duyệt &amp; Xuất bản ngay
                        </StudioButton>
                      </div>
                    </div>
                  )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
