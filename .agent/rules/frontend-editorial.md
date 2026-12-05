---
trigger: glob
globs: apps/web/**
description: StoryCanvas AI Darkroom & Archival Print editorial frontend design rules and architecture guidelines
---

# StoryCanvas AI — Frontend Design & Architecture Rules (`apps/web`)

Mọi thay đổi, màn hình mới hoặc tính năng mới trong `apps/web/` **BẮT BUỘC** tuân thủ ngôn ngữ thiết kế **"Darkroom & Archival Print"** đã chốt:

## 1. Bảng màu & Token bắt buộc (từ `src/app/globals.css`)
- **KHÔNG** hardcode màu Tailwind lạnh (`indigo-*`, `violet-*`, `purple-*`, `sky-*`, `fuchsia-*`, `zinc-*`) và **KHÔNG** dùng `bg-gradient-to-*`.
- Luôn dùng semantic token:
  - Bề mặt: `bg-canvas` (`#12100E` Darkroom / `#F5F0E8` Paper), `bg-surface` (`#191614` / `#FCF9F4`), `bg-elevated`.
  - Chữ: `text-ink`, `text-ink-secondary`, `text-ink-muted`.
  - Viền: `border-hairline`, `border-line-strong`.
  - Điểm nhấn duy nhất: `bg-vermilion` (`#EB4526`), `text-vermilion`, `text-vermilion-fg` (`#120D09` mực đậm trên nền vermilion), `bg-vermilion-soft`.
  - Trạng thái: `var(--status-ok)` (xanh sage), `var(--status-warn)` (vàng đất), `var(--status-danger)`.
  - Khung ảnh in: `bg-mat` (`#EDE6DA`).

## 2. Hình khối kiến trúc & Touch Target
- **Góc vuông `0px` (`rounded-none`)** cho mọi `.sc-panel`, nút bấm, ô nhập (`input/textarea/select`), thẻ ảnh và khung `.sc-print-mat`.
- **Chỉ bo tròn (`rounded-full`)** cho: pill trạng thái (`StatusPill`), nút gạt `.sc-switch`, huy hiệu `Mặc định` và nút mũi tên tròn `← / →` khi soi slide.
- **Cấm tuyệt đối `rounded-2xl`**, cấm lồng card trong card, cấm đổ bóng nặng `shadow-lg`/`shadow-xl`.
- **Cấm tuyệt đối vẽ gạch dọc màu trang trí ở cạnh trái card / banner / callout (`border-l-2`, `border-l-4`, `border-left: 2px solid ...`)** — đây là kiểu AI slop rất thô; luôn dùng viền đều 4 cạnh `1px border-hairline` (`.sc-panel`), bố cục thoáng và phân cấp bằng typography sạch sẽ.
- Nút bấm chính, input, select và tab điều hướng giữ chiều cao chạm tối thiểu `44px` (`min-h-11`).

## 3. Typography 3 giọng & Ngôn ngữ
- **Display:** `Be Vietnam Pro` đậm (`sc-display`), luôn kết thúc tiêu đề trang bằng dấu chấm vermilion `<span className="text-vermilion">.</span>`.
- **Subtitle:** `Newsreader` in nghiêng (`sc-serif-italic`).
- **Metadata / Số liệu / Chỉ mục:** `JetBrains Mono` (`font-mono`, `tabular-nums`, đánh số `01`, `02`, `ISSUE 01`, `SCRIPT 01`).
- **0 Emoji trang trí** trên toàn bộ UI (không dùng `✨`, `🚀`, `🎨`, `📋`, `📂`, `⚙`, `⬆`, `📦`, `⚠`...).
- Toàn bộ nhãn hiển thị cho người dùng dùng tiếng Việt tự nhiên, súc tích.

## 4. Tái sử dụng Primitives & Cấu trúc thư mục
- Mọi trang mới nằm trong `src/app/<route>/page.tsx` (không tạo `<main>` riêng vì `layout.tsx` đã bọc sẵn khung `max-w-[1360px]` và footer).
- Luôn ưu tiên dùng primitives từ `@/shared/ui/primitives`:
  - `EditorialHeader`, `EyebrowLabel`, `StatusPill`, `StudioButton`, `PrintMatFrame`, `StudioInput`, `StudioTextarea`, `StudioSelect`.
- Mọi lời gọi API phải đi qua `src/lib/api/*.api.ts` và kiểu dữ liệu khai báo trong `src/types/api.ts`.
- Sau khi sửa frontend, luôn chạy `pnpm --filter @storycanvas/web exec tsc --noEmit` để đảm bảo 0 lỗi TypeScript.
