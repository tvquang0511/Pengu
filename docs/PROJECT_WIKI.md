# StoryCanvas AI — Project Wiki & System Overview

> Tài liệu tổng hợp kiến trúc, pipeline nghiệp vụ, luồng xử lý kỹ thuật và toàn bộ tính năng hiện có của **StoryCanvas AI** (hoàn thiện Sprint 1 → Sprint 6).

---

## 1. Overview (Tổng quan dự án)

**StoryCanvas AI** là hệ thống tự động hóa theo mô hình **Hybrid AI (AI làm việc nặng + Con người kiểm duyệt)** giúp biến các câu chuyện đời thường (tự nhập hoặc tự động thu thập từ Internet) thành bộ truyện tranh ngắn (**10–20 panels**, khổ chuẩn mạng xã hội `1080x1350`) với nét vẽ nhất quán và lời thoại tiếng Việt sắc nét.

### Kiến trúc hệ thống (Monorepo)
* **`apps/web` (`@storycanvas/web`, Port `3000`):** Giao diện Studio Dashboard xây dựng bằng **Next.js + TypeScript + Tailwind CSS**.
* **`apps/api` (`@storycanvas/api`, Port `4000`):** Backend REST API (`/api/v1`) và Background Workers xây dựng bằng **NestJS + Prisma 7 + BullMQ + Sharp**.
* **`packages/contracts` (`@storycanvas/contracts`):** Thư viện chia sẻ Zod validation schemas, TypeScript DTOs và Enums giữa Frontend & Backend.
* **Infrastructure (Docker Compose):**
  * **PostgreSQL 17:** Lưu trữ dữ liệu nghiệp vụ, trạng thái workflow, lịch sử phiên bản và chi phí AI (10 bảng).
  * **Redis 7.4:** Lưu trạng thái hàng đợi xử lý nền (**BullMQ** với 4 queues: `story-scoring`, `story-adaptation`, `comic-generation`, `image-generation`).
  * **Local Storage (`./storage`):** Lưu trữ file ảnh binary (Character Sheets, Panel Artworks, Rendered Comic PNGs); DB chỉ lưu `storageKey` và metadata.

---

## 2. Pipeline Tổng Thể & 5 Điểm Kiểm Duyệt (Human Checkpoints)

Toàn bộ sản phẩm vận hành theo pipeline **5 chặng liên hoàn**, tách biệt **chữ tiếng Việt** khỏi **ảnh vẽ của AI** để đảm bảo không lỗi font và có thể sửa lời thoại không tốn phí:

```mermaid
flowchart TD
    S1["1. Content Intelligence<br/>(RSS / URLs -> Lọc trùng -> Gemini Chấm điểm)"]
    CP1(["👤 Checkpoint #1: Duyệt bài viết tiềm năng"])
    S2["2. Story Adaptation Engine<br/>(Gemini đọc & trích xuất Hook, Conflict, Ending, Nhân vật)"]
    CP2(["👤 Checkpoint #2: Sửa & Duyệt kịch bản (READY)"])
    S3["3. Storyboard Engine<br/>(Gemini chia 10–20 Panels, góc máy, lời dẫn & thoại)"]
    CP3(["👤 Checkpoint #3: Sửa thoại, Versioning & Chốt Storyboard"])
    S4["4. Image Generation Engine<br/>(Character Sheet + Prompt Builder -> Ảnh không chữ)"]
    CP4(["👤 Checkpoint #4: Duyệt ảnh / Regenerate riêng từng Panel"])
    S5["5. Comic Rendering Engine<br/>(SVG + Sharp đóng khung, chèn thoại tiếng Việt 1080x1350)"]
    CP5(["👤 Checkpoint #5: Xem trước, Tải PNG & Duyệt Xuất Bản"])

    S1 --> CP1 --> S2 --> CP2 --> S3 --> CP3 --> S4 --> CP4 --> S5 --> CP5
```

---

## 3. System Flow (Luồng xử lý kỹ thuật)

### 3.1. Luồng xử lý bất đồng bộ (API → Queue → Worker → Polling)
Các tác vụ gọi AI (chấm điểm, viết kịch bản, chia storyboard, vẽ ảnh) đều không chạy trực tiếp trong HTTP request để tránh timeout:

```mermaid
sequenceDiagram
    participant UI as Next.js Dashboard
    participant API as NestJS API (/api/v1)
    participant DB as PostgreSQL (Prisma)
    participant Q as Redis / BullMQ
    participant W as Worker Processor
    participant AI as Gemini / OpenAI / SVG Fallback

    UI->>API: Gửi yêu cầu (POST /adapt, /comics, /generate-images...)
    API->>DB: Lưu trạng thái QUEUED / PENDING
    API->>Q: Đẩy Job vào hàng đợi Redis
    API-->>UI: Trả về ngay HTTP 202 Accepted

    W->>Q: Lấy Job ra xử lý nền
    W->>AI: Gọi LLM hoặc Image Provider (kèm Fallback an toàn)
    AI-->>W: Trả về JSON chuẩn Zod hoặc Binary PNG
    W->>DB: Lưu kết quả, Assets & Chi phí (GenerationJob)

    UI->>API: Tự động Polling mỗi 1.5s - 2s
    API->>DB: Đọc trạng thái mới nhất
    API-->>UI: Cập nhật kết quả lên màn hình
```

### 3.2. Cơ chế Dual-Mode & Fallback (Tiết kiệm & Chống gián đoạn)
* **Text LLM (`AiService`):** Ưu tiên **Gemini API** (`gemini-2.5-flash` miễn phí trên Free Tier) → **OpenAI API** (`gpt-4o-mini`) → **Fallback Offline** (phân tích deterministic khi không có mạng/key).
* **Google Pro Bridge:** Ở bước Chuyển thể kịch bản và Chia Storyboard, hệ thống có nút **Copy Prompt** để bạn dán trực tiếp vào gói **Google Pro** trên web rồi dán JSON ngược lại vào Dashboard (`0đ` API).
* **Image Generation (`ImageGenerationService`):** Hỗ trợ **Gemini Native Image** (`gemini-2.5-flash-image`), **OpenAI Image** (`gpt-image-1`), và **Fallback Doodle SVG (`0đ`)** (tự vẽ nhân vật tối giản bằng SVG → PNG qua Sharp khi chưa bật Billing).

---

## 4. Features (Danh sách tính năng chi tiết theo Module)

### A. Content Intelligence (`DiscoveryModule`)
* **Thu thập đa nguồn:**
  * Đọc và parse **RSS 2.0 / Atom Feeds** (VnExpress, Reddit `/.rss`, Google News RSS, Substack, Medium...).
  * Bóc tách nội dung bài viết từ danh sách **URLs** dán theo lô.
* **Làm sạch & Khử trùng lặp:** Tự động gỡ thẻ HTML/script/entities và kiểm tra trùng theo `sourceUrl` + `SHA-256 contentHash`.
* **AI Story Scoring:** Chấm điểm `0–100` theo 3 tiêu chí (`Hook`, `Visual`, `Emotion`), kiểm tra an toàn (`safetyPassed`), gắn tags và viết lý do gợi ý.
* **Discovery Inbox:** Lọc theo điểm tối thiểu (`>= 60`, `>= 75`, `>= 85`), trạng thái (`PENDING`, `APPROVED`, `REJECTED`), và nút **Chọn & Chuyển Thể** đẩy thẳng sang bước Adaptation.

### B. Story Adaptation Engine (`StoriesModule` + `AiModule`)
* **Phân tích cấu trúc truyện:** Tự động trích xuất `Opening Hook`, `Summary`, `Core Conflict`, `Ending` và chuỗi nhịp cảm xúc (`Emotional Beats`: `HOOK`, `SETUP`, `ESCALATION`, `CLIMAX`, `PUNCHLINE`).
* **Trích xuất nhân vật:** Tự động tạo hồ sơ nhân vật trong bảng `Character` gồm ngoại hình cố định (`hairStyle`, `distinctiveFeatures`) và trang phục (`top`, `bottom`, `colors`).
* **Human Review & Versioning:** Chỉnh sửa trực tiếp trên UI, tự động lưu bản cũ vào `adaptationHistory` khi chạy lại AI, và chốt trạng thái `READY`.

### C. Storyboard Engine (`ComicsModule`)
* **Chia 4–24 Panels tự động:** Sinh chi tiết từng khung tranh (`sceneDescription`, `actionDescription`, `expressionDescription`, `cameraAngle`, `background`, `narration`, `dialogue`).
* **Liên kết nhân vật theo từng khung:** Tự động gán `PanelCharacter` cho từng panel.
* **Quản lý phiên bản (`ComicVersion`):** Cho phép tạo `v1`, `v2`, `v3`... không ghi đè bản cũ.
* **Storyboard Editor:** Thêm/xóa panel, đổi góc máy, sửa lời dẫn & bong bóng thoại tiếng Việt (giới hạn 120 ký tự/bong bóng để chống tràn khung) và chốt duyệt (`PanelStatus = APPROVED`).

### D. Character Consistency & Image Engine (`ImagesModule` + `StorageService`)
* **Character Reference Sheet:** Tạo và lưu ảnh tham chiếu nhân vật (`CharacterReference`).
* **Prompt Builder khóa phong cách:** Tự động ghép `ArtStyle` + `Character` + `Panel` kèm quy tắc tuyệt đối không vẽ chữ vào tranh.
* **Per-Panel Generation & Regeneration:** Sinh ảnh cho toàn bộ version hoặc bấm **Regenerate Panel** để vẽ lại **duy nhất 1 khung bị lỗi**, giữ lịch sử ảnh (`v1`, `v2`...) và chọn lại ảnh ưng ý (`select-asset`).
* **Cost Tracking:** Ghi nhận mọi lượt gọi vào bảng `GenerationJob` (`provider`, `modelName`, `attemptNumber`, `estimatedCost`, `actualCost`).

### E. Comic Rendering & Social Export (`ComicRendererService`)
* **3 Bố cục chuẩn Social (`1080x1350`):**
  * `CAROUSEL` (1 panel/trang — tối ưu cho truyện 10–20 khung đăng TikTok/Facebook/Instagram).
  * `GRID` (lưới 2x2 — 4 panels/trang).
  * `VERTICAL` (2 panels xếp dọc/trang).
* **Vietnamese SVG Typography & Sharp Compositing:** Vẽ khung viền nét tay, hộp lời dẫn viền kép và bong bóng thoại tiếng Việt có dấu sắc nét (tự động ngắt dòng), xuất file PNG và cho phép **Tải PNG** từng trang ngay lập tức.

---

## 5. Danh mục API Chính (`/api/v1`)

| Nhóm | Endpoints chính | Chức năng |
| :--- | :--- | :--- |
| **System** | `GET /health`, `GET /art-styles`, `GET /stories/ai-status`, `GET /images/status` | Kiểm tra DB, ArtStyle & trạng thái LLM/Image Providers |
| **Discovery** | `GET /discovery/candidates`, `POST /discovery/collect/rss`, `POST /discovery/collect/urls`, `POST /discovery/candidates/:id/score`, `POST /discovery/candidates/:id/decision` | Thu thập, khử trùng, chấm điểm & duyệt bài nguồn |
| **Stories** | `POST /stories`, `GET /stories`, `GET /stories/:id`, `POST /stories/:id/adapt`, `GET /stories/:id/adaptation-prompt`, `PATCH /stories/:id/adaptation`, `POST /stories/:id/approve` | Quản lý truyện, chạy AI chuyển thể, sửa & duyệt kịch bản |
| **Storyboard** | `POST /comics`, `GET /comics`, `GET /comics/:id`, `POST /comics/:id/versions`, `GET /comics/:id/storyboard-prompt`, `PUT /comics/:id/versions/:versionId/panels`, `POST /comics/:id/versions/:versionId/approve`, `GET /workflows/:id` | Tạo Comic, quản lý `ComicVersion`, sửa & chốt Storyboard |
| **Images & Render** | `POST /characters/:id/reference-sheet`, `POST /comics/:id/versions/:versionId/generate-images`, `POST /panels/:id/regenerate`, `POST /panels/:id/select-asset`, `POST /comics/:id/versions/:versionId/render`, `POST /comics/:id/approve`, `GET /assets/:id/content`, `GET /assets/:id/download` | Sinh ảnh nhân vật/panel, regenerate từng panel, ghép trang PNG & tải về |

---

## 6. Hướng dẫn chạy nhanh (Quick Start)

```powershell
# 1. Khởi động Docker PostgreSQL & Redis
pnpm infra:up

# 2. Đồng bộ Prisma Schema (lần đầu hoặc khi đổi schema)
pnpm db:migrate

# 3. Chạy Backend (Port 4000) & Frontend (Port 3000)
pnpm dev:api
pnpm dev:web

# 4. Chạy bộ kiểm thử tự động (7 test files / 10 tests)
pnpm --filter @storycanvas/api test
```

* **Studio Dashboard:** `http://localhost:3000`
* **Swagger API Docs:** `http://localhost:4000/api/docs`
* **Prisma Studio (Xem Database):** `pnpm db:studio`
