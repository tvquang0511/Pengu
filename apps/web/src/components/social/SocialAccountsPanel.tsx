"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type SocialAccountDto } from "@/lib/api";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";

export function SocialAccountsPanel() {
  const toast = useToast();
  const [accounts, setAccounts] = useState<SocialAccountDto[]>([]);
  const [metaStatus, setMetaStatus] = useState<{
    configured: boolean;
    redirectUri: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectingOAuth, setConnectingOAuth] = useState(false);

  const [showManual, setShowManual] = useState(false);
  const [manualPlatform, setManualPlatform] = useState<
    "FACEBOOK" | "INSTAGRAM"
  >("FACEBOOK");
  const [manualName, setManualName] = useState("");
  const [manualExternalId, setManualExternalId] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [savingManual, setSavingManual] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, listRes] = await Promise.all([
        apiClient.getSocialAuthStatus().catch(() => null),
        apiClient.getSocialAccounts().catch(() => []),
      ]);
      setMetaStatus(statusRes?.meta ?? null);
      setAccounts(listRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  async function handleConnectManual(e: React.FormEvent) {
    e.preventDefault();
    if (!manualName.trim() || !manualExternalId.trim() || !manualToken.trim()) {
      return;
    }
    setSavingManual(true);
    try {
      await apiClient.connectManualSocialAccount({
        platform: manualPlatform,
        displayName: manualName.trim(),
        externalAccountId: manualExternalId.trim(),
        accessToken: manualToken.trim(),
      });
      toast.success(`Đã kết nối kênh "${manualName.trim()}".`);
      setManualName("");
      setManualExternalId("");
      setManualToken("");
      setShowManual(false);
      await loadData();
    } catch (error) {
      toast.fromError(error, "Kết nối thủ công thất bại");
    } finally {
      setSavingManual(false);
    }
  }

  async function handleDisconnect(account: SocialAccountDto) {
    if (
      !window.confirm(
        `Ngắt kết nối kênh "${account.displayName}" (${account.platform})?`,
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

  return (
    <div className="space-y-6">
      <section className="sc-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <EyebrowLabel index="META GRAPH API">
              FACEBOOK PAGE &amp; INSTAGRAM CAROUSEL
            </EyebrowLabel>
            <h2 className="mt-1 text-[22px] font-bold tracking-[-0.045em] text-ink">
              Kết nối kênh đăng tự động
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Một lần đăng nhập Meta OAuth sẽ tự nhận toàn bộ Facebook Page bạn quản lý và tài khoản Instagram Creator/Business đã liên kết. Access Token được mã hóa AES-256-GCM trước khi lưu.
            </p>
            {metaStatus?.redirectUri && (
              <p className="mt-2 font-mono text-[11px] text-ink-muted">
                OAuth Redirect URI: {metaStatus.redirectUri}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <StudioButton
              disabled={connectingOAuth || !metaStatus?.configured}
              onClick={() => void handleConnectMetaOAuth()}
            >
              {connectingOAuth
                ? "Đang chuyển hướng..."
                : "Kết nối Facebook & Instagram"}
            </StudioButton>
            <StudioButton
              variant="secondary"
              onClick={() => setShowManual((v) => !v)}
            >
              {showManual ? "Đóng nhập tay" : "Dán Token thủ công"}
            </StudioButton>
          </div>
        </div>

        {metaStatus && !metaStatus.configured && (
          <div className="mt-4 border border-hairline bg-canvas p-3 text-xs text-ink-secondary">
            Chưa phát hiện <code className="font-mono text-ink">META_APP_ID</code>{" "}
            / <code className="font-mono text-ink">META_APP_SECRET</code> trên
            backend. Bạn có thể cấu hình 2 biến này trên Render để dùng OAuth 1
            chạm, hoặc bấm <strong>Dán Token thủ công</strong> để test nhanh bằng
            Page Access Token từ Meta Graph API Explorer.
          </div>
        )}

        {showManual && (
          <form
            onSubmit={(e) => void handleConnectManual(e)}
            className="mt-4 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-2"
          >
            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Nền tảng</span>
              <select
                value={manualPlatform}
                onChange={(e) =>
                  setManualPlatform(
                    e.target.value as "FACEBOOK" | "INSTAGRAM",
                  )
                }
                className="min-h-11 border border-hairline bg-canvas px-3 font-mono text-sm text-ink"
              >
                <option value="FACEBOOK">FACEBOOK PAGE</option>
                <option value="INSTAGRAM">INSTAGRAM BUSINESS / CREATOR</option>
              </select>
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Tên hiển thị</span>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="VD: Pengu Truyện Tranh"
                required
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>
                {manualPlatform === "FACEBOOK"
                  ? "Facebook Page ID"
                  : "Instagram Business Account ID"}
              </span>
              <input
                type="text"
                value={manualExternalId}
                onChange={(e) => setManualExternalId(e.target.value)}
                placeholder="VD: 102938475610293"
                className="font-mono"
                required
              />
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Page Access Token</span>
              <input
                type="password"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="EAA..."
                className="font-mono"
                required
              />
            </label>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <StudioButton
                type="button"
                variant="secondary"
                onClick={() => setShowManual(false)}
              >
                Hủy
              </StudioButton>
              <StudioButton type="submit" disabled={savingManual}>
                {savingManual ? "Đang lưu..." : "Lưu kênh kết nối"}
              </StudioButton>
            </div>
          </form>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <EyebrowLabel index="CONNECTED">KÊNH ĐÃ LIÊN KẾT</EyebrowLabel>
            <h2 className="mt-1 text-[20px] font-bold tracking-[-0.04em] text-ink">
              Danh sách kênh ({accounts.length})
            </h2>
          </div>
          <StudioButton variant="secondary" onClick={() => void loadData()}>
            Làm mới
          </StudioButton>
        </div>

        {loading ? (
          <div className="sc-panel p-8 text-center font-mono text-xs text-ink-secondary">
            Đang tải danh sách kênh mạng xã hội...
          </div>
        ) : accounts.length === 0 ? (
          <div className="sc-panel p-8 text-center text-sm text-ink-secondary">
            Chưa có kênh Facebook hoặc Instagram nào được kết nối.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {accounts.map((acc) => (
              <article
                key={acc.id}
                className="sc-panel flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone="ok">{acc.platform}</StatusPill>
                    <strong className="truncate text-sm text-ink">
                      {acc.displayName}
                    </strong>
                  </div>
                  <p className="mt-1 font-mono text-xs text-ink-secondary">
                    ID: {acc.externalAccountId}
                  </p>
                </div>
                <StudioButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleDisconnect(acc)}
                >
                  Ngắt kết nối
                </StudioButton>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
