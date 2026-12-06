# Luồng End-to-End (E2E), Trạng Thái & Cách Gọi AI — Pengu (StoryCanvas)

Tài liệu tổng hợp toàn bộ luồng xử lý E2E hiện tại của hệ thống từ lúc thu thập nội dung đến lúc xuất bản, kèm danh sách `status` ở từng chặng, các provider/model AI đang sử dụng, những phần còn thiếu và đề xuất cải thiện.

---

## 1. Sơ đồ luồng E2E hiện tại

```mermaid
flowchart TD
    S1["1. Discovery & Collector<br/>(RSS, URL, Reddit, YouTube, Nhập tay)"] -->|Queue: story-scoring| S2["2. Story Adaptation<br/>(Tóm tắt, Xung đột, Nhân vật)"]
    S2 -->|Queue: story-adaptation<br/>API hoặc Manual Bridge| S3["3. Storyboard Engine<br/>(Comic, Version, Panels, ArtStyle)"]
    S3 -->|Queue: comic-generation<br/>API hoặc Manual Bridge| S4["4. Image Generation<br/>(Vẽ từng Panel → Storage MinIO / Supabase S3)"]
    S4 -->|3 cách: API Cascade / Extension / Upload tay| S5["5. Renderer (Sharp + SVG)<br/>(Ghép khung + lời dẫn/thoại → PNG 1080×1350)"]
    S5 --> S6["6. Publish & Export<br/>(ZIP slide-01..N.png + caption-tiktok.txt)"]
    S6 -.->|Chưa có| S7["7. Auto-Publish MXH<br/>(TikTok / Instagram / Facebook)"]
```

---

## 2. Chi tiết từng State: Đã có gì, Status & Cách gọi AI

### Chặng 1: Discovery & Chấm điểm (`discovery` + queue `story-scoring`)

- **Đã có:**
  - Thu thập từ nhiều loại nguồn (`DiscoverySourceType`): `RSS`, `URLS`, `REDDIT`, `YOUTUBE_COMMENTS`, `YOUTUBE_TRANSCRIPT`, `SEED_MATRIX`, hoặc nhập thủ công.
  - Lọc trùng URL/content hash, trích xuất nội dung bài viết (`article-extractor`), thao tác hàng loạt (`APPROVE`, `REJECT`, `DELETE`, `RESCORE`).
- **Status (`StoryStatus`):**
  - `DRAFT` → `READY` → `ARCHIVED`
- **Cách gọi AI (1 cách — qua `AiService.scoreStory`):**
  - Chuỗi ưu tiên tự động (`LLM_PROVIDER=auto`):
    1. **`gemini`**: `GEMINI_MODEL` (mặc định `gemini-3.5-flash`)
    2. **`openai`**: `OPENAI_MODEL` (mặc định `gpt-4o-mini`)
    3. **`fallback`**: `FallbackLlmProvider` (chạy rule-based khi chưa cấu hình API key)

---

### Chặng 2: Story Adaptation (`stories` + queue `story-adaptation`)

- **Đã có:**
  - Chuyển thể bài thô thành `summary`, `coreConflict`, `ending` và danh sách `Character` (ngoại hình, trang phục, tính cách).
- **Status (`StoryStatus`):**
  - `DRAFT` → `READY` → `ARCHIVED`
- **Cách gọi AI (2 cách):**
  1. **API tự động (`AiService.adaptStory`):**
     - `gemini` (`gemini-3.5-flash`) → `openai` (`gpt-4o-mini`) → `fallback`.
  2. **Thủ công (Manual Bridge — `AiService.buildManualBridgePrompt`):**
     - Xuất prompt để người dùng copy sang Gemini/ChatGPT web, sau đó dán JSON kết quả ngược lại hệ thống.

---

### Chặng 3: Storyboard Engine (`comics` + queue `comic-generation`)

- **Đã có:**
  - Sinh `Comic`, `ComicVersion` (tỉ lệ khung, tổng số panel), từng `Panel` (mô tả cảnh, hành động, biểu cảm, góc máy, bối cảnh, lời dẫn, thoại, `imagePrompt`), gắn `ArtStyle` và `PanelCharacter`.
- **Status:**
  - **`ComicStatus`:** `DRAFT` → `QUEUED` → `GENERATING` → `NEEDS_REVIEW` → `APPROVED` / `FAILED`
  - **`WorkflowStatus` (`WorkflowRun`):** `PENDING` → `RUNNING` → `COMPLETED` / `FAILED` / `CANCELLED`
  - **`PanelStatus`:** `PENDING` → `GENERATING` → `GENERATED` → `APPROVED` / `FAILED`
- **Cách gọi AI (2 cách):**
  1. **API tự động (`AiService.generateStoryboard`):**
     - `gemini` (`gemini-3.5-flash`) → `openai` (`gpt-4o-mini`) → `fallback`.
  2. **Thủ công (Manual Bridge — `AiService.buildManualStoryboardPrompt`):**
     - Xuất prompt phân khung để chạy trên Web AI ngoài rồi dán JSON lại.

---

### Chặng 4: Image Generation (`images` + queue `image-generation` + Chrome Extension)

- **Đã có:**
  - Vẽ ảnh cho từng `Panel`, lưu thành `Asset` lên Local / MinIO / Supabase S3.
- **Status:**
  - **`PanelStatus`:** `PENDING` → `GENERATING` → `GENERATED` → `APPROVED` / `FAILED`
  - **`GenerationJobStatus` (`GenerationJob`):** `PENDING` → `ACTIVE` → `COMPLETED` / `FAILED` / `CANCELLED`
  - **`AssetType` (`Asset`):** `CHARACTER_REFERENCE`, `PANEL_IMAGE`, `COMIC_PAGE`, `COMIC_EXPORT`
- **Cách gọi / tạo ảnh (3 cách):**
  1. **API Auto Cascade (`ImageGenerationService`):**
     Khi `IMAGE_PROVIDER=auto`, hệ thống tự thử lần lượt các provider đã cấu hình theo thứ tự:
     1. **`cloudflare`**: `@cf/black-forest-labs/flux-1-schnell` (`CLOUDFLARE_IMAGE_MODEL`)
     2. **`huggingface`**: `black-forest-labs/FLUX.1-schnell` (`HUGGINGFACE_IMAGE_MODEL`)
     3. **`together`**: `black-forest-labs/FLUX.1-schnell-Free` (`TOGETHER_IMAGE_MODEL`)
     4. **`pollinations`**: `flux` (`POLLINATIONS_MODEL` — miễn phí, không cần API key)
     5. **`gemini`**: `gemini-2.5-flash-image` (`GEMINI_IMAGE_MODEL`, hỗ trợ thêm `imagen-*` nếu cấu hình)
     6. **`openai`**: `gpt-image-1` (`OPENAI_IMAGE_MODEL`)
     7. **`fallback`**: `FallbackSvgImageProvider` (vẽ ảnh SVG giữ chỗ khi mọi provider thật đều lỗi)
     *(Có thể ép cứng 1 provider qua biến `IMAGE_PROVIDER` hoặc tham số request).*
  2. **Chrome Extension (`tools/web-ai-assistant-extension`):**
     - Đẩy prompt sang tab **Gemini Web** hoặc **ChatGPT Web**.
     - Hỗ trợ vẽ hàng loạt (`Bắt đầu vẽ`), vẽ lại `1 khung`, hoặc `Đẩy ảnh chat` (quét ảnh có sẵn trong hội thoại) rồi upload base64 trực tiếp về `/panels/:id/upload-image`.
  3. **Upload thủ công:**
     - Người dùng tải trực tiếp ảnh từ máy lên từng panel.

---

### Chặng 5: Renderer (`renderer`)

- **Đã có:**
  - Dùng `Sharp` + SVG (`sketchy-svg.builder.ts`, `text-layout.util.ts`) ghép ảnh nền với khung lời dẫn / bóng thoại, xuất PNG hoàn chỉnh (`1080×1350`) thành `Asset` (`COMIC_PAGE` / `COMIC_EXPORT`).
- **AI:** Không gọi AI.

---

### Chặng 6: Publish & Export (`publish`)

- **Đã có:**
  - `GET /api/v1/comics/:id/publish-package`: đóng gói sẵn tiêu đề, caption và hashtags TikTok.
  - `GET /api/v1/comics/:id/versions/:versionId/export-zip`: tải file `.zip` gồm `slide-01.png...` và `caption-tiktok.txt` để đăng thủ công.
- **AI:** Không gọi AI.

---

## 3. Đang thiếu những gì?

1. **Auto-Publish lên MXH (TikTok / Instagram / Facebook):** Mới dừng ở tải file `.zip` đăng tay; phần OAuth và gọi API đăng bài tự động mới nằm ở tài liệu kế hoạch (`docs/plans/auto-publish-social-plan.md`).
2. **Đồng bộ ngoại hình nhân vật (Character Consistency):** Bảng `CharacterReference` (`CHARACTER_SHEET`) đã có trong schema nhưng chưa có luồng truyền ảnh mẫu nhân vật xuyên suốt cho các provider ảnh miễn phí và Extension.
3. **Extension hỗ trợ domain production (`pengu.io.vn`):** `manifest.json` của Extension hiện mới khai báo cho `localhost`, chưa có `https://pengu.io.vn/*` để bấm **"Đẩy sang Extension"** trực tiếp từ bản deploy Vercel.
4. **Xác thực & Phân quyền (Auth):** API và Web hiện chưa có đăng nhập/JWT bảo vệ.
5. **Lịch chạy Collector tự động (Cron):** Việc quét nguồn RSS/Reddit hiện vẫn kích hoạt thủ công qua UI/API, chưa có scheduler định kỳ tự động quét bài mới.

---

## 4. Những chỗ nên cải thiện ngay

1. **Thêm `https://pengu.io.vn/*` vào Extension `manifest.json`:** Để dùng mượt luồng Extension ngay trên domain thật sau khi deploy.
2. **Kiểm tra biến `GEMINI_MODEL` trên môi trường Production:** Giá trị mặc định trong `apps/api/src/core/config/env.schema.ts` đang là `gemini-3.5-flash`; nên set rõ `GEMINI_MODEL` trên Render đúng model mà API key của bạn hỗ trợ (ví dụ `gemini-2.5-flash` hoặc `gemini-2.5-flash-lite`) để tránh lỗi model not found.
3. **Bảo vệ API công khai:** Khi backend Render đã mở public, nên bổ sung tối thiểu 1 lớp xác thực (API Key / Auth Guard) để tránh người ngoài gọi tốn quota AI và Upstash Redis.
4. **Hoàn thiện luồng Character Sheet trước Chặng 4:** Cho phép tạo/ghim 1 ảnh chân dung chuẩn cho mỗi nhân vật ngay sau bước Adaptation/Storyboard để đính kèm khi vẽ các panel sau.

---

## 5. Danh sách đề xuất sửa & nâng cấp (User Backlog)

1. **Extension chạy song song cả Local (`localhost`) và Production (`pengu.io.vn`):**
   - **Khả thi:** Hoàn toàn được.
   - **Hướng sửa:**
     - Thêm `https://pengu.io.vn/*`, `https://www.pengu.io.vn/*`, `https://story-canvas-alpha.vercel.app/*` và domain backend Render (`https://*.onrender.com/*`) vào `host_permissions` và `content_scripts[0].matches` trong `tools/web-ai-assistant-extension/manifest.json`.
     - Đảm bảo `content-storycanvas.js` / `content-assistant.js` đọc `apiBaseUrl` động từ gói job của trang web đang mở (local trỏ về `http://localhost:4000/api/v1`, còn `pengu.io.vn` trỏ về URL Render), rồi đóng gói lại `pengu-web-ai-extension.zip`.

2. **Ô dán JSON chuyển thể từ ChatGPT / Gemini Web vào trang Story:**
   - **Hiện trạng:** Backend đã có sẵn `GET /api/v1/stories/:id/adaptation-prompt` (lấy prompt) và `PATCH /api/v1/stories/:id/adaptation` (nhận JSON chuyển thể + nhân vật), nhưng trên giao diện `apps/web/src/app/stories/[id]/page.tsx` hiện chỉ có nút copy prompt và form sửa từng ô lẻ, **chưa có ô dán nguyên khối JSON** để import nhanh.
   - **Hướng sửa:** Thêm nút / hộp **"Dán JSON chuyển thể"** ngay trong card Adaptation trên trang chi tiết Story (`apps/web/src/app/stories/[id]/page.tsx`) để parse JSON (hỗ trợ tự bỏ markdown ```` ```json ````) và gửi thẳng vào `PATCH /api/v1/stories/:id/adaptation`.

3. **Quản lý Version Comic (xóa version & hiển thị thông minh ở Kho truyện):**
   - **Vấn đề hiện tại:** Kho truyện (`apps/web/src/app/comics/page.tsx`) đang luôn lấy version số lớn nhất để hiển thị thumbnail/trạng thái. Nếu `v1` đã vẽ/render xong nhưng tạo thêm `v2` chưa sinh ảnh thì ngoài kho truyện bị hiện như chưa có ảnh / chưa render.
   - **Hướng sửa:**
     - **Backend + Frontend:** Thêm API `DELETE /api/v1/comics/:id/versions/:versionId` và nút xóa version (có xác nhận, không cho xóa nếu là version duy nhất hoặc xử lý an toàn) trong trang chi tiết Comic.
     - **Hiển thị Kho truyện:** Ưu tiên lấy ảnh preview/trạng thái render từ **version mới nhất đã có ảnh / đã render** (hoặc hiển thị badge rõ ràng kiểu `v1 đã render · v2 nháp` / cho phép chọn version chính `active/default` để hiển thị ngoài kho).

4. **Đổi vị trí & chiều xếp Toast thông báo trên Frontend:**
   - **Vấn đề hiện tại:** Toast (`apps/web/src/components/ui/ToastProvider.tsx`) đang hiển thị ở góc **dưới-phải**.
   - **Hướng sửa:** Chuyển container toast lên góc **trên-phải** (`top-right`), xếp thứ tự **từ trên xuống dưới** (thông báo mới xuất hiện ở trên cùng hoặc nối xuống dưới rõ ràng, không đè lên header).

