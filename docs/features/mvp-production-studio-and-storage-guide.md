# StoryCanvas AI — Tài Liệu Chi Tiết Kiến Trúc & Tính Năng Mới (MVP Studio, Storage, Gemini Pro Bridge & Renderer)

Tài liệu này tổng hợp đầy đủ các nâng cấp lớn về **lưu trữ (Local / MinIO S3 / R2)**, **kiến trúc Backend chia nhỏ**, **giao diện Frontend đa trang**, **luồng vẽ ảnh 0đ bằng Gemini Pro / Google Whisk**, và **công nghệ Render ảnh TikTok `1080×1350`** để tiện tra cứu, vận hành và nâng cấp về sau.

---

## 1. Tổng Quan Luồng Hoạt Động End-to-End

```mermaid
flowchart LR
    A["1. Săn truyện<br/>/collector"] --> B["2. Kho truyện & Kịch bản<br/>/stories & /stories/[id]"]
    B --> C["3. Thư viện Comic<br/>/comics"]
    C --> D1["Bước 1: Kịch bản khung<br/>/comics/[id]/storyboard"]
    D1 --> D2["Bước 2: Nhân vật & Vẽ tranh<br/>/comics/[id]/artwork"]
    D2 --> D3["Bước 3: Render & Soi slide<br/>/comics/[id]/render"]
    D3 --> D4["Bước 4: Xuất bản & ZIP<br/>/comics/[id]/publish"]
    D2 -. "Cloudflare Flux / Gemini Pro Batch Upload" .-> S[("Storage Adapter<br/>Local hoặc MinIO S3 / R2")]
    D3 -. "Sharp + SVG (0đ, ~2s)" .-> S
```

---

## 2. Hệ Thống Lưu Trữ Pluggable Storage (Local ↔ MinIO S3 ↔ Cloudflare R2)

### 2.1. Kiến trúc Adapter (`apps/api/src/core/storage/`)
Toàn bộ nghiệp vụ đọc/ghi ảnh không truy cập trực tiếp ổ cứng mà đi qua `StorageService` (`@Global()`). Chỉ cần đổi biến trong `.env` để chuyển môi trường mà **không phải sửa code nghiệp vụ**.

| File | Trách nhiệm |
| :--- | :--- |
| `apps/api/src/core/storage/storage-driver.interface.ts` | Interface chuẩn `StorageDriver`: `putObject`, `getObject`, `deleteObject`, `getPublicUrl`, `checkHealth`. |
| `apps/api/src/core/storage/drivers/local-storage.driver.ts` | Lưu file trên ổ cứng local (`./storage`), tự tạo thư mục cha, chặn path traversal và kiểm tra quyền ghi khi health check. |
| `apps/api/src/core/storage/drivers/s3-storage.driver.ts` | Dùng `@aws-sdk/client-s3`, hỗ trợ **MinIO local**, **Cloudflare R2**, **AWS S3**. Có cơ chế **tự động tạo bucket (`CreateBucketCommand`)** nếu gặp lỗi `NoSuchBucket`. |
| `apps/api/src/core/storage/storage.service.ts` | Tự chọn driver theo `STORAGE_PROVIDER`, tính sẵn `width`, `height` (qua Sharp) và `SHA-256` checksum khi lưu ảnh. |
| `apps/api/src/core/storage/storage.module.ts` | Đăng ký module `@Global()` trong `AppModule`. |

### 2.2. Cách ảnh được phục vụ (Streaming vs CDN Redirect)
Trong `apps/api/src/modules/images/images.controller.ts` (`GET /api/v1/assets/:id/content` và `GET /api/v1/characters/references/:refId/content`):
- Nếu cấu hình `S3_PUBLIC_BASE_URL` (VD: domain CDN của Cloudflare R2): API trả **`302 Redirect`** thẳng sang CDN để giảm tải băng thông server.
- Nếu để trống `S3_PUBLIC_BASE_URL` (Local hoặc MinIO nội bộ): API đọc buffer từ `StorageService` và stream binary PNG về kèm header `Cache-Control: public, max-age=31536000, immutable`.
- **Lưu ý CORS (`apps/api/src/main.ts`):** `helmet` đã được cấu hình `crossOriginResourcePolicy: { policy: "cross-origin" }` để frontend ở `localhost:3000` hiển thị được thẻ `<img>` trỏ sang backend `localhost:4000`.

### 2.3. Cấu trúc đường dẫn file trong Storage (Local & MinIO giống hệt nhau)
- `panels/<comicId>/v<versionNumber>/panel-<panelNumber>-<uuid>.png`: Ảnh thô AI vẽ hoặc ảnh upload thủ công cho từng khung.
- `exports/<comicId>/v<versionNumber>/page-<pageNumber>-<uuid>.png`: Slide thành phẩm `1080×1350` đã ghép khung viền + chữ tiếng Việt.
- `characters/<characterId>/sheet-<uuid>.png`: Ảnh tham chiếu nhân vật (Character Sheet).

### 2.4. Hạ tầng MinIO trong Docker (`docker-compose.yml`)
- Service `minio` chạy mặc định cùng Postgres và Redis khi chạy `pnpm infra:up`.
- Dùng image **`cgr.dev/chainguard/minio:latest`** (vì MinIO đã gỡ repo chính thức `minio/minio` khỏi Docker Hub).
- **Cổng truy cập:**
  - S3 API Endpoint: `http://localhost:9000`
  - Web Console: `http://localhost:9001`
  - Tài khoản mặc định: `storycanvas` / `change_me_123`
  - Dữ liệu lưu bền vững trong Docker volume `minio_data` (project `name: storycanvas`).

### 2.5. Bảng cấu hình `.env` cho 3 chế độ lưu trữ

| Biến môi trường | Chế độ 1: Local Dev | Chế độ 2: MinIO Local S3 | Chế độ 3: Production (Cloudflare R2) |
| :--- | :--- | :--- | :--- |
| `STORAGE_PROVIDER` | `local` | `s3` | `s3` |
| `STORAGE_LOCAL_PATH` | `./storage` | *(không dùng)* | *(không dùng)* |
| `S3_ENDPOINT` | *(bỏ trống)* | `http://localhost:9000` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_REGION` | *(bỏ trống)* | `auto` | `auto` |
| `S3_BUCKET` | *(bỏ trống)* | `storycanvas-assets` | `<ten-bucket-r2>` |
| `S3_ACCESS_KEY_ID` | *(bỏ trống)* | `storycanvas` | `<R2_ACCESS_KEY_ID>` |
| `S3_SECRET_ACCESS_KEY` | *(bỏ trống)* | `change_me_123` | `<R2_SECRET_ACCESS_KEY>` |
| `S3_FORCE_PATH_STYLE` | *(bỏ trống)* | `true` | `true` |
| `S3_PUBLIC_BASE_URL` | *(bỏ trống)* | *(bỏ trống)* | `https://assets.yourdomain.com` *(tuỳ chọn)* |

---

## 3. Kiến Trúc Backend Đã Chia Nhỏ (`apps/api/src/modules/`)

Trước đây các nghiệp vụ Comic, ArtStyle, Image Generation, Sharp Rendering và TikTok Export bị dồn vào 2 file rất lớn (`comics.service.ts` 601 dòng, `comic-renderer.service.ts` 776 dòng). Hiện đã tách gọn thành các module độc lập:

### 3.1. `modules/comics/` — Quản lý Comic, Phiên bản Storyboard & ArtStyle
- `comics.service.ts`: Tạo Comic, duyệt Comic, lấy chi tiết Comic, và **đổi ArtStyle trực tiếp (`updateArtStyle`)**. Hàm `findAll()` đã trả kèm thông tin `assets` đang chọn của version mới nhất để trang Thư viện Comic hiển thị ảnh thumbnail & tiến độ tức thì.
- `comic-versions.service.ts`: Tạo version Storyboard mới, tạo prompt Storyboard thủ công, cập nhật danh sách panel và duyệt Storyboard.
- `art-styles.service.ts` & `art-styles.controller.ts`: Quản lý độc lập các `ArtStyle` preset (`GET/POST/PATCH /api/v1/art-styles`).

### 3.2. `modules/images/` — Sinh ảnh AI & Upload thủ công
- `image-generation.service.ts`: Tự động chọn provider theo thứ tự ưu tiên: `cloudflare` → `gemini` → `openai` → `fallback` (SVG).
- `providers/cloudflare-image.provider.ts`: Gọi Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`, **0đ**).
  - **Lưu ý vận hành Cloudflare Free:** Hạn mức miễn phí là **10.000 neurons/ngày** (reset lúc `00:00 UTC` = `07:00` sáng giờ VN). Nên đặt `CLOUDFLARE_FLUX_STEPS=4` trong `apps/api/.env` để tối ưu cho Flux Schnell và tiết kiệm ~33% neurons mỗi ảnh.
  - Nếu gặp lỗi `code: 8007 (NSFW content)`: thường do prompt có từ tiếng Việt hoặc bối cảnh bị bộ lọc bắt nhầm → xử lý bằng cách sửa prompt sang tiếng Anh SFW hoặc dùng luồng Gemini Pro Bridge.
- `panel-upload.service.ts`:
  - `getPanelPrompt(panelId)`: Lấy prompt chuẩn của 1 panel.
  - `getVersionBatchPrompt(comicId, versionId)`: Tổng hợp **Master Prompt cả bộ** cho luồng Gemini Pro 1-Chat / Google Whisk.
  - `uploadPanelAsset(panelId, body)`: Nhận ảnh PNG/JPG/WebP dạng base64 (tối đa 10MB), chuẩn hóa qua Sharp, lưu Storage và đặt làm ảnh đang chọn (`isSelected: true`).
- `apps/api/src/queue/image-generation.processor.ts`: Đã bổ sung `this.logger.error(...)` ở nhánh `catch` để in rõ mọi lỗi lưu Storage/DB ra terminal thay vì im lặng.

### 3.3. `modules/renderer/` — Dàn trang & Nâng chất lượng ảnh (Sharp + SVG, 0đ)
Bước Render chạy hoàn toàn trên máy chủ Node.js (mất ~2–3 giây cho 12 trang, **không gọi AI, không tốn token**):

| File | Chức năng & Cải tiến chất lượng |
| :--- | :--- |
| `image-postprocess.util.ts` | **Lọc nền trắng tự động cho style `bw-sketchy-ink`:** Dùng Sharp `grayscale().linear(1.16, -24)` kéo các vùng giấy ngả xám/vàng kem (`>= ~232`) thành trắng tinh `#FFFFFF` và làm đậm nét mực đen → **xóa hoàn toàn viền chữ nhật xám khi ghép lên slide trắng**. |
| `style-resolver.util.ts` | Đọc `ArtStyle.colorPalette` và `visualRules` (`borderStyle`, `boxStyle`, `narrationPosition`, `topReserveRatio`, `fontSize`, `fontFamily`). Mặc định style sketchy dùng chuỗi font viết tay tiếng Việt: `Patrick Hand, Mali, Segoe Print, Comic Sans MS, Segoe UI, sans-serif`. |
| `text-layout.util.ts` | **Thuật toán xuống dòng cân đối (`wrapVietnameseText`):** Tính số dòng tối thiểu rồi chia đều độ dài chữ giữa các dòng, tránh tình trạng dòng trên dài và dòng cuối chỉ trơ 1 từ. |
| `sketchy-svg.builder.ts` | Vẽ khung viền vẽ tay 2 nét chồng (`buildSketchyRectSvg`), hộp lời dẫn `narration` (khung vẽ tay/bo tròn/thanh phụ đề) và bóng thoại `dialogue` bằng SVG sắc nét. |
| `comic-renderer.service.ts` | Ghép ảnh thô (đã qua hậu kỳ) + lớp SVG lên canvas dọc **`1080×1350`** (hỗ trợ 3 chế độ `CAROUSEL`, `VERTICAL`, `GRID`), lưu thành `COMIC_PAGE` trong Storage. |

### 3.4. `modules/publish/` — Đóng gói & Xuất TikTok
- `publish-package.service.ts`: Gom danh sách slide mới nhất của version, tự sinh `caption` (từ `openingHook`) + bộ `hashtags` tiếng Việt.
- `zip-builder.util.ts`: Đóng gói file `.zip` chuẩn STORE (không cần thư viện ngoài) gồm `slide-01.png ... slide-NN.png` và `caption-tiktok.txt`.
- `publish.controller.ts`: Cung cấp `GET /comics/:id/publish-package` và `GET /comics/:id/versions/:versionId/export-zip`.

---

## 4. Kiến Trúc Frontend Đa Trang & Chia Tách API Client (`apps/web`)

### 4.1. Chia nhỏ API Client (`apps/web/src/lib/api/`)
Thay cho file `lib/api.ts` (572 dòng), API client được chia theo domain:
- `client.ts`: `API_BASE_URL`, `ApiError`, hàm `request<T>()`.
- `discovery.api.ts`: Nguồn tin, ứng viên, cài đặt lọc, health & queues.
- `stories.api.ts`: Kho truyện, chuyển thể kịch bản, duyệt truyện.
- `comics.api.ts`: Danh sách Comic, chi tiết Comic, đổi ArtStyle, quản lý Version/Panel, workflow.
- `images.api.ts`: Sinh ảnh, vẽ lại 1 panel, chọn ảnh lịch sử, Batch Prompt, Upload ảnh, Render PNG, Publish Package & Export ZIP.
- `apps/web/src/lib/api.ts`: Re-export lại từ `./api/index` để giữ tương thích toàn bộ code cũ.

### 4.2. Sơ đồ các trang (App Router)
File `apps/web/src/app/page.tsx` cũ (`2.234` dòng) đã được thay bằng redirect sang `/comics`. Thanh `TopNav` gọn chỉ còn 3 mục chính:

| Đường dẫn | Mục đích & Tính năng chính |
| :--- | :--- |
| `/collector` | **1. Săn truyện:** Quét RSS, dán URL, nhập tay, lọc trùng 3 lớp, chấm điểm AI, duyệt ứng viên sang Kho truyện. |
| `/stories` | **2. Kho truyện:** Danh sách truyện có tìm kiếm, lọc `DRAFT / READY`, và modal **"+ Nhập truyện mới"**. |
| `/stories/[id]` | **Chi tiết truyện:** Đọc truyện gốc bên trái; chạy/chỉnh sửa **Chuyển thể kịch bản**, xem nhân vật, chọn `ArtStyle` + số khung tranh và bấm **"Tạo Comic"** bên phải. |
| `/comics` | **3. Thư viện Comic (Trang chủ):** Hiển thị **lưới thẻ (Card Grid)** có ảnh thumbnail (slide đã render hoặc ảnh thô đầu tiên), tiến độ ảnh/slide, bộ lọc nhanh (*Tất cả / Đã Render / Đã có ảnh vẽ / Chưa vẽ*) và 4 nút nhảy nhanh vào từng bước của bộ truyện cũ. |
| `/comics/[id]/storyboard` | **Bước 1 — Kịch bản khung:** Sửa lời dẫn tiếng Việt (`narration`), mô tả cảnh, góc máy, chọn version (`v1`, `v2`), Copy Prompt Storyboard, Duyệt Storyboard. |
| `/comics/[id]/artwork` | **Bước 2 — Nhân vật & Vẽ tranh:** Khung **Gemini Pro / Whisk Bridge + Batch Upload**, bảng Character Sheets thu gọn, lưới ảnh 3 cột, lọc **"Cần sửa / Fallback"**, vẽ toàn bộ, vẽ lại 1 tấm (kèm sửa prompt), Copy Prompt / Upload lẻ, và chọn lại ảnh trong lịch sử vẽ của từng panel. |
| `/comics/[id]/render` | **Bước 3 — Render & Soi slide:** Chọn layout (`CAROUSEL` / `VERTICAL` / `GRID`), bấm **Render Comic PNG**, và **Khung soi slide kiểu TikTok 4:5** (hỗ trợ phím mũi tên `←` `→` + dải thumbnail phía dưới). |
| `/comics/[id]/publish` | **Bước 4 — Xuất bản & ZIP:** Copy Caption & Hashtags TikTok 1 click, tải lẻ từng slide PNG hoặc tải trọn bộ `.zip`, đánh dấu hoàn tất (`Approve`). |

### 4.3. Thanh điều phối dùng chung (`ComicWorkspaceContext.tsx`)
Toàn bộ 4 bước trong `/comics/[id]/*` dùng chung `layout.tsx` và `ComicWorkspaceContext`:
- **Tự động polling mỗi 2,5 giây** khi có workflow hoặc panel đang ở trạng thái `GENERATING`.
- **Dropdown đổi `Phong cách: 🎨 ...` (ArtStyle)** ngay góc trên bên phải — đổi style trực tiếp trên trang `/artwork` hoặc `/render` mà không phải tạo lại Comic.
- **Dropdown chọn Version (`v1`, `v2`...)** để so sánh các phiên bản kịch bản khác nhau.

---

## 5. Quy Trình Khuyên Dùng: Vẽ 0đ Chất Lượng Cao Bằng Gemini Pro / Google Whisk

Đây là quy trình cho **chất lượng ảnh đẹp nhất và độ đồng nhất nhân vật cao nhất** (0đ phát sinh, không lo giới hạn 10.000 neurons/ngày của Cloudflare):

1. Mở bộ Comic → vào tab **`2. Nhân vật & Vẽ tranh`** (`/comics/[id]/artwork`).
2. Trong khung màu tím **Gemini Pro / Google Whisk Bridge**, bấm **`📋 Copy Master Prompt (N khung)`**.
   - Prompt đã tự động khóa: `ArtStyle.basePrompt`, danh sách ngoại hình từng nhân vật, tỷ lệ dọc `4:5`, nền trắng `#FFFFFF`, chừa 22% khoảng trắng trên đầu cho hộp chữ, và quy tắc cấm AI vẽ chữ rác.
3. Mở **1 cuộc chat duy nhất trên Gemini Pro** (có thể đính kèm thêm 1 ảnh mẫu nét vẽ mà bạn ưng nhất) → dán Master Prompt vào để Gemini vẽ lần lượt **Panel 1 → Panel N** trong cùng ngữ cảnh.
   - *(Hoặc dùng **Google Whisk**: nạp ảnh nhân vật vào Subject, ảnh mẫu vào Style, rồi vẽ từng cảnh.)*
4. Tải toàn bộ ảnh về máy (đặt tên hoặc giữ thứ tự `1, 2, ..., 12`).
5. **Kéo-thả cả bộ ảnh 1 lần** vào ô Batch Upload trên trang `/artwork`:
   - Hệ thống tự sắp xếp theo số thứ tự tự nhiên (`1, 2, ..., 10, 11, 12`).
   - Có thể chọn khung bắt đầu gán, đổi thứ tự bằng nút `↑` / `↓`, hoặc bỏ bớt ảnh dư.
   - Bấm **`⬆ Tải lên N ảnh`** để đẩy thẳng lên MinIO và gắn vào từng panel.
6. Chuyển sang tab **`3. Render & Soi slide`** → bấm **`Render Comic PNG`** (mất ~2 giây) → dùng phím **`←` `→`** soi từng slide 4:5 (đã được Sharp tự làm trắng nền + ghép font viết tay).
7. Chuyển sang tab **`4. Xuất bản & ZIP`** → bấm **`📦 Tải trọn bộ .zip`** và **`📋 Copy Caption TikTok`** để đăng bài.

---

## 6. Bảng Tra Cứu Nhanh Các API Endpoint Mới / Đã Tách

| Method & Path | Module | Chức năng |
| :--- | :--- | :--- |
| `GET /api/v1/art-styles` | `Comics (ArtStyles)` | Lấy danh sách ArtStyle đang kích hoạt |
| `POST /api/v1/art-styles` | `Comics (ArtStyles)` | Tạo ArtStyle mới (data-driven) |
| `PATCH /api/v1/art-styles/:id` | `Comics (ArtStyles)` | Cập nhật prompt, bảng màu, font, kiểu khung của ArtStyle |
| `PATCH /api/v1/comics/:id/art-style` | `Comics` | Đổi ArtStyle trực tiếp cho bộ Comic đang làm |
| `GET /api/v1/comics/:id/versions/:versionId/batch-prompt` | `Images` | Sinh Master Prompt cả bộ cho Gemini Pro / Google Whisk |
| `GET /api/v1/panels/:id/prompt` | `Images` | Lấy prompt vẽ ảnh chuẩn cho 1 panel |
| `POST /api/v1/panels/:id/upload-asset` | `Images` | Upload ảnh thủ công (base64) cho 1 panel và đặt làm ảnh chọn |
| `POST /api/v1/comics/:id/versions/:versionId/render` | `Renderer` | Render bộ slide PNG `1080×1350` bằng Sharp + SVG |
| `GET /api/v1/comics/:id/publish-package` | `Publish` | Lấy Tiêu đề, Caption, Hashtags & danh sách slide đã render |
| `GET /api/v1/comics/:id/versions/:versionId/export-zip` | `Publish` | Tải file `.zip` chứa toàn bộ slide PNG + `caption-tiktok.txt` |

---

## 7. Mẹo & Lưu Ý Vận Hành Quan Trọng

1. **Không bấm "Lưu Storyboard" sau khi đã vẽ ảnh:** Hàm `updateVersionPanels` hiện tại ghi đè bằng cách tạo lại danh sách panel mới nên sẽ làm mất liên kết ảnh cũ trong DB (dù file PNG gốc vẫn còn trong MinIO). Chỉ sửa & lưu Storyboard trước khi vẽ ảnh, hoặc tạo Version mới (`+ Version mới`).
2. **Cài thêm font viết tay đẹp hơn cho Windows (tuỳ chọn):** Hiện trên Windows hệ thống tự dùng sẵn `Segoe Print` (có đủ dấu tiếng Việt). Nếu bạn muốn chữ mềm và giống truyện tranh TikTok hơn nữa, chỉ cần tải miễn phí **Patrick Hand** (hoặc **Mali**) từ Google Fonts, chuột phải file `.ttf` → *Install for all users*, rồi bấm **Render Comic PNG** lại — hệ thống sẽ tự ưu tiên dùng `Patrick Hand` ngay mà không cần sửa code.
3. **Xem lại ảnh gốc trực tiếp:** Mở MinIO Console tại `http://localhost:9001` (`storycanvas` / `change_me_123`) → **Object Browser** → bucket `storycanvas-assets`.
4. **Kiểm tra type khi `pnpm dev:api` đang chạy:** Dùng `pnpm --filter @storycanvas/api exec tsc --noEmit` thay vì `pnpm build:api` để không xóa thư mục `dist/` lúc watch server đang chạy.
