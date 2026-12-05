"use client";

import Link from "next/link";
import { useState } from "react";
import {
  EditorialHeader,
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";

type GuideTab = "workflow" | "extension" | "tips";

const TABS: Array<{ id: GuideTab; code: string; label: string }> = [
  { id: "workflow", code: "01", label: "Quy trình sử dụng" },
  { id: "extension", code: "02", label: "Tải & dùng Extension" },
  { id: "tips", code: "03", label: "Mẹo vẽ đẹp & Phím tắt" },
];

const WORKFLOW_STEPS = [
  {
    code: "01",
    screen: "SĂN TRUYỆN (/collector)",
    title: "Thu thập & chấm điểm câu chuyện",
    summary:
      "Quét tự động từ nguồn RSS đã lưu, dán link bài báo lẻ hoặc nhập tay câu chuyện từ Facebook / Threads. AI sẽ tự bóc toàn văn và chấm điểm Hook, Cảm xúc, Hình ảnh.",
    bullets: [
      "Bấm Quét tất cả nguồn để lấy bài mới và tự động loại bài trùng.",
      "Dùng phím mũi tên ↑ / ↓ để lướt danh sách, bấm A để duyệt nhanh hoặc R để bỏ qua.",
      "Bật nút Bộ lọc rác trên góc phải nếu muốn cấu hình độ dài tối thiểu và từ khóa cấm.",
    ],
    ctaLabel: "Mở Săn truyện →",
    ctaHref: "/collector",
  },
  {
    code: "02",
    screen: "KHO TRUYỆN (/stories)",
    title: "Biên tập kịch bản & hồ sơ nhân vật",
    summary:
      "Các bài đã duyệt sẽ nằm trong Kho truyện. Tại đây bạn chạy AI chuyển thể để tách câu mở đầu (Hook), xung đột chính, kết truyện và danh sách nhân vật.",
    bullets: [
      "Chỉnh sửa trực tiếp tên, vai trò, kiểu tóc, đặc điểm và trang phục nhân vật ngay trên trang chi tiết.",
      "Chọn số khung tranh (khuyến nghị 8–12 khung cho TikTok Photo Mode) và chọn Phong cách vẽ.",
      "Bấm Tạo Comic & Sinh Storyboard để hệ thống tự chia kịch bản thành từng khung.",
    ],
    ctaLabel: "Mở Kho truyện →",
    ctaHref: "/stories",
  },
  {
    code: "03",
    screen: "XƯỞNG COMIC — BƯỚC 1 & 2 (/comics)",
    title: "Chỉnh lời dẫn & vẽ tranh phân cảnh",
    summary:
      "Rà soát lời dẫn tiếng Việt ở bước Kịch bản, sau đó chuyển sang bước Vẽ tranh để sinh ảnh không chữ bằng Extension (0đ) hoặc API tự động.",
    bullets: [
      "Giữ lời dẫn mỗi khung dưới 90 ký tự để hộp chữ trên slide 4:5 thoáng và dễ đọc.",
      "Trong mục Vẽ tranh, bạn có 2 cách: dùng Extension chạy trên Gemini Pro / ChatGPT (0đ) hoặc chọn API Provider tự động.",
      "Bấm vào bất kỳ tấm ảnh nào để mở Lightbox soi chi tiết, hoặc bấm Tải ảnh lên để thay riêng 1 khung.",
    ],
    ctaLabel: "Mở Xưởng Comic →",
    ctaHref: "/comics",
  },
  {
    code: "04",
    screen: "XƯỞNG COMIC — BƯỚC 3 & 4 (/render, /publish)",
    title: "Render PNG 1080×1350 & tải gói ZIP đăng TikTok",
    summary:
      "Hệ thống dùng Sharp ghép ảnh thô với khung viền và lời dẫn tiếng Việt thành bộ slide chuẩn 4:5 trong ~2 giây, sau đó đóng gói ZIP kèm sẵn Caption & Hashtags.",
    bullets: [
      "Ở bước Render, chọn bố cục TikTok Carousel (1080×1350) rồi bấm Render Comic PNG.",
      "Dùng phím ← / → để lướt xem toàn bộ bộ slide như trải nghiệm vuốt thật trên điện thoại.",
      "Sang bước Xuất bản, bấm Copy Caption TikTok và tải trọn bộ .zip về đăng ngay.",
    ],
    ctaLabel: "Xem Kho phong cách →",
    ctaHref: "/art-styles",
  },
];

const EXTENSION_INSTALL_STEPS = [
  {
    step: "01",
    title: "Tải & giải nén gói Extension",
    detail:
      "Bấm nút Tải Extension (.zip) ở phía trên, sau đó giải nén ra một thư mục cố định trên máy (ví dụ: D:\\storycanvas-extension) và không xóa thư mục này sau khi cài.",
  },
  {
    step: "02",
    title: "Mở trang quản lý tiện ích Chrome",
    detail:
      "Mở trình duyệt Google Chrome (hoặc Edge / Brave), nhập địa chỉ chrome://extensions lên thanh URL rồi nhấn Enter.",
  },
  {
    step: "03",
    title: "Bật Developer mode",
    detail:
      "Gạt bật công tắc Developer mode (Chế độ dành cho nhà phát triển) ở góc trên bên phải màn hình.",
  },
  {
    step: "04",
    title: "Nạp thư mục vừa giải nén",
    detail:
      "Bấm nút Load unpacked (Tải tiện ích đã giải nén) ở góc trên bên trái, rồi chọn thư mục chứa file manifest.json vừa giải nén ở Bước 01.",
  },
];

const EXTENSION_USAGE_STEPS = [
  {
    step: "01",
    title: "Đăng nhập sẵn Gemini Pro hoặc ChatGPT trên Chrome",
    detail:
      "Mở sẵn gemini.google.com hoặc chatgpt.com bằng chính tài khoản Google / OpenAI của bạn (extension chạy trên phiên thật nên không bị chặn bảo mật).",
  },
  {
    step: "02",
    title: "Chọn công cụ & đẩy gói khung từ StoryCanvas",
    detail:
      "Vào Xưởng Comic → bước 02 Vẽ tranh → chọn pill Gemini Pro hoặc ChatGPT → bấm nút Đẩy sang Extension.",
  },
  {
    step: "03",
    title: "Mở cuộc chat mới & bấm Bắt đầu vẽ",
    detail:
      "Extension tự chuyển sang tab AI và hiện bảng nổi Darkroom góc dưới phải. Mở 1 cuộc chat mới (có thể đính kèm 1 ảnh Style Reference để khóa nét vẽ) rồi bấm Bắt đầu vẽ.",
  },
  {
    step: "04",
    title: "Tự động lưu ảnh về StoryCanvas",
    detail:
      "Extension tự điền prompt từng khung (nghỉ tự nhiên 6–10 giây giữa các khung), chờ vẽ xong và đẩy thẳng ảnh PNG về StoryCanvas. Bạn chỉ cần quay lại tab StoryCanvas bấm Render.",
  },
];

const TROUBLESHOOTING = [
  {
    issue: "Không thấy bảng nổi SC. ở góc dưới phải trang Gemini / ChatGPT",
    fix: "Vào chrome://extensions kiểm tra StoryCanvas Web AI Assistant đã bật chưa, sau đó nhấn F5 tải lại tab Gemini / ChatGPT.",
  },
  {
    issue: "AI trả lời bằng chữ thay vì vẽ ảnh ở một khung nào đó",
    fix: "Extension sẽ tự dừng an toàn sau 90 giây. Bạn chỉ cần chọn lại đúng khung đó trong ô Bắt đầu từ khung và bấm nút 1 khung để vẽ lại.",
  },
  {
    issue: "Hết lượt vẽ trên Gemini Pro giữa chừng",
    fix: "Đổi sang tab ChatGPT (đã đăng nhập), bấm Dán JSON trên bảng nổi (hoặc đẩy lại từ StoryCanvas với pill ChatGPT), chọn khung đang dở và bấm Bắt đầu vẽ tiếp.",
  },
  {
    issue: "Bấm Đẩy sang Extension nhưng trình duyệt không tự mở tab AI",
    fix: "Gói JSON đã tự động copy vào clipboard. Mở tab gemini.google.com hoặc chatgpt.com, bấm nút SC. góc dưới phải → bấm Dán JSON.",
  },
];

const SHORTCUTS = [
  { scope: "Săn truyện", keys: "↑ / ↓", desc: "Chuyển lên / xuống bài trong hộp thư" },
  { scope: "Săn truyện", keys: "A", desc: "Duyệt bài đang xem & đưa vào Kho truyện" },
  { scope: "Săn truyện", keys: "R", desc: "Bỏ qua (loại) bài đang xem" },
  { scope: "Săn truyện", keys: "Delete", desc: "Xóa vĩnh viễn bài đang xem" },
  { scope: "Render & Soi slide", keys: "← / →", desc: "Lướt nhanh slide trước / slide sau" },
  { scope: "Vẽ tranh (Lightbox)", keys: "ESC", desc: "Đóng cửa sổ phóng to ảnh" },
];

export default function GuidePage() {
  const [activeTab, setActiveTab] = useState<GuideTab>("workflow");

  return (
    <div>
      <EditorialHeader
        eyebrow="SỔ TAY VẬN HÀNH STUDIO"
        eyebrowIndex="07"
        title="Hướng dẫn"
        serifSubtitle="Từ một mẩu chuyện ngắn đến bộ slide 1080×1350 sẵn sàng đăng."
        actions={
          <a
            href="/downloads/storycanvas-web-ai-extension.zip"
            download="storycanvas-web-ai-extension.zip"
          >
            <StudioButton variant="primary">
              Tải Extension (.zip) ↓
            </StudioButton>
          </a>
        }
      />

      {/* Editorial Underline Tabs */}
      <div
        aria-label="Mục hướng dẫn"
        className="mb-6 flex flex-wrap gap-x-6 border-b border-hairline"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 transition ${
                active
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              <span
                className={`font-mono text-xs ${
                  active ? "text-vermilion" : "text-ink-secondary"
                }`}
              >
                {tab.code}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 01: WORKFLOW */}
      {activeTab === "workflow" && (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            {WORKFLOW_STEPS.map((item) => (
              <article
                key={item.code}
                className="sc-panel flex flex-col justify-between p-5"
              >
                <div>
                  <EyebrowLabel index={item.code}>{item.screen}</EyebrowLabel>
                  <h2 className="mt-2.5">{item.title}</h2>
                  <p className="mt-2 text-ink-secondary">{item.summary}</p>

                  <ul className="mt-4 grid gap-2 border-t border-hairline pt-4 text-ink">
                    {item.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-xs text-vermilion">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-ink-secondary">{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 border-t border-hairline pt-4">
                  <Link href={item.ctaHref}>
                    <StudioButton variant="secondary">
                      {item.ctaLabel}
                    </StudioButton>
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <section className="sc-panel flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <EyebrowLabel index="NEXT">VẼ ẢNH 0Đ BẰNG CHROME EXTENSION</EyebrowLabel>
              <p className="mt-1.5 text-ink-secondary">
                Muốn vẽ cả bộ 10–12 khung liên tục trên Gemini Pro hoặc ChatGPT
                mà không tốn phí API? Xem hướng dẫn tải và cài đặt ở mục tiếp
                theo.
              </p>
            </div>
            <StudioButton onClick={() => setActiveTab("extension")}>
              Xem hướng dẫn Extension →
            </StudioButton>
          </section>
        </div>
      )}

      {/* TAB 02: EXTENSION DOWNLOAD & USAGE */}
      {activeTab === "extension" && (
        <div className="space-y-7">
          {/* Download Banner */}
          <section className="sc-panel flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <EyebrowLabel index="DOWNLOAD">
                  STORYCANVAS WEB AI ASSISTANT
                </EyebrowLabel>
                <StatusPill tone="ok">v1.2.0 · GEMINI PRO + CHATGPT</StatusPill>
              </div>
              <h2 className="mt-2">Tải tiện ích Chrome chính thức</h2>
              <p className="mt-1.5 text-ink-secondary">
                Cài 1 lần duy nhất — dùng được cho cả{" "}
                <strong className="text-ink">Google Gemini Pro</strong> và{" "}
                <strong className="text-ink">ChatGPT</strong>. Chạy trực tiếp
                trên trình duyệt đã đăng nhập của bạn, tự điền prompt và tự đẩy
                ảnh về StoryCanvas.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href="/downloads/storycanvas-web-ai-extension.zip"
                download="storycanvas-web-ai-extension.zip"
              >
                <StudioButton variant="primary">
                  Tải gói Extension (.zip) ↓
                </StudioButton>
              </a>
            </div>
          </section>

          {/* 4-Step Installation */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2>Phần A — Cài đặt lên trình duyệt (1 phút)</h2>
              <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
                CHROME / EDGE / BRAVE
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {EXTENSION_INSTALL_STEPS.map((s) => (
                <article key={s.step} className="sc-panel p-4">
                  <span className="font-mono text-xs text-vermilion">
                    BƯỚC {s.step}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-ink">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-ink-secondary">{s.detail}</p>
                </article>
              ))}
            </div>
          </section>

          {/* 4-Step Usage */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2>Phần B — Cách chạy vẽ tự động từng khung</h2>
              <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
                NGHỈ TỰ NHIÊN 6–10S / KHUNG
              </span>
            </div>

            <div className="sc-panel divide-y divide-hairline">
              {EXTENSION_USAGE_STEPS.map((s) => (
                <div
                  key={s.step}
                  className="grid gap-2 p-4 sm:grid-cols-[90px_1fr] sm:items-start sm:p-5"
                >
                  <span className="font-mono text-sm font-semibold text-vermilion">
                    BƯỚC {s.step}
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-ink">{s.title}</h3>
                    <p className="mt-1 text-ink-secondary">{s.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Troubleshooting */}
          <section>
            <div className="mb-3">
              <h2>Xử lý nhanh các tình huống thường gặp</h2>
            </div>

            <div className="sc-panel divide-y divide-hairline">
              {TROUBLESHOOTING.map((row, idx) => (
                <div key={idx} className="grid gap-2 p-4 sm:grid-cols-2 sm:gap-6">
                  <div className="font-semibold text-ink">{row.issue}</div>
                  <div className="text-ink-secondary">{row.fix}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 03: TIPS & SHORTCUTS */}
      {activeTab === "tips" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Pro Tips */}
          <section className="space-y-4 lg:col-span-7">
            <h2>Mẹo để bộ truyện đồng nhất &amp; ít phải vẽ lại</h2>
            <div className="sc-panel divide-y divide-hairline">
              <div className="p-5">
                <EyebrowLabel index="01">KHÓA NÉT VẼ 2-ANCHOR</EyebrowLabel>
                <p className="mt-2 text-ink-secondary">
                  Vào mục <strong className="text-ink">05 Phong cách</strong> và
                  tải lên 1 tấm ảnh mẫu đẹp nhất làm{" "}
                  <span className="font-mono text-ink">Style Reference</span>.
                  Khi vẽ, hệ thống tự đính kèm ảnh mẫu (IMAGE 1) cùng Khung #01
                  (IMAGE 2) để giữ đồng nhất cả nét bút lẫn gương mặt nhân vật.
                </p>
              </div>
              <div className="p-5">
                <EyebrowLabel index="02">LỜI DẪN DƯỚI 90 KÝ TỰ</EyebrowLabel>
                <p className="mt-2 text-ink-secondary">
                  Trên tỷ lệ 4:5 (1080×1350) của TikTok Photo Mode, lời dẫn dài
                  từ 55–85 ký tự sẽ chiếm khoảng 2 dòng gọn gàng phía trên, chừa
                  tối đa không gian cho tranh minh họa bên dưới.
                </p>
              </div>
              <div className="p-5">
                <EyebrowLabel index="03">
                  CHỌN NHANH WEB AI HAY API
                </EyebrowLabel>
                <p className="mt-2 text-ink-secondary">
                  Dùng <strong className="text-ink">Chrome Extension</strong>{" "}
                  (Gemini Pro / ChatGPT) khi muốn chất lượng cao nhất với chi
                  phí 0đ và giữ nhân vật xuyên suốt trong 1 cuộc chat. Dùng{" "}
                  <strong className="text-ink">API tự động</strong> khi muốn xếp
                  hàng vẽ nền nhanh qua Cloudflare / Pollinations / Gemini API.
                </p>
              </div>
            </div>
          </section>

          {/* Right: Keyboard Shortcuts */}
          <aside className="space-y-4 lg:col-span-5">
            <h2>Bảng phím tắt nhanh</h2>
            <div className="sc-panel divide-y divide-hairline">
              {SHORTCUTS.map((sc, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-ink-secondary">
                      {sc.scope}
                    </div>
                    <div className="mt-0.5 text-ink">{sc.desc}</div>
                  </div>
                  <kbd className="sc-tag shrink-0 font-semibold text-ink">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
