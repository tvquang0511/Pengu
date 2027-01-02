# Bộ 5 Prompt Chuẩn Figma Make (≤ 1.900 ký tự/prompt) — StoryCanvas AI

Mỗi prompt bên dưới đã được đo chính xác **dưới 1.900 ký tự** (an toàn dưới giới hạn 2.000 ký tự của **Figma Make**), theo ngôn ngữ thiết kế **Darkroom & Archival Print** (thanh thoát, không bóng tím/gradient kiểu AI).

> **Cách dùng:** Dán lần lượt **Prompt 1 → 2 → 3 → 4 → 5** trong **cùng 1 project Figma Make** để cả 6 màn hình đồng bộ màu sắc, typography và điều hướng.

---

## Prompt 1 — Design System, Top Nav & Trang Tổng quan (`/dashboard`)

```text
Build a calm, editorial web app prototype for "StoryCanvas AI" — a Vietnamese studio turning short stories into 1080×1350 B&W sketchy-ink TikTok comic slides.

### Visual Direction (Darkroom & Archival Print — NO AI Slop)
- Default Darkroom theme: warm espresso canvas #12100E, surface #191614, bone ink #F2ECE4, secondary #A89F94, muted #6F675E, 1px hairline borders #2A2521. Include Paper light toggle (#F5F0E8 canvas, #FCF9F4 surface, #171412 ink).
- Single accent: Vermilion #EB4526 (ONLY for primary CTA, active underlines, 5px dots, and the "." after page titles).
- STRICTLY NO purple/indigo, NO gradients, NO heavy shadows, NO emojis, NO rounded-2xl card nesting.
- Fonts: Be Vietnam Pro (bold display), Newsreader italic (subtitle), JetBrains Mono (01..06 indices, uppercase eyebrows, stats).
- All visible labels & sample data MUST be in natural Vietnamese.

### Minimal Top Bar (64px, border-b 1px)
- Left: Bold "SC" + vermilion "."
- Center: "01 Tổng quan", "02 Săn truyện", "03 Kho truyện", "04 Xưởng Comic", "05 Phong cách", "06 Hệ thống" (active has vermilion index + bright text).
- Right: "Paper" toggle + bordered pill with green dot "API READY".

### Screen 01: Tổng quan (/dashboard)
- Header: Eyebrow "• 01 — STUDIO ĐIỀU PHỐI", title "Tổng quan." + italic subtitle "Một nhịp nhìn bao quát xưởng truyện hôm nay." + vermilion CTA "+ Nhập truyện mới".
- 4-col hairline stat strip: "01 Ứng viên chờ duyệt: 18", "02 Truyện sẵn sàng: 9", "03 Đang sản xuất: 3", "04 Sẵn sàng đăng: 7".
- 2-col body (8/4):
  - Left: "Tiếp tục làm việc" — 3 rows with cream print-mat 4:5 B&W comic thumbnail (#EDE6DA), title, ArtStyle mono tag, "10/10 ảnh • 10 slides", buttons "Tiếp tục →" & "Tải ZIP".
  - Right: "Hạ tầng" panel: PostgreSQL (11ms), Redis (0 lỗi), MinIO S3, AI Providers + "Mở Hệ thống →".

Make top nav links interactive.
```

---

## Prompt 2 — Thư viện Comic (`/comics`) & Workspace Bước 1–2 (`/storyboard`, `/artwork`)

```text
In the same StoryCanvas AI Darkroom app (#12100E, #EB4526, 1px hairlines, NO indigo/gradients/emojis), build Comics Library and Workspace Tabs 01–02:

### Screen 04A: Thư viện Comic (/comics)
- Header: "• 04 — XƯỞNG TRUYỆN TRANH", title "Thư viện Comic." + italic subtitle "Từ kịch bản phân cảnh đến bộ slide hoàn chỉnh." + CTA "+ Tạo Comic".
- Filter bar: search + underline tabs ("Tất cả (7)", "Đã Render (4)", "Có ảnh vẽ (2)", "Chưa vẽ (1)").
- 3-col hairline grid ("ISSUE 01..06"): 4:3 B&W thumbnail in cream print mat (#EDE6DA, "10/10 PANELS · 1080×1350"), status pill, title, ArtStyle tag, "Tải nhanh gói ZIP", 4 step links ("01 Kịch bản", "02 Tranh", "03 Slide", "04 Xuất").

### Screen 04B: Comic Workspace Shell (/comics/[id]/*)
- Header: "← Thư viện Comic / Truyện gốc", title + vermilion ".", ArtStyle select, "Ảnh mẫu style · OK", Version select "v1 (10 khung)".
- 4-step underline stepper (2px vermilion active border): "01 Kịch bản", "02 Vẽ tranh", "03 Render & Soi slide", "04 Xuất bản & ZIP".

### Tab 01: Kịch bản khung (/storyboard)
- Toolbar: "Copy Prompt", "+ Version mới", "Lưu", vermilion "Duyệt & Sang Vẽ tranh →".
- Hairline list (#01..#10): mono "#01", camera angle select, left textarea "Lời dẫn tiếng Việt" + counter "72 / 90 KÝ TỰ" (amber > 95), right textarea "Mô tả cảnh" + 3 inputs (Hành động, Biểu cảm, Bối cảnh).

### Tab 02: Nhân vật & Vẽ tranh (/artwork)
- 2-tab Generation Box:
  - Tab 01 "Cầu nối Web AI & Tải hàng loạt": vermilion "Đẩy sang Gemini Extension", "Copy Prompt & Mở Gemini Pro ↗", tool pills (Gemini Pro, Whisk, ImageFX, ChatGPT), dashed batch upload dropzone.
  - Tab 02 "Vẽ tự động qua API": provider select (Auto, Cloudflare, Pollinations, Gemini 2-Anchor) + "Vẽ toàn bộ 10 ảnh".
- 3-col Contact Sheet: cream print-mat square image (click opens Lightbox), provider pill, narration, version thumbs, "Vẽ lại", "Sửa prompt", "Copy Prompt", "Upload".
```

---

## Prompt 3 — Workspace Bước 3–4 (`/render`, `/publish`) & Style Modal

```text
In the same StoryCanvas AI Darkroom app (#12100E, #EB4526, cream print mat #EDE6DA, 1px hairlines, NO indigo/gradients/emojis), build Workspace Tabs 03–04 and the Style Reference Modal:

### Tab 03: Render & Soi slide (/render)
- Toolbar: Eyebrow "• SHARP — GHÉP KHUNG & CHỮ TIẾNG VIỆT", layout dropdown ("TikTok Carousel 1080×1350", "Dọc 2 khung", "Lưới 2×2"), vermilion CTA "Render Comic PNG", secondary "Sang bước Xuất bản →".
- Centered Archival Previewer panel:
  - Header: mono "SLIDE 01 / 10 (Dùng phím ← → để lướt nhanh)" + "Sửa ảnh gốc" + "Tải slide này".
  - Center: circular hairline ← / → arrows flanking a 4:5 (420px) B&W comic slide mounted inside a cream print mat (#EDE6DA) with Vietnamese narration box at top and mono footer "SLIDE #01 · 1080×1350".
  - Bottom: horizontal scrollable strip of 10 slide thumbnails (active has 2px vermilion border + mono badge "01..10").

### Tab 04: Xuất bản & ZIP (/publish)
- Export panel:
  - Eyebrow "• EXPORT — GÓI XUẤT BẢN TIKTOK (10 SLIDES)" + "Đánh dấu Hoàn tất".
  - 1px status bar with green dot "Sẵn sàng đăng TikTok Photo Mode (10 slide 1080×1350)", buttons "Copy Caption TikTok" and vermilion CTA "Tải trọn bộ (10 ảnh + caption.txt).zip".
  - Editable Caption & Hashtags box + "Copy nhanh".
- Archive grid: 4-col grid of all 10 final 4:5 slides in cream print mats, each with mono "slide-01.png" and "Tải PNG" link.

### Style Reference Modal
- Darkroom modal (max-w-md, 1px border): Eyebrow "• ANCHOR 01 — STYLE REFERENCE", vermilion left-border note on IMAGE 1 (Style) + IMAGE 2 (Panel #1), cream print-mat preview of B&W style plate, buttons "Gỡ ảnh mẫu", "Đóng", vermilion "Đổi ảnh mẫu".
```

---

## Prompt 4 — Săn truyện (`/collector`) & Kho truyện (`/stories`, `/stories/[id]`)

```text
In the same StoryCanvas AI Darkroom app (#12100E, #EB4526, 1px hairlines, NO indigo/gradients/emojis), build Collector and Stories:

### Screen 02: Săn truyện (/collector)
- Header: "• 02 — CONTENT COLLECTOR", title "Săn truyện." + italic subtitle "Đãi cát tìm câu chuyện đáng vẽ thành tranh." + toggle "Bộ lọc rác".
- 4-col hairline stats: "TỔNG BÀI: 42", "FULL BÀI: 35", "CHỜ DUYỆT: 18" (amber), "ĐÃ DUYỆT: 14" (green).
- Saved Sources ("• FEEDS — KHO NGUỒN"): vermilion "Quét tất cả nguồn", 3-col RSS cards (VnExpress, Dân Trí, Reddit) with Bật/Tắt pill & "Sửa · Quét · Xóa", inline add-RSS row.
- Quick Collect with underline tabs ("Test RSS", "Link bài viết", "+ Nhập tay").
- 2-col Master-Detail Inbox (5/7, 1px divider):
  - Bar: search, source/status/sort selects, "Lọc nâng cao", bulk select, hint "↑/↓ · A duyệt · R bỏ qua · Del xóa".
  - Left (5): scrollable rows (active has 2px vermilion left border), ★, title, AI score ("86đ"), source + char count + status pill.
  - Right (7): 4-cell AI Score grid (TỔNG 86, HOOK 88, HÌNH ẢNH 84, CẢM XÚC 90), reasoning, mono tags, note input, actions ("Sửa nhanh", "Chấm lại", "Bỏ qua", vermilion "Duyệt", "Xóa"), full-text reader.

### Screen 03A: Kho truyện (/stories)
- Header: "• 03 — PHÒNG BIÊN TẬP", title "Kho truyện." + CTA "+ Nhập truyện mới".
- Search + underline tabs ("Tất cả", "READY", "DRAFT").
- 3-col cards ("SCRIPT 01..06"): title, status pill, summary, footer "ADAPT: COMPLETED · 3 CAST · Mở →".

### Screen 03B: Chi tiết truyện (/stories/[id])
- 2-col (5/7): Left = original story reader. Right Card 1 ("• 01 — CHUYỂN THỂ"): "Copy Prompt", vermilion "Chạy AI Chuyển thể", Hook/Summary/Conflict/Ending + editable Character cards ("CAST 01": Tên, Vai trò, Kiểu tóc, Đặc điểm, Trang phục). Right Card 2 (vermilion left border, "• 02 — KHỞI TẠO COMIC"): title, panel count (10), ArtStyle select, vermilion "Tạo Comic & Sinh Storyboard →".
```

---

## Prompt 5 — Kho phong cách (`/art-styles`) & Hệ thống (`/settings`)

```text
In the same StoryCanvas AI Darkroom app (#12100E, #EB4526, cream mat #EDE6DA, 1px hairlines, NO indigo/gradients/emojis), build the final 2 screens:

### Screen 05: Kho phong cách (/art-styles)
- Header: "• 05 — PHÒNG RỬA ẢNH", title "Kho phong cách." + italic subtitle "Một nét vẽ nhất quán cho cả tập truyện." + vermilion CTA "+ Tạo phong cách mới".
- 3-col gallery grid:
  1. "STYLE 01 · bw-sketchy-ink" — "Đen Trắng Bút Mực Tối Giản", vermilion pill "Mặc định", cream print-mat Style Ref ("IMAGE 1 · STYLE REF"), 3-line mono Base Prompt, tags (`border:clean_thin`, `box:minimal_card`, `ref:READY`).
  2. "STYLE 02 · pastel-slice-of-life" — "Đời Thường Pastel Dịu Nhẹ".
  3. "STYLE 03 · cinematic-webtoon" — "Webtoon Điện Ảnh".
- Footer: "Ảnh mẫu", "Chỉnh sửa" (modal: Name, Slug, Base/Negative Prompt, Visual Rules, Default checkbox), "Đặt mặc định".

### Screen 06: Hệ thống (/settings)
- Header: "• 06 — HẠ TẦNG & CẤU HÌNH STUDIO", title "Hệ thống." + italic subtitle "Mạch vận hành gọn gàng phía sau hậu trường." + "Làm mới".
- 3 underline tabs (2px vermilion active border):
  1. **01 Hạ tầng & Hàng đợi:** 4-col hairline strip (PostgreSQL 11ms OK, Redis 4ms OK, MinIO S3 OK, Uptime 142m OK) + BullMQ Queues (`story-scoring`, `story-adaptation`, `comic-generation`, `image-generation`) showing `wait/active/done/fail` + "Thử lại job lỗi".
  2. **02 AI Providers & Extension:** 2-col status matrix (LLM: Gemini, OpenAI, Fallback; Image: Cloudflare, Pollinations, HuggingFace, Together, Gemini) with Ready/Missing pills + 3-step Chrome Extension card (`chrome://extensions` → Load unpacked `tools/gemini-assistant-extension`) + Web AI Shortcuts list.
  3. **03 Bộ lọc thu thập:** Pre-Filter form (min length, blacklist, include keywords) + vermilion "Lưu cài đặt bộ lọc".
```
