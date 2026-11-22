# Features — Chi Tiết Tính Năng & API Reference

[← Quay lại Trang chủ Wiki](../README.md)

### Tài liệu chuyên sâu từng phân hệ
* [Nhập Câu Chuyện Thủ Công & Quản Lý Story (User Input)](./story-input-and-management.md)
* [Content Intelligence (RSS/URL Collectors, Deduplication & AI Scoring)](./content-intelligence.md)
* [Story Adaptation Engine (LLM Kịch bản & Google Pro Bridge)](./story-adaptation.md)
* [Storyboard Engine (4–24 Panels, Character Links & Versioning)](./storyboard-engine.md)
* [Image Generation & Comic Rendering (SVG + Sharp 1080x1350)](./image-generation-and-rendering.md)
* [Tính Năng Hệ Thống, Giám Sát & Studio Dashboard](./dashboard-and-system.md)

---

## 1. Danh Sách Tính Năng Theo Phân Hệ

### 1.1. Content Intelligence (`DiscoveryModule`)
* **Thu thập từ RSS / Atom Feeds (`POST /discovery/collect/rss`):** Hỗ trợ RSS 2.0 (`<item>`) và Atom (`<entry>`) từ báo điện tử, Reddit (`/.rss`), Google News RSS, Substack, Medium.
* **Thu thập từ Batch URLs (`POST /discovery/collect/urls`):** Bóc tách tiêu đề và nội dung chính từ danh sách URL bài viết bất kỳ.
* **Chuẩn hóa & Khử trùng lặp:** Gỡ bỏ thẻ `<script>`, `<style>`, HTML tags, giải mã HTML entities và đối chiếu trùng lặp bằng `sourceUrl` + `SHA-256 contentHash`.
* **AI Story Scoring:** Chấm điểm tiềm năng comic (`overallScore`, `hookScore`, `visualScore`, `emotionScore`), kiểm tra `safetyPassed`, gắn `tags` và tóm tắt lý do.
* **Discovery Inbox:** Lọc theo điểm tối thiểu (`>= 60`, `>= 75`, `>= 85`), trạng thái duyệt (`PENDING`, `APPROVED`, `REJECTED`), và duyệt chuyển thẳng sang Story Adaptation.

### 1.2. Story Adaptation Engine (`StoriesModule` + `AiModule`)
* **Phân tích cấu trúc kể chuyện:** Trích xuất `Opening Hook`, `Summary`, `Core Conflict`, `Ending`, `Tone`, `Recommended Panel Count` và danh sách `Emotional Beats`.
* **Trích xuất hồ sơ nhân vật (`Character`):** Tự động sinh cấu trúc ngoại hình (`gender`, `ageGroup`, `hairStyle`, `distinctiveFeatures`) và trang phục (`top`, `bottom`, `accessories`, `colors`).
* **Lưu lịch sử thích nghi (`adaptationHistory`):** Không làm mất bản cũ khi chạy AI phân tích lại.
* **Chỉnh sửa & Duyệt (`Checkpoint #2`):** Sửa tay toàn bộ kịch bản trên Dashboard và chốt `StoryStatus = READY`.

### 1.3. Storyboard Engine (`ComicsModule`)
* **Tự động chia 4–24 Panels:** Hỗ trợ câu chuyện dài **10–20 ảnh** theo nhu cầu thực tế.
* **Dữ liệu chi tiết từng Panel:** `sceneDescription`, `actionDescription`, `expressionDescription`, `cameraAngle` (`WIDE_SHOT`, `MEDIUM_SHOT`, `CLOSE_UP`, `OVER_SHOULDER`, `TOP_DOWN`), `background`, `narration`, `dialogue` (tối đa 4 bong bóng/khung, 120 ký tự/bong bóng).
* **Liên kết nhân vật (`PanelCharacter`):** Gán nhân vật xuất hiện trong từng khung tranh.
* **Quản lý phiên bản (`ComicVersion`):** Hỗ trợ tạo `v1`, `v2`, `v3`... song song, chuyển đổi qua lại trên UI.

### 1.4. Character Consistency & Image Engine (`ImagesModule` + `StorageService`)
* **Character Reference Sheet:** Tạo ảnh tham chiếu mẫu cho từng nhân vật (`POST /characters/:id/reference-sheet`).
* **Prompt Builder (`PromptBuilderService`):** Ghép `ArtStyle` + `Character` + `Panel` kèm quy tắc khóa không vẽ chữ.
* **Per-Panel Generation & Regeneration:** Sinh ảnh toàn bộ version hoặc vẽ lại riêng 1 panel (`POST /panels/:id/regenerate`).
* **Lịch sử & Chọn ảnh (`select-asset`):** Giữ lại mọi ảnh đã generate của từng panel (`v1`, `v2`...) và cho phép chọn ảnh hiển thị (`isSelected = true`).
* **Cost Tracking:** Ghi nhận đầy đủ chi phí ước tính/thực tế và số lần thử vào bảng `GenerationJob`.

### 1.5. Comic Rendering & Social Export (`ComicRendererService`)
* **3 Bố cục Social `1080x1350`:**
  * `CAROUSEL`: 1 panel / trang (chuẩn TikTok/Instagram/Facebook Carousel).
  * `GRID`: 4 panels / trang (lưới 2x2).
  * `VERTICAL`: 2 panels / trang (xếp dọc).
* **Vietnamese SVG Typography:** Tự động ngắt dòng tiếng Việt, vẽ khung viền nét tay, hộp lời dẫn viền kép và bong bóng thoại có đuôi trỏ, xuất PNG sắc nét qua `Sharp` (`0đ` AI).

---

## 2. Chế Độ AI Provider & Google Pro Bridge

| Thành phần | Priority Mặc Định | Ghi chú vận hành |
| :--- | :--- | :--- |
| **Text LLM** (`AiService`) | `Gemini` (`gemini-2.5-flash`) → `OpenAI` (`gpt-4o-mini`) → `Fallback` | Chạy miễn phí trên Google AI Studio Free Tier |
| **Image Gen** (`ImageGenerationService`) | `Gemini` (`gemini-2.5-flash-image`) → `OpenAI` (`gpt-image-1`) → `Fallback SVG` | Tự động fallback sang bản vẽ Doodle SVG `0đ` nếu chưa bật Billing |
| **Google Pro Bridge** | Thủ công (`0đ` API) | Nút **Copy Prompt** + **Nạp JSON** trên Dashboard để dùng gói Google Pro cá nhân |

---

## 3. REST API Reference (`/api/v1`)

> Tài liệu tương tác đầy đủ có tại Swagger UI: `http://localhost:4000/api/docs`

### System & Health
* `GET /api/v1/health` — Trạng thái API & kết nối PostgreSQL
* `GET /api/v1/art-styles` — Danh sách phong cách vẽ
* `GET /api/v1/stories/ai-status` — Trạng thái cấu hình LLM providers
* `GET /api/v1/images/status` — Trạng thái cấu hình Image providers

### Content Intelligence (Discovery)
* `GET /api/v1/discovery/candidates?minScore=&decision=&search=` — Danh sách ứng viên
* `POST /api/v1/discovery/collect/rss` — Thu thập từ RSS/Atom Feed
* `POST /api/v1/discovery/collect/urls` — Thu thập từ danh sách URLs
* `POST /api/v1/discovery/candidates/:id/score` — Chấm điểm AI lại (`202`)
* `POST /api/v1/discovery/candidates/:id/decision` — Duyệt (`APPROVED`) hoặc Bỏ qua (`REJECTED`)

### Stories & Adaptation
* `POST /api/v1/stories` | `GET /api/v1/stories` | `GET /api/v1/stories/:id`
* `POST /api/v1/stories/:id/adapt` — Chạy AI chuyển thể (`202`)
* `GET /api/v1/stories/:id/adaptation-prompt` — Lấy prompt cho Google Pro Bridge
* `PATCH /api/v1/stories/:id/adaptation` — Lưu chỉnh sửa kịch bản & nhân vật
* `POST /api/v1/stories/:id/approve` — Chốt kịch bản (`READY`)

### Comics, Storyboard & Workflows
* `POST /api/v1/comics` — Tạo Comic & chạy Storyboard AI (`202`)
* `GET /api/v1/comics` | `GET /api/v1/comics/:id`
* `POST /api/v1/comics/:id/versions` — Tạo `ComicVersion` mới (`202`)
* `GET /api/v1/comics/:id/storyboard-prompt` — Lấy Storyboard prompt cho Google Pro Bridge
* `PUT /api/v1/comics/:id/versions/:versionId/panels` — Lưu chỉnh sửa các panel
* `POST /api/v1/comics/:id/versions/:versionId/approve` — Chốt toàn bộ panel (`APPROVED`)
* `POST /api/v1/comics/:id/approve` — Duyệt xuất bản Comic (`ComicStatus = APPROVED`)
* `GET /api/v1/workflows/:id` — Theo dõi trạng thái workflow

### Images, Rendering & Assets
* `POST /api/v1/characters/:id/reference-sheet` — Tạo Character Reference Sheet (`202`)
* `POST /api/v1/comics/:id/versions/:versionId/generate-images` — Sinh ảnh tất cả panels (`202`)
* `POST /api/v1/panels/:id/regenerate` — Vẽ lại riêng 1 panel (`202`)
* `POST /api/v1/panels/:id/select-asset` — Chọn ảnh hiển thị cho panel
* `POST /api/v1/comics/:id/versions/:versionId/render` — Ghép trang PNG `1080x1350`
* `GET /api/v1/assets/:id/content` — Stream ảnh hiển thị trên UI
* `GET /api/v1/assets/:id/download` — Tải file PNG về máy
