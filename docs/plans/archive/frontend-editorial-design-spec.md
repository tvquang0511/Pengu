# Đặc Tả Thiết Kế & Hướng Dẫn Triển Khai Frontend v1.0 ("Darkroom & Archival Print" — Dành Cho Neon)

> **Mục tiêu cốt lõi:**
> Xây dựng & chuốt lại toàn bộ **6 phân hệ màn hình** của `apps/web` theo phong cách **Editorial Darkroom / Archival Contact Sheet** thanh thoát, tinh tế như tạp chí thiết kế & phòng rửa ảnh thủ công — **tuyệt đối loại bỏ cảm giác "giao diện do AI/Gemini tự sinh"** (không tím indigo/violet, không gradient loè loẹt, không rải emoji khắp nơi, không nhồi thẻ `rounded-2xl` chồng chéo).

---

## 1. Triết Lý Thị Giác: "Darkroom & Archival Contact Sheet"

Sản phẩm chính của **StoryCanvas** là những khung truyện tranh **đen trắng nét bút mực trên giấy trắng (`1080×1350`)**. Vì vậy giao diện của xưởng sản xuất đóng vai trò như **bàn xem phim âm bản / tờ in thử (contact sheet) trong phòng tối**:
- **Nền ấm sâu (`#12100E`)** làm nổi bật tuyệt đối các trang giấy truyện tranh trắng mà không gây chói mắt.
- **Một điểm nhấn màu duy nhất — Đỏ Chu Sa / Vermilion (`#EB4526`)** (như con dấu triện đỏ trên bản thảo hoặc chấm đèn đỏ phòng tối: dấu chấm sau `SC.`, mã số mục đang chọn `04`, chấm trạng thái `● API READY`, nút hành động chính).
- **Đối lập 3 giọng chữ (3-Voice Typography):**
  1. **Geometric Sans đậm chặt (`Be Vietnam Pro`):** Tiêu đề lớn `font-extrabold tracking-[-0.03em]` kết thúc bằng dấu chấm đỏ `.` + nội dung tiếng Việt sắc nét.
  2. **Editorial Serif nghiêng (`Newsreader Italic`):** Câu dẫn phụ thanh thoát bên dưới tiêu đề lớn (ví dụ: *"Xưởng bản thảo."* → *"Từ câu chuyện thô đến từng khung mực."*).
  3. **Technical Film-Index Mono (`JetBrains Mono`):** Chữ in hoa nhỏ `10px–11px` giãn chữ rộng `tracking-[0.14em]` cho số thứ tự (`01`, `02`, `ROLL 01 — KHUNG 04`, `10/10 SLIDES`).
- **Đường kẻ kiến trúc mảnh `1px` (`border-hairline`)** phân chia bố cục thoáng đãng thay vì lạm dụng đổ bóng hay bo tròn quá đà.

---

## 2. 10 Quy Tắc Cấm Tuyệt Đối ("Anti-AI-Slop Guardrails") — BẮT BUỘC TUÂN THỦ

Khi viết hoặc sửa bất kỳ file `.tsx` nào trong `apps/web/src/`, **TUYỆT ĐỐI KHÔNG ĐƯỢC**:

1. **CẤM 100% Emoji trang trí trong UI:** Không dùng `🚀`, `✨`, `🎨`, `📦`, `📋`, `📂`, `🤖`, `👋`, `🟢`, `⚪`, `🔍`, `⚙️`, `🖼`, `⬇` trong tiêu đề, menu, tab, badge hay nút bấm.
   - *Thay bằng:* Số thứ tự mono (`01`, `02`), ký hiệu hình học tối giản (`→`, `←`, `↗`, `+`, `×`, `↻`), chấm tròn CSS `h-1.5 w-1.5 rounded-full`, hoặc icon SVG nét mảnh `1.5px`.
2. **CẤM 100% dải màu tím/xanh SaaS AI:** Xóa sạch mọi class `indigo-*`, `violet-*`, `purple-*`, `sky-*`, `bg-gradient-to-*`.
   - *Thay bằng:* Các token ngữ nghĩa đã định nghĩa sẵn trong `globals.css` (`bg-canvas`, `bg-surface`, `bg-elevated`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `border-hairline`, `border-line-strong`, `bg-vermilion`, `text-vermilion`).
3. **CẤM thẻ bo tròn phồng (`rounded-2xl`, `rounded-3xl`) và bóng đổ dày (`shadow-lg`, `shadow-xl`):**
   - *Thay bằng:* `rounded-md` (`6px`) cho nút/input, `rounded-lg` (`8px`, hoặc class `.sc-panel`) cho khung nội dung, `rounded-full` **chỉ** dùng cho `StatusPill` mảnh kiểu `● SẴN SÀNG`.
4. **CẤM lồng Card trong Card quá 2 cấp:** Ưu tiên dùng đường kẻ ngang/dọc `border-b border-hairline` hoặc `divide-y divide-hairline` để tạo không gian thở thanh thoát.
5. **CẤM 4 ô KPI đủ màu cầu vồng:** Các con số thống kê ở `/dashboard` đặt trên 1 dải lưới phân cách bằng `1px border-hairline`, số lớn dùng `font-sans text-4xl font-extrabold tracking-tight`, nhãn trên dùng `.sc-eyebrow`.
6. **CẤM dùng màu đen lạnh `#000000` hoặc xám xanh `#09090B` / `zinc-*` cứng:** Luôn dùng hệ màu ấm `bg-canvas` / `bg-surface` / `text-ink` để tự động tương thích cả **Darkroom Mode (mặc định)** lẫn **Archival Paper Mode (nền giấy sáng)**.
7. **Khung hiển thị tranh Comic luôn đặt trên nền giấy in thử (`.sc-print-mat` hoặc `<PrintMatFrame>`):** Viền giấy kem `#EDE6DA` bao quanh tranh trắng giúp từng tấm truyện nhìn như một bản in nghệ thuật treo trong phòng triển lãm.
8. **Giữ mỗi file component nhỏ gọn (`<= 220` dòng):** Tách sub-component vào `features/<domain>/components/`, giữ `app/**/page.tsx` mỏng chỉ điều phối dữ liệu.
9. **Không viết chữ hoa toàn bộ cho câu tiếng Việt dài:** Chỉ dùng `uppercase tracking-[0.14em]` cho nhãn ngắn (2–4 từ) ở font mono.
10. **Giữ nguyên 100% logic gọi API & luồng nghiệp vụ đang chạy ổn định** trong `@/lib/api`.

---

## 3. Nền Tảng Đã Cài Đặt Sẵn (Neon Dùng Trực Tiếp, Không Cần Tạo Lại)

Các file nền tảng sau **đã được cấu hình sẵn và kiểm tra TypeScript xanh**:

| File | Nội dung đã có sẵn |
| :--- | :--- |
| [globals.css](file:///d:/projects/story-canvas/apps/web/src/app/globals.css) | Tailwind v4 `@theme inline` + `@custom-variant dark` + bộ biến CSS `--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--fg-primary`, `--accent` (`#EB4526` dark / `#DC3D1F` light), lớp hạt film grain tinh tế `body::before`, và các class `.sc-eyebrow`, `.sc-display`, `.sc-serif-italic`, `.sc-panel`, `.sc-print-mat`. |
| [layout.tsx](file:///d:/projects/story-canvas/apps/web/src/app/layout.tsx) | Nạp 3 Google Fonts hỗ trợ đầy đủ tiếng Việt (`Be_Vietnam_Pro`, `Newsreader`, `JetBrains_Mono`), mặc định mở ở chế độ `dark` (Warm Darkroom). |
| [ThemeProvider.tsx](file:///d:/projects/story-canvas/apps/web/src/shared/ui/ThemeProvider.tsx) | Context đổi qua lại giữa **Darkroom (`dark`)** và **Archival Paper (`light`)**, lưu `localStorage`. |
| [primitives.tsx](file:///d:/projects/story-canvas/apps/web/src/shared/ui/primitives.tsx) | Bộ UI primitives chuẩn phong cách ảnh mẫu: `<EyebrowLabel>`, `<EditorialHeader>`, `<StatusPill>`, `<StudioButton>`, `<PrintMatFrame>`. |
| [TopNav.tsx](file:///d:/projects/story-canvas/apps/web/src/shared/layout/TopNav.tsx) | Thanh header kiến trúc mảnh: trái `SC.` (chấm đỏ), giữa `01 Tổng quan` → `06 Hệ thống` (mục active đánh số đỏ chu sa, không bọc hộp tím), phải nút `Paper/Dark` + pill `● API READY`. |

### Bảng quy đổi nhanh Class Tailwind v4 dùng trong toàn bộ trang

- **Nền:** `bg-canvas` (nền trang), `bg-surface` (nền khối), `bg-elevated` (hover / ô phụ), `bg-vermilion` (nút chính), `bg-vermilion-soft` (nền nhấn nhẹ).
- **Chữ:** `text-ink` (chữ chính), `text-ink-secondary` (chữ phụ), `text-ink-muted` (chú thích/index), `text-vermilion` (điểm nhấn đỏ chu sa).
- **Viền:** `border-hairline` (đường kẻ `1px` tiêu chuẩn), `border-line-strong` (viền input/hover).
- **Font:** `font-sans`, `font-serif italic`, `font-mono`.

---

## 4. Đặc Tả Chi Tiết Từng Màn Hình Để Neon Xây Dựng

### Màn hình `01` — Tổng quan (`apps/web/src/app/dashboard/page.tsx`) *[TẠO MỚI]*
- **API sử dụng:** `Promise.all([apiClient.getComics(), apiClient.getStories(), apiClient.getDiscoveryCandidates({ decision: "PENDING" }), apiClient.getHealthDetails()])`.
- **Bố cục:**
  1. **Hero Editorial Header (`<EditorialHeader>`):**
     - `eyebrowIndex="ROLL 01"`, `eyebrow="BÀN ĐIỀU PHỐI XƯỞNG"`
     - `title="Xưởng bản thảo"` (tự có dấu chấm đỏ `.`)
     - `serifSubtitle="Từ mẩu chuyện đời thường đến khung tranh tối giản."`
     - `actions`: `<Link href="/collector">` (`Săn truyện mới`) + `<Link href="/comics">` (`Mở Xưởng Comic →`).
  2. **Dải 4 chỉ số (Architectural Metric Strip):**
     - 1 khung ngang chia 4 cột bằng `grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-hairline border-b border-hairline py-6` (không đóng 4 hộp rời):
       - `01 / CHỜ DUYỆT`: Số ứng viên `PENDING`
       - `02 / KHO TRUYỆN`: Tổng số truyện trong kho
       - `03 / ĐANG LÊN KHUNG`: Số Comic chưa `APPROVED`
       - `04 / ĐÃ XUẤT BẢN`: Số Comic đã có slide `COMIC_PAGE`
  3. **Lưới nội dung chính (`lg:grid-cols-12 gap-10 pt-8`):**
     - **Cột trái (`lg:col-span-8`) — "Bản thảo gần đây":** Danh sách 4 bộ Comic mới nhất, hiển thị ảnh thu nhỏ đặt trong `<PrintMatFrame>`, tiêu đề lớn, nhãn ArtStyle, tiến độ `X/Y khung • Z slides`, nút `Tiếp tục →` và nút `Tải ZIP` (nếu đã render, dùng `downloadFileFromApi`).
     - **Cột phải (`lg:col-span-4`) — "Nhịp đập hạ tầng":** Khung `.sc-panel p-5` liệt kê trạng thái Database (`latencyMs`), Redis, Storage (`path`) bằng `<StatusPill>` gọn sạch + link `Cấu hình chi tiết →` trỏ sang `/settings`.

---

### Màn hình `02` — Săn truyện (`apps/web/src/app/collector/page.tsx` & `features/discovery/components/*`) *[CHUỐT LẠI GIAO DIỆN]*
- **Mục tiêu chuốt:**
  - Thay phần header cũ bằng `<EditorialHeader eyebrowIndex="ROLL 02" eyebrow="THU THẬP & TUYỂN CHỌN" title="Hộp thư bản thảo" serifSubtitle="Đọc lướt, lọc nhiễu và giữ lại những câu chuyện chạm cảm xúc." />`.
  - Ẩn thanh kỹ thuật rườm rà (`QueueHealthBar` chuyển sang `/settings`; `CollectorSettingsPanel` ẩn trong nút bật/tắt gọn `Bộ lọc nâng cao`).
  - Thay toàn bộ màu `indigo-*` và emoji trong `QuickCollectBar.tsx`, `SourcesManager.tsx`, `CollectorInbox.tsx`, `CandidateDetailPane.tsx` sang hệ token `bg-surface`, `border-hairline`, `text-ink`, nút duyệt chính dùng `bg-vermilion text-vermilion-fg`.

---

### Màn hình `03` — Kho truyện (`apps/web/src/app/stories/page.tsx` & `stories/[id]/page.tsx`) *[CHUỐT LẠI GIAO DIỆN]*
- **`/stories`:**
  - Dùng `<EditorialHeader eyebrowIndex="ROLL 03" eyebrow="THƯ VIỆN CỐT TRUYỆN" title="Kho truyện" serifSubtitle="Chuyển thể kịch bản và định hình nhân vật." />`.
  - Hiển thị danh sách truyện dạng lưới biên tập thoáng (`gap-6`), mỗi thẻ `.sc-panel p-5` có số thứ tự `01, 02...` bằng `font-mono text-ink-muted`, tiêu đề `font-semibold text-ink`, đoạn trích `text-ink-secondary`, trạng thái kịch bản và link `Chuyển thể →`.
  - Modal nhập truyện tay dùng nền `bg-surface border border-line-strong rounded-lg`.
- **`/stories/[id]`:**
  - Cột trái (`lg:col-span-5`): Khung đọc truyện gốc với font dễ đọc, nền `bg-surface`, chiều cao cuộn mượt.
  - Cột phải (`lg:col-span-7`):
    - Khối `01 — Chuyển thể kịch bản & Nhân vật`: Cho phép sửa `openingHook`, `summary`, `coreConflict`, `ending` **và cho phép sửa nhanh thông tin ngoại hình/trang phục từng nhân vật** trước khi lưu.
    - Khối `02 — Khởi tạo bộ Comic`: Viền `border-line-strong`, chọn `ArtStyle`, số khung tranh, nút chính `<StudioButton variant="primary">Khởi tạo Storyboard →</StudioButton>`.

---

### Màn hình `04` — Xưởng Comic (`apps/web/src/app/comics/page.tsx` & `comics/[id]/*`) *[TRỌNG TÂM SẢN PHẨM]*
- **Thư viện `/comics`:**
  - Dùng `<EditorialHeader eyebrowIndex="ROLL 04" eyebrow="CONTACT SHEET" title="Xưởng Comic" serifSubtitle="Tất cả các cuộn tranh đã dựng và xuất bản." />`.
  - Mỗi thẻ Comic đặt ảnh thumbnail trong `<PrintMatFrame frameCode="FRAME 01">` (giống hệt tấm tranh có viền kem trong ảnh mẫu!), bên dưới là tiêu đề, tiến độ `10/10 ảnh • 10 slides`, 4 link bước `01 Kịch bản` · `02 Vẽ tranh` · `03 Soi slide` · `04 Xuất bản`, kèm nút nhỏ **`Tải ZIP`** ngay trên thẻ nếu `renderedCount > 0` (gọi `downloadFileFromApi`).
- **Header dùng chung `ComicWorkspaceContext.tsx`:**
  - Breadcrumb mono `← XƯỞNG COMIC / TRUYỆN GỐC`, tiêu đề bộ Comic kèm dấu chấm đỏ, bên phải là dropdown `Phong cách`, nút `Ảnh mẫu style` (chữ thuần, không emoji `🖼`), dropdown `Version v1`.
  - **Thanh Stepper 4 bước kiểu kiến trúc:** Chia 4 cột bằng `border-y border-hairline` (bước đang mở có gạch chân `border-b-2 border-vermilion` + mã số `01..04` màu `text-vermilion`, không tô cả cục tím to như cũ!).
- **Bước `01` (`/storyboard`):**
  - Thêm bộ đếm ký tự trực tiếp bên cạnh nhãn lời dẫn: `74 / 90 KÝ TỰ` (đổi màu cảnh báo vàng nếu `> 95` ký tự để tránh tràn hộp chữ khi render).
- **Bước `02` (`/artwork`):**
  - Gom khu vực công cụ phía trên thành **2 Tab chuyển đổi gọn gàng** (tránh hiện cả 2 khối dài cùng lúc):
    - `TAB 01 — CẦU NỐI WEB AI & TẢI HÀNG LOẠT (0Đ)`: Chứa `ExternalAiBridgePanel` (đã dọn sạch màu tím/indigo và emoji, nút `Đẩy sang Gemini Extension` dùng `StudioButton`).
    - `TAB 02 — VẼ TỰ ĐỘNG QUA API`: Chứa chọn provider (`Auto Cascade`, `Cloudflare`, `Pollinations`, `HuggingFace`, `Together`, `Gemini 2-Anchor`), nút `Vẽ toàn bộ N khung` và `CharacterSheetsBar`.
  - Trên mỗi `PanelArtworkCard`: đặt ảnh vuông trong viền giấy mảnh, bấm vào ảnh mở **Lightbox xem phóng to** nét mực.
- **Bước `03` (`/render`):**
  - Nâng cấp `TikTokSlidePreviewer` đặt khung slide 4:5 trong `<PrintMatFrame frameCode="SLIDE 01 / 10">`, nút chuyển `←` / `→` tối giản tinh tế, dải filmstrip đánh số `01..10` bên dưới.
- **Bước `04` (`/publish`):**
  - Dọn sạch hộp xanh lá chói của `TikTokExportBar`, thay bằng thanh hành động tinh tế (`.sc-panel` viền mảnh + chấm trạng thái xanh + nút chính `bg-vermilion` `Tải trọn bộ .zip` + `Sao chép Caption`).

---

### Màn hình `05` — Kho Phong cách (`apps/web/src/app/art-styles/page.tsx`) *[TẠO MỚI — ĐÃ CÓ SẴN API]*
- **API cần bổ sung thêm 2 hàm mỏng trong `comics.api.ts`:**
  - `createArtStyle: (payload) => request("/art-styles", { method: "POST", body: JSON.stringify(payload) })`
  - `updateArtStyle: (id, payload) => request(\`/art-styles/\${id}\`, { method: "PATCH", body: JSON.stringify(payload) })`
  *(Backend `ArtStylesController` đã có sẵn `GET /art-styles`, `POST /art-styles`, `PATCH /art-styles/:id`, `POST/DELETE/GET /art-styles/:id/style-reference`!)*
- **Bố cục:**
  - `<EditorialHeader eyebrowIndex="ROLL 05" eyebrow="VISUAL PRESETS" title="Kho phong cách" serifSubtitle="Định hình nét mực, khung thoại và ảnh mẫu tham chiếu." />` + nút `+ Tạo phong cách mới`.
  - Lưới 3 cột hiển thị từng `ArtStyle`: khung ảnh mẫu Style Reference đặt trong `<PrintMatFrame>`, tên phong cách, badge `MẶC ĐỊNH`, thông số `borderStyle` / `boxStyle` / `fontFamily`, cùng 3 nút: `Ảnh mẫu`, `Chỉnh sửa`, `Đặt mặc định`.
  - Modal Tạo / Chỉnh sửa ArtStyle: sửa `name`, `slug`, `basePrompt`, `negativePrompt`, và các `visualRules` cơ bản (`borderStyle`, `boxStyle`, `narrationPosition`, `fontSize`, `isDefault`).

---

### Màn hình `06` — Hệ thống (`apps/web/src/app/settings/page.tsx`) *[TẠO MỚI — ĐÃ CÓ SẴN API]*
- **API bổ sung 1 hàm mỏng trong `images.api.ts` (nếu chưa có):**
  - `getImagesProviderStatus: () => request("/images/status")`
- **Bố cục 3 tab ngang gạch chân mảnh:**
  1. `01 HẠ TẦNG & HÀNG ĐỢI`: Hiển thị `getHealthDetails()` + bảng `getMaintenanceQueues()` kèm nút `Chạy lại job lỗi` (`retryFailedQueueJobs`).
  2. `02 AI PROVIDERS & EXTENSION`: Bảng trạng thái cấu hình của LLM (`getAiStatus()`) & Image Providers (`getImagesProviderStatus()`), trình quản lý `AiToolsConfigPanel`, và khung hướng dẫn 3 bước cài đặt unpacked `tools/gemini-assistant-extension`.
  3. `03 BỘ LỌC THU THẬP`: Nhúng `CollectorSettingsPanel` (đã đồng bộ màu sắc mới).

---

## 5. Thứ Tự Triển Khai Đề Xuất Cho Neon (3 Đợt Gọn & An Toàn)

1. **Đợt 1 — Trang mới & Đồng bộ Toast/Modal:**
   - Cập nhật `ToastProvider.tsx` bỏ màu chói, khớp với `.sc-panel`.
   - Xây dựng 3 màn hình mới: `/dashboard`, `/art-styles` (kèm 2 hàm `createArtStyle`/`updateArtStyle` trong `comics.api.ts`), và `/settings`.
   - Chạy `pnpm --filter @storycanvas/web exec tsc --noEmit`.
2. **Đợt 2 — Chuốt sâu Xưởng Comic (`/comics` & `/comics/[id]/*`):**
   - Chuốt `/comics` (dùng `<PrintMatFrame>`, thêm nút tải nhanh `.zip`), `ComicWorkspaceContext.tsx` (stepper gạch chân kiến trúc), `/storyboard` (bộ đếm ký tự), `/artwork` (tách 2 Tab gọn + Lightbox xem ảnh + dọn sạch emoji/indigo trong `ExternalAiBridgePanel`, `PanelArtworkCard`, `PanelUploadControls`, `StyleReferenceModal`), `/render`, `/publish`.
   - Chạy `pnpm --filter @storycanvas/web exec tsc --noEmit`.
3. **Đợt 3 — Chuốt `/stories` & `/collector` + Kiểm tra tổng thể:**
   - Đồng bộ toàn bộ `/stories`, `/stories/[id]` và `/collector` (`features/discovery/components/*`) sang hệ token mới (0% `indigo-*`, 0% emoji trang trí).
   - Chạy `pnpm --filter @storycanvas/web exec tsc --noEmit` đảm bảo 0 lỗi trên toàn bộ dự án.
