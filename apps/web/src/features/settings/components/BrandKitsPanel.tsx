"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { STORY_DIRECTIONS } from "@/features/comics/config/story-directions";
import type { BrandKitDto } from "@/features/settings/api/settings.api";
import { apiClient, type SocialAccountDto } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

export function BrandKitsPanel() {
  const toast = useToast();
  const [kits, setKits] = useState<BrandKitDto[]>([]);
  const [styles, setStyles] = useState<Array<{ id: string; name: string }>>([]);
  const [accounts, setAccounts] = useState<SocialAccountDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [toneOfVoice, setToneOfVoice] = useState(
    "Ấm áp, đồng cảm, đời thường, sâu sắc nhưng không giáo điều",
  );
  const [targetAudience, setTargetAudience] = useState(
    "Người trẻ 18–30 tuổi tại Việt Nam",
  );
  const [defaultDirection, setDefaultDirection] = useState("SYMBOLIC_ABSTRACT");
  const [defaultArtStyleId, setDefaultArtStyleId] = useState("");
  const [defaultPanelCount, setDefaultPanelCount] = useState(8);
  const [watermarkText, setWatermarkText] = useState("@pengu.truyentranh");
  const [hashtagsText, setHashtagsText] = useState(
    "#pengu #truyentranh #tamsu #chualanh",
  );
  const [defaultFacebookAccountId, setDefaultFacebookAccountId] = useState("");
  const [defaultInstagramAccountId, setDefaultInstagramAccountId] = useState("");
  const [postingNotes, setPostingNotes] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [kitList, styleList, accList] = await Promise.all([
        apiClient.getBrandKits().catch(() => []),
        apiClient.getArtStyles().catch(() => []),
        apiClient.getSocialAccounts().catch(() => []),
      ]);
      setKits(kitList);
      setStyles(styleList);
      setAccounts(accList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const fbAccounts = useMemo(
    () => accounts.filter((a) => a.platform === "FACEBOOK" && a.isActive),
    [accounts],
  );
  const igAccounts = useMemo(
    () => accounts.filter((a) => a.platform === "INSTAGRAM" && a.isActive),
    [accounts],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await apiClient.createBrandKit({
        name: name.trim(),
        tagline: tagline.trim() || null,
        toneOfVoice: toneOfVoice.trim(),
        targetAudience: targetAudience.trim() || null,
        defaultDirection,
        defaultArtStyleId: defaultArtStyleId || null,
        defaultPanelCount,
        watermarkText: watermarkText.trim() || null,
        hashtagBank: hashtagsText,
        defaultFacebookAccountId: defaultFacebookAccountId || null,
        defaultInstagramAccountId: defaultInstagramAccountId || null,
        postingNotes: postingNotes.trim() || null,
        isDefault,
      });
      toast.success(`Đã lưu Brand Kit "${name.trim()}"`);
      setName("");
      setTagline("");
      setPostingNotes("");
      setShowForm(false);
      await loadAll();
    } catch (err) {
      toast.fromError(err, "Tạo Brand Kit thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (kit: BrandKitDto) => {
    try {
      await apiClient.updateBrandKit(kit.id, { isDefault: true });
      toast.success(`Đã đặt "${kit.name}" làm Brand Kit mặc định cho Agent`);
      await loadAll();
    } catch (err) {
      toast.fromError(err, "Đặt mặc định thất bại");
    }
  };

  const handleDelete = async (kit: BrandKitDto) => {
    try {
      await apiClient.deleteBrandKit(kit.id);
      toast.success(`Đã xóa Brand Kit "${kit.name}"`);
      await loadAll();
    } catch (err) {
      toast.fromError(err, "Xóa Brand Kit thất bại");
    }
  };

  return (
    <section className="space-y-5 border border-hairline bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <EyebrowLabel index="BRAND KIT">
            HỒ SƠ KÊNH &amp; KIM CHỈ NAM CHO AGENT
          </EyebrowLabel>
          <h2 className="mt-1 text-lg font-bold text-ink">
            Brand Kit (Giọng văn, Direction &amp; Kênh xuất bản mặc định)
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Định nghĩa bản sắc kênh 1 lần — Smart Caption Generator và Agent
            Harness sẽ tự đọc Brand Kit mặc định thay vì phải cấu hình lặp lại.
          </p>
        </div>
        <StudioButton size="sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Đóng form" : "+ Tạo Brand Kit"}
        </StudioButton>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-3 border border-hairline bg-canvas p-4"
        >
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Tên kênh / Brand Kit
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Pengu Truyện Tranh"
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div className="md:col-span-4">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Watermark / Handle
              </label>
              <input
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="@pengu.truyentranh"
                className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
              />
            </div>
            <div className="md:col-span-3">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Số khung mặc định
              </label>
              <input
                type="number"
                min={4}
                max={16}
                value={defaultPanelCount}
                onChange={(e) => setDefaultPanelCount(Number(e.target.value))}
                className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Giọng văn (Tone of Voice)
              </label>
              <input
                type="text"
                value={toneOfVoice}
                onChange={(e) => setToneOfVoice(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Đối tượng đọc mục tiêu
              </label>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Direction mặc định
              </label>
              <select
                value={defaultDirection}
                onChange={(e) => setDefaultDirection(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              >
                {STORY_DIRECTIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                ArtStyle mặc định
              </label>
              <select
                value={defaultArtStyleId}
                onChange={(e) => setDefaultArtStyleId(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="">Tự chọn theo Direction</option>
                {styles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Facebook Page mặc định
              </label>
              <select
                value={defaultFacebookAccountId}
                onChange={(e) => setDefaultFacebookAccountId(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="">Chưa chọn</option>
                {fbAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Instagram Business mặc định
              </label>
              <select
                value={defaultInstagramAccountId}
                onChange={(e) => setDefaultInstagramAccountId(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="">Chưa chọn</option>
                {igAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Kho Hashtag mặc định (cách nhau bằng dấu cách hoặc dấu phẩy)
            </label>
            <input
              type="text"
              value={hashtagsText}
              onChange={(e) => setHashtagsText(e.target.value)}
              className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Quy tắc biên tập cho Agent (tùy chọn)
            </label>
            <textarea
              rows={2}
              value={postingNotes}
              onChange={(e) => setPostingNotes(e.target.value)}
              placeholder="VD: Ưu tiên truyện gia đình, tình yêu nhẹ nhàng; tránh chủ đề tiêu cực nặng nề..."
              className="w-full border border-hairline bg-surface p-2.5 text-xs text-ink"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="accent-vermilion"
              />
              Đặt làm Brand Kit mặc định
            </label>
            <StudioButton type="submit" size="sm" disabled={saving || !name.trim()}>
              {saving ? "Đang lưu..." : "Lưu Brand Kit"}
            </StudioButton>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-24 animate-pulse border border-hairline bg-canvas" />
      ) : kits.length === 0 ? (
        <div className="border border-hairline bg-canvas/60 px-5 py-6 text-center text-xs text-ink-secondary">
          Chưa có Brand Kit nào — hệ thống đang dùng hồ sơ mặc định (Virtual
          Default). Bấm <strong>+ Tạo Brand Kit</strong> để định nghĩa bản sắc
          kênh của bạn.
        </div>
      ) : (
        <div className="divide-y divide-hairline border border-hairline bg-canvas/40">
          {kits.map((kit) => (
            <div
              key={kit.id}
              className="flex flex-wrap items-start justify-between gap-4 bg-surface p-4"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm font-bold text-ink">
                    {kit.name}
                  </strong>
                  {kit.isDefault && (
                    <span className="border border-vermilion/50 bg-vermilion-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-vermilion">
                      MẶC ĐỊNH
                    </span>
                  )}
                  <span className="border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                    {kit.defaultDirection} · {kit.defaultPanelCount} khung
                  </span>
                </div>
                <p className="text-xs text-ink-secondary">
                  Giọng văn: {kit.toneOfVoice}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-ink-muted">
                  {kit.defaultArtStyleName && (
                    <span>Style: {kit.defaultArtStyleName}</span>
                  )}
                  {kit.watermarkText && <span>Watermark: {kit.watermarkText}</span>}
                  {kit.defaultFacebookAccountName && (
                    <span>FB: {kit.defaultFacebookAccountName}</span>
                  )}
                  {kit.defaultInstagramAccountName && (
                    <span>IG: {kit.defaultInstagramAccountName}</span>
                  )}
                </div>
                {kit.hashtagBank.length > 0 && (
                  <p className="font-mono text-[11px] text-ink-secondary">
                    {kit.hashtagBank.join(" ")}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {!kit.isDefault && (
                  <button
                    type="button"
                    onClick={() => void handleSetDefault(kit)}
                    className="inline-flex h-8 items-center border border-hairline px-2.5 font-mono text-[11px] text-ink-secondary hover:border-vermilion hover:text-vermilion"
                  >
                    Mặc định
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(kit)}
                  className="inline-flex h-8 items-center border border-hairline px-2.5 font-mono text-[11px] text-ink-secondary hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
