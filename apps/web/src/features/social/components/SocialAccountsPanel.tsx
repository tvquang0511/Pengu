"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import {
  apiClient,
  type SocialAccountDto,
  type SocialAuthStatusDto,
  type SocialChannelGroupDto,
  type SocialPlatformDto,
  type SocialProviderAppDto,
} from "@/lib/api";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import { PublishQueuePanel } from "./PublishQueuePanel";

const PLATFORM_TABS: Array<{ value: "ALL" | SocialPlatformDto; label: string }> =
  [
    { value: "ALL", label: "Tất cả" },
    { value: "FACEBOOK", label: "FACEBOOK" },
    { value: "INSTAGRAM", label: "INSTAGRAM" },
    { value: "TELEGRAM", label: "TELEGRAM" },
    { value: "WEBHOOK", label: "WEBHOOK" },
    { value: "TIKTOK", label: "TIKTOK" },
  ];

function parseCommaList(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function healthPillProps(status?: string): {
  tone: "ok" | "vermilion" | "danger" | "neutral";
  label: string;
} {
  switch (status) {
    case "HEALTHY":
      return { tone: "ok", label: "Sẵn sàng" };
    case "EXPIRING_SOON":
      return { tone: "vermilion", label: "Sắp hết hạn" };
    case "EXPIRED":
      return { tone: "danger", label: "Hết hạn token" };
    case "ERROR":
      return { tone: "danger", label: "Lỗi kết nối" };
    default:
      return { tone: "neutral", label: status || "Chưa kiểm tra" };
  }
}

export function SocialAccountsPanel() {
  const toast = useToast();
  const [accounts, setAccounts] = useState<SocialAccountDto[]>([]);
  const [groups, setGroups] = useState<SocialChannelGroupDto[]>([]);
  const [providerApps, setProviderApps] = useState<SocialProviderAppDto[]>([]);
  const [authStatus, setAuthStatus] = useState<SocialAuthStatusDto | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [connectingOAuth, setConnectingOAuth] = useState(false);

  // Filters
  const [platformFilter, setPlatformFilter] = useState<
    "ALL" | SocialPlatformDto
  >("ALL");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");

  // Add Channel Panel
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [addPlatform, setAddPlatform] = useState<SocialPlatformDto>("TELEGRAM");
  const [addName, setAddName] = useState("");
  const [addLabel, setAddLabel] = useState("");
  const [addExternalId, setAddExternalId] = useState("");
  const [addToken, setAddToken] = useState("");
  const [addGroupId, setAddGroupId] = useState("");
  const [addSignature, setAddSignature] = useState("");
  const [addHashtags, setAddHashtags] = useState("");
  const [addSlots, setAddSlots] = useState("08:00, 12:00, 20:00");
  const [addMaxPerDay, setAddMaxPerDay] = useState(5);
  const [savingAdd, setSavingAdd] = useState(false);

  // Channel Config Drawer
  const [editingAccount, setEditingAccount] = useState<SocialAccountDto | null>(
    null,
  );
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const [editGroupId, setEditGroupId] = useState("");
  const [editSignature, setEditSignature] = useState("");
  const [editHashtags, setEditHashtags] = useState("");
  const [editSlots, setEditSlots] = useState("");
  const [editMaxPerDay, setEditMaxPerDay] = useState(5);
  const [editNewToken, setEditNewToken] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Groups Manager Panel
  const [showGroupsPanel, setShowGroupsPanel] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGroupStagger, setNewGroupStagger] = useState(15);
  const [savingGroup, setSavingGroup] = useState(false);

  // OAuth Provider App Panel (DB)
  const [showOAuthConfig, setShowOAuthConfig] = useState(false);
  const [oauthAppId, setOauthAppId] = useState("");
  const [oauthAppSecret, setOauthAppSecret] = useState("");
  const [oauthRedirectUri, setOauthRedirectUri] = useState("");
  const [savingOAuthApp, setSavingOAuthApp] = useState(false);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, listRes, groupRes, appsRes] = await Promise.all([
        apiClient.getSocialAuthStatus().catch(() => null),
        apiClient
          .getSocialAccounts({ includeInactive: true })
          .catch(() => []),
        apiClient.getSocialGroups().catch(() => []),
        apiClient.getSocialProviderApps().catch(() => []),
      ]);
      setAuthStatus(statusRes);
      setAccounts(listRes);
      setGroups(groupRes);
      setProviderApps(appsRes);

      const metaDbApp = appsRes.find((a) => a.platform === "FACEBOOK");
      if (metaDbApp) {
        setOauthAppId(metaDbApp.appId);
        setOauthRedirectUri(metaDbApp.redirectUri ?? "");
      } else if (statusRes?.meta.redirectUri) {
        setOauthRedirectUri(statusRes.meta.redirectUri);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      if (platformFilter !== "ALL" && acc.platform !== platformFilter) {
        return false;
      }
      if (groupFilter === "UNGROUPED" && acc.channelGroupId) {
        return false;
      }
      if (
        groupFilter !== "ALL" &&
        groupFilter !== "UNGROUPED" &&
        acc.channelGroupId !== groupFilter
      ) {
        return false;
      }
      return true;
    });
  }, [accounts, platformFilter, groupFilter]);

  async function handleConnectMetaOAuth() {
    setConnectingOAuth(true);
    try {
      const res = await apiClient.getMetaAuthUrl();
      window.location.href = res.url;
    } catch (error) {
      toast.fromError(error, "Không mở được đăng nhập Meta");
      setConnectingOAuth(false);
    }
  }

  async function handleAddChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!addName.trim() || !addExternalId.trim() || !addToken.trim()) return;

    setSavingAdd(true);
    try {
      await apiClient.connectManualSocialAccount({
        platform: addPlatform,
        displayName: addName.trim(),
        label: addLabel.trim() || null,
        externalAccountId: addExternalId.trim(),
        accessToken: addToken.trim(),
        channelGroupId: addGroupId || null,
        signatureFooter: addSignature.trim() || null,
        defaultHashtags: parseCommaList(addHashtags),
        preferredSlots: parseCommaList(addSlots),
        maxPostsPerDay: Number(addMaxPerDay) || 5,
        metadata:
          addPlatform === "WEBHOOK"
            ? { webhookUrl: addExternalId.trim() }
            : undefined,
      });
      toast.success(`Đã lưu kênh "${addName.trim()}" (${addPlatform}).`);
      setAddName("");
      setAddLabel("");
      setAddExternalId("");
      setAddToken("");
      setAddSignature("");
      setAddHashtags("");
      setShowAddPanel(false);
      await loadData();
    } catch (error) {
      toast.fromError(error, "Thêm kênh thất bại");
    } finally {
      setSavingAdd(false);
    }
  }

  function openEditDrawer(acc: SocialAccountDto) {
    setEditingAccount(acc);
    setEditDisplayName(acc.displayName);
    setEditLabel(acc.label ?? "");
    setEditGroupId(acc.channelGroupId ?? "");
    setEditSignature(acc.signatureFooter ?? "");
    setEditHashtags((acc.defaultHashtags ?? []).join(", "));
    setEditSlots((acc.preferredSlots ?? []).join(", "));
    setEditMaxPerDay(acc.maxPostsPerDay ?? 5);
    setEditNewToken("");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAccount) return;
    setSavingEdit(true);
    try {
      await apiClient.updateSocialAccount(editingAccount.id, {
        displayName: editDisplayName.trim(),
        label: editLabel.trim() || null,
        channelGroupId: editGroupId || null,
        signatureFooter: editSignature.trim() || null,
        defaultHashtags: parseCommaList(editHashtags),
        preferredSlots: parseCommaList(editSlots),
        maxPostsPerDay: Number(editMaxPerDay) || 5,
        ...(editNewToken.trim() ? { accessToken: editNewToken.trim() } : {}),
      });
      toast.success("Đã cập nhật cấu hình kênh.");
      setEditingAccount(null);
      await loadData();
    } catch (error) {
      toast.fromError(error, "Lưu cấu hình kênh thất bại");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(acc: SocialAccountDto) {
    setTogglingId(acc.id);
    try {
      await apiClient.updateSocialAccount(acc.id, { isActive: !acc.isActive });
      setAccounts((prev) =>
        prev.map((item) =>
          item.id === acc.id ? { ...item, isActive: !acc.isActive } : item,
        ),
      );
    } catch (error) {
      toast.fromError(error, "Không thể đổi trạng thái kênh");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleTestAccount(acc: SocialAccountDto) {
    setTestingId(acc.id);
    try {
      const res = await apiClient.testSocialAccount(acc.id);
      if (res.ok) {
        toast.success(`Kênh "${acc.label || acc.displayName}" kết nối tốt.`);
      } else {
        toast.warning(
          `Kênh "${acc.label || acc.displayName}" gặp lỗi: ${res.error || "Unknown"}`,
        );
      }
      await loadData();
    } catch (error) {
      toast.fromError(error, "Kiểm tra kết nối thất bại");
    } finally {
      setTestingId(null);
    }
  }

  async function handleDisconnect(account: SocialAccountDto) {
    if (
      !window.confirm(
        `Ngắt kết nối kênh "${account.label || account.displayName}" (${account.platform})?`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deleteSocialAccount(account.id);
      toast.success(`Đã ngắt kết nối "${account.displayName}".`);
      setAccounts((prev) => prev.filter((a) => a.id !== account.id));
    } catch (error) {
      toast.fromError(error, "Không thể ngắt kết nối");
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setSavingGroup(true);
    try {
      await apiClient.createSocialGroup({
        name: newGroupName.trim(),
        description: newGroupDesc.trim() || null,
        staggerMinutes: Number(newGroupStagger) || 0,
      });
      toast.success(`Đã tạo nhóm kênh "${newGroupName.trim()}".`);
      setNewGroupName("");
      setNewGroupDesc("");
      setNewGroupStagger(15);
      await loadData();
    } catch (error) {
      toast.fromError(error, "Tạo nhóm kênh thất bại");
    } finally {
      setSavingGroup(false);
    }
  }

  async function handleDeleteGroup(group: SocialChannelGroupDto) {
    if (
      !window.confirm(
        `Xóa nhóm kênh "${group.name}"? Các kênh bên trong sẽ giữ nguyên và chuyển về chưa phân nhóm.`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deleteSocialGroup(group.id);
      toast.success(`Đã xóa nhóm "${group.name}".`);
      await loadData();
    } catch (error) {
      toast.fromError(error, "Không thể xóa nhóm kênh");
    }
  }

  async function handleSaveOAuthApp(e: React.FormEvent) {
    e.preventDefault();
    if (!oauthAppId.trim()) return;
    setSavingOAuthApp(true);
    try {
      await apiClient.upsertSocialProviderApp({
        platform: "FACEBOOK",
        appId: oauthAppId.trim(),
        ...(oauthAppSecret.trim() ? { appSecret: oauthAppSecret.trim() } : {}),
        redirectUri: oauthRedirectUri.trim() || null,
        scopeOwner: "system",
      });
      toast.success("Đã lưu cấu hình Meta OAuth App vào Database (AES-256-GCM).");
      setOauthAppSecret("");
      await loadData();
    } catch (error) {
      toast.fromError(error, "Lưu cấu hình Meta OAuth App thất bại");
    } finally {
      setSavingOAuthApp(false);
    }
  }

  const externalIdMeta = useMemo(() => {
    switch (addPlatform) {
      case "FACEBOOK":
        return {
          idLabel: "Facebook Page ID",
          idPlaceholder: "VD: 102938475610293",
          tokenLabel: "Page Access Token",
          tokenPlaceholder: "EAA...",
        };
      case "INSTAGRAM":
        return {
          idLabel: "Instagram Business Account ID",
          idPlaceholder: "VD: 17841400000000000",
          tokenLabel: "Access Token",
          tokenPlaceholder: "EAA...",
        };
      case "TELEGRAM":
        return {
          idLabel: "Telegram Chat ID hoặc @ChannelUsername",
          idPlaceholder: "VD: @pengu_truyen hoặc -1001234567890",
          tokenLabel: "Telegram Bot Token (từ @BotFather)",
          tokenPlaceholder: "123456:ABC-DEF...",
        };
      case "WEBHOOK":
        return {
          idLabel: "Webhook Endpoint URL (n8n / Make / Zalo OA)",
          idPlaceholder: "https://n8n.yourdomain.com/webhook/pengu",
          tokenLabel: "Webhook Signing Secret (HMAC-SHA256)",
          tokenPlaceholder: "Chuỗi bí mật tự đặt tối thiểu 8 ký tự",
        };
      case "TIKTOK":
        return {
          idLabel: "TikTok Open ID",
          idPlaceholder: "VD: _000abc...",
          tokenLabel: "TikTok User Access Token",
          tokenPlaceholder: "act.xxx...",
        };
    }
  }, [addPlatform]);

  return (
    <div className="space-y-6">
      {/* ── KHỐI A: HEADER + THÊM KÊNH + NHÓM KÊNH ── */}
      <section className="sc-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <EyebrowLabel index="MULTI-TENANT CHANNELS">
              QUẢN LÝ ĐA KÊNH XUẤT BẢN (LƯU TRONG DATABASE)
            </EyebrowLabel>
            <h2 className="mt-1 text-[22px] font-bold tracking-[-0.045em] text-ink">
              Kho Kênh &amp; Nhóm Xuất Bản
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Lưu không giới hạn nhiều Facebook Page, Instagram, Telegram Channel, TikTok và Custom Webhook (n8n/Make/Zalo). Mỗi kênh có chữ ký, hashtag, khung giờ vàng và giới hạn bài/ngày độc lập.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <StudioButton
              disabled={connectingOAuth || !authStatus?.meta.configured}
              onClick={() => void handleConnectMetaOAuth()}
            >
              {connectingOAuth
                ? "Đang chuyển hướng..."
                : "Kết nối Meta OAuth 1 chạm"}
            </StudioButton>
            <StudioButton
              variant="secondary"
              onClick={() => {
                setShowAddPanel((v) => !v);
                setShowGroupsPanel(false);
              }}
            >
              {showAddPanel ? "Đóng thêm kênh" : "+ Thêm kênh mới"}
            </StudioButton>
            <StudioButton
              variant="secondary"
              onClick={() => {
                setShowGroupsPanel((v) => !v);
                setShowAddPanel(false);
              }}
            >
              {showGroupsPanel
                ? "Đóng Nhóm kênh"
                : `Nhóm kênh (${groups.length})`}
            </StudioButton>
          </div>
        </div>

        {/* Form Thêm kênh mới đa nền tảng */}
        {showAddPanel && (
          <form
            onSubmit={(e) => void handleAddChannel(e)}
            className="mt-5 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <EyebrowLabel index="NEW CHANNEL">
                THÊM KÊNH THỦ CÔNG (TELEGRAM / WEBHOOK / FACEBOOK / INSTAGRAM / TIKTOK)
              </EyebrowLabel>
            </div>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Nền tảng</span>
              <select
                value={addPlatform}
                onChange={(e) =>
                  setAddPlatform(e.target.value as SocialPlatformDto)
                }
                className="min-h-10 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
              >
                <option value="TELEGRAM">
                  TELEGRAM CHANNEL (Chạy thẳng trên localhost, $0)
                </option>
                <option value="WEBHOOK">
                  CUSTOM WEBHOOK (n8n / Make / Zapier / Zalo OA)
                </option>
                <option value="FACEBOOK">FACEBOOK PAGE</option>
                <option value="INSTAGRAM">INSTAGRAM BUSINESS / CREATOR</option>
                <option value="TIKTOK">TIKTOK PHOTO MODE</option>
              </select>
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Nhóm kênh (tùy chọn)</span>
              <select
                value={addGroupId}
                onChange={(e) => setAddGroupId(e.target.value)}
                className="min-h-10 border border-hairline bg-canvas px-3 text-xs text-ink"
              >
                <option value="">-- Chưa phân nhóm --</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Tên hiển thị kênh</span>
              <input
                type="text"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="VD: Pengu Chữa Lành Telegram"
                required
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Nhãn gợi nhớ ngắn (tùy chọn)</span>
              <input
                type="text"
                value={addLabel}
                onChange={(e) => setAddLabel(e.target.value)}
                placeholder="VD: Kênh Chính · Page 1"
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>{externalIdMeta.idLabel}</span>
              <input
                type="text"
                value={addExternalId}
                onChange={(e) => setAddExternalId(e.target.value)}
                placeholder={externalIdMeta.idPlaceholder}
                className="font-mono"
                required
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>{externalIdMeta.tokenLabel}</span>
              <input
                type="password"
                value={addToken}
                onChange={(e) => setAddToken(e.target.value)}
                placeholder={externalIdMeta.tokenPlaceholder}
                className="font-mono"
                required
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Khung giờ vàng (phân tách bằng dấu phẩy, HH:mm)</span>
              <input
                type="text"
                value={addSlots}
                onChange={(e) => setAddSlots(e.target.value)}
                placeholder="08:00, 12:00, 20:00"
                className="font-mono"
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Giới hạn số bài tối đa / ngày</span>
              <input
                type="number"
                min={1}
                max={50}
                value={addMaxPerDay}
                onChange={(e) => setAddMaxPerDay(Number(e.target.value))}
                className="font-mono"
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Hashtag mặc định của kênh (dấu phẩy)</span>
              <input
                type="text"
                value={addHashtags}
                onChange={(e) => setAddHashtags(e.target.value)}
                placeholder="#pengu, #chualanh, #truyentranh"
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Chữ ký tự động nối cuối caption</span>
              <input
                type="text"
                value={addSignature}
                onChange={(e) => setAddSignature(e.target.value)}
                placeholder="VD: Theo dõi Pengu để đọc truyện mới mỗi ngày."
              />
            </label>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <StudioButton
                type="button"
                variant="secondary"
                onClick={() => setShowAddPanel(false)}
              >
                Hủy
              </StudioButton>
              <StudioButton type="submit" disabled={savingAdd}>
                {savingAdd ? "Đang lưu..." : "Lưu kênh vào Database"}
              </StudioButton>
            </div>
          </form>
        )}

        {/* Quản lý Nhóm kênh */}
        {showGroupsPanel && (
          <div className="mt-5 space-y-4 border-t border-hairline pt-4">
            <EyebrowLabel index="CHANNEL GROUPS">
              QUẢN LÝ NHÓM KÊNH (ĐĂNG ĐỒNG LOẠT 1-CLICK)
            </EyebrowLabel>

            <form
              onSubmit={(e) => void handleCreateGroup(e)}
              className="grid gap-3 sm:grid-cols-4"
            >
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Tên nhóm (VD: Cụm Kênh Chữa Lành)"
                required
              />
              <input
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Mô tả ngắn (tùy chọn)"
              />
              <input
                type="number"
                min={0}
                max={1440}
                value={newGroupStagger}
                onChange={(e) => setNewGroupStagger(Number(e.target.value))}
                placeholder="Lệch giờ (phút)"
                className="font-mono"
              />
              <StudioButton type="submit" disabled={savingGroup}>
                {savingGroup ? "Đang tạo..." : "+ Tạo nhóm kênh"}
              </StudioButton>
            </form>

            {groups.length > 0 && (
              <div className="grid gap-2 md:grid-cols-2">
                {groups.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-3 border border-hairline bg-canvas px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{g.name}</div>
                      <div className="font-mono text-[11px] text-ink-secondary">
                        {g.accounts?.length ?? 0} kênh · Lệch giờ{" "}
                        {g.staggerMinutes} phút
                      </div>
                    </div>
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleDeleteGroup(g)}
                    >
                      Xóa
                    </StudioButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── DANH SÁCH KÊNH ĐÃ LƯU ── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 border border-hairline bg-surface p-1">
            {PLATFORM_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setPlatformFilter(tab.value)}
                className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition ${
                  platformFilter === tab.value
                    ? "bg-ink text-canvas"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="min-h-9 border border-hairline bg-canvas px-3 text-xs text-ink"
            >
              <option value="ALL">Tất cả nhóm ({accounts.length})</option>
              <option value="UNGROUPED">Chưa phân nhóm</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  Nhóm: {g.name}
                </option>
              ))}
            </select>

            <StudioButton
              variant="secondary"
              size="sm"
              onClick={() => void loadData()}
            >
              Làm mới
            </StudioButton>
          </div>
        </div>

        {loading ? (
          <div className="sc-panel p-8 text-center font-mono text-xs text-ink-secondary">
            Đang tải danh sách kênh xuất bản...
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="sc-panel p-8 text-center text-sm text-ink-secondary">
            Chưa có kênh nào khớp bộ lọc. Bấm <strong>+ Thêm kênh mới</strong>{" "}
            để kết nối Telegram, Webhook, Facebook hoặc Instagram.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredAccounts.map((acc) => {
              const health = healthPillProps(acc.healthStatus);
              const slots = acc.preferredSlots ?? [];
              return (
                <article
                  key={acc.id}
                  className={`sc-panel flex flex-col justify-between gap-3 p-4 ${
                    acc.isActive ? "" : "opacity-60"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                            {acc.platform}
                          </span>
                          <StatusPill tone={health.tone}>
                            {health.label}
                          </StatusPill>
                          {acc.channelGroup && (
                            <span className="border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                              {acc.channelGroup.name}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 truncate text-sm font-bold text-ink">
                          {acc.label
                            ? `${acc.label} — ${acc.displayName}`
                            : acc.displayName}
                        </h3>
                        <p className="truncate font-mono text-[11px] text-ink-muted">
                          ID: {acc.externalAccountId}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={acc.isActive}
                        disabled={togglingId === acc.id}
                        onClick={() => void handleToggleActive(acc)}
                        className="sc-switch shrink-0"
                        title={acc.isActive ? "Đang bật" : "Đang tắt"}
                      >
                        <span className="sc-switch-thumb" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-ink-secondary">
                      <span>
                        Hôm nay: {acc.postsToday ?? 0}/{acc.maxPostsPerDay ?? 5}{" "}
                        bài
                      </span>
                      {slots.length > 0 && (
                        <span>Giờ vàng: {slots.join(" · ")}</span>
                      )}
                    </div>

                    {acc.lastHealthError && (
                      <p className="border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-[var(--status-danger)]">
                        {acc.lastHealthError}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-3">
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      disabled={testingId === acc.id}
                      onClick={() => void handleTestAccount(acc)}
                    >
                      {testingId === acc.id
                        ? "Đang kiểm tra..."
                        : "Kiểm tra kết nối"}
                    </StudioButton>
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditDrawer(acc)}
                    >
                      Cấu hình
                    </StudioButton>
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleDisconnect(acc)}
                    >
                      Xóa
                    </StudioButton>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ── DRAWER CẤU HÌNH KÊNH ── */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-hairline bg-surface p-5"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-hairline pb-3">
                <div>
                  <EyebrowLabel index={editingAccount.platform}>
                    CẤU HÌNH KÊNH
                  </EyebrowLabel>
                  <h3 className="mt-1 text-lg font-bold text-ink">
                    {editingAccount.displayName}
                  </h3>
                </div>
                <StudioButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditingAccount(null)}
                >
                  Đóng
                </StudioButton>
              </div>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Tên hiển thị</span>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  required
                />
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Nhãn gợi nhớ ngắn</span>
                <input
                  type="text"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  placeholder="VD: Page Chính"
                />
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Nhóm kênh</span>
                <select
                  value={editGroupId}
                  onChange={(e) => setEditGroupId(e.target.value)}
                  className="min-h-10 border border-hairline bg-canvas px-3 text-xs text-ink"
                >
                  <option value="">-- Không thuộc nhóm --</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Khung giờ vàng (HH:mm, cách nhau bằng dấu phẩy)</span>
                <input
                  type="text"
                  value={editSlots}
                  onChange={(e) => setEditSlots(e.target.value)}
                  placeholder="08:00, 12:00, 20:00"
                  className="font-mono"
                />
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Giới hạn số bài tối đa / ngày</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={editMaxPerDay}
                  onChange={(e) => setEditMaxPerDay(Number(e.target.value))}
                  className="font-mono"
                />
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Hashtag riêng của kênh (cách nhau bằng dấu phẩy)</span>
                <input
                  type="text"
                  value={editHashtags}
                  onChange={(e) => setEditHashtags(e.target.value)}
                  placeholder="#pengu, #chualanh"
                />
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Chữ ký cuối bài (tự động nối vào mọi caption)</span>
                <textarea
                  rows={3}
                  value={editSignature}
                  onChange={(e) => setEditSignature(e.target.value)}
                  className="border border-hairline bg-canvas p-2.5 text-xs text-ink"
                />
              </label>

              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Cập nhật Token / Secret mới (bỏ trống nếu giữ nguyên)</span>
                <input
                  type="password"
                  value={editNewToken}
                  onChange={(e) => setEditNewToken(e.target.value)}
                  placeholder="Dán token mới nếu cần xoay vòng..."
                  className="font-mono"
                />
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-hairline pt-4">
              <StudioButton
                type="button"
                variant="secondary"
                onClick={() => setEditingAccount(null)}
              >
                Hủy
              </StudioButton>
              <StudioButton type="submit" disabled={savingEdit}>
                {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </StudioButton>
            </div>
          </form>
        </div>
      )}

      {/* ── KHỐI B: CẤU HÌNH APP OAUTH (LƯU TRONG DB) ── */}
      <section className="sc-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <EyebrowLabel index="OAUTH APP CONFIG">
              CẤU HÌNH META OAUTH APP TRONG DATABASE
            </EyebrowLabel>
            <p className="mt-1 text-xs text-ink-secondary">
              Nguồn hiện tại:{" "}
              <strong className="font-mono text-ink">
                {authStatus?.meta.source ?? "NONE"}
              </strong>
              {authStatus?.meta.appId
                ? ` · App ID: ${authStatus.meta.appId}`
                : " · Chưa cấu hình"}
              {providerApps.length > 0
                ? ` · ${providerApps.length} App trong DB`
                : ""}
            </p>
          </div>
          <StudioButton
            variant="secondary"
            size="sm"
            onClick={() => setShowOAuthConfig((v) => !v)}
          >
            {showOAuthConfig ? "Thu gọn" : "Cấu hình Meta OAuth App"}
          </StudioButton>
        </div>

        {showOAuthConfig && (
          <form
            onSubmit={(e) => void handleSaveOAuthApp(e)}
            className="mt-4 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-3"
          >
            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Meta App ID</span>
              <input
                type="text"
                value={oauthAppId}
                onChange={(e) => setOauthAppId(e.target.value)}
                placeholder="VD: 123456789012345"
                className="font-mono"
                required
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Meta App Secret (mã hóa AES-256-GCM)</span>
              <input
                type="password"
                value={oauthAppSecret}
                onChange={(e) => setOauthAppSecret(e.target.value)}
                placeholder="Nhập mới hoặc bỏ trống nếu giữ nguyên"
                className="font-mono"
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>OAuth Redirect URI</span>
              <input
                type="url"
                value={oauthRedirectUri}
                onChange={(e) => setOauthRedirectUri(e.target.value)}
                placeholder="http://localhost:4000/api/v1/social/auth/meta/callback"
                className="font-mono"
              />
            </label>

            <div className="flex justify-end sm:col-span-3">
              <StudioButton type="submit" disabled={savingOAuthApp}>
                {savingOAuthApp ? "Đang lưu..." : "Lưu Meta OAuth App vào DB"}
              </StudioButton>
            </div>
          </form>
        )}
      </section>

      {/* ── KHỐI C: BẢNG LỊCH & NHẬT KÝ XUẤT BẢN TẬP TRUNG ── */}
      <PublishQueuePanel />
    </div>
  );
}
