# Phân Tích Chuyên Sâu `AI-Video-Factory` & Đề Xuất Cải Tiến Cho `StoryCanvas AI`

> **Mục đích tài liệu:** Phân tích chi tiết kiến trúc, business model, workflow, cơ chế AI & Automation của dự án tham chiếu [AI-Video-Factory](../AI-Video-Factory/README.md), đối chiếu 1–1 với **StoryCanvas AI** hiện tại và đề xuất các hạng mục nâng cấp cụ thể để AI Agent (**Argon**) đọc và lên plan triển khai.

---

## Phần 1: Phân Tích Chi Tiết Hệ Thống `AI-Video-Factory`

### 1.1. Business Model & Định Hướng Sản Phẩm
`AI-Video-Factory` là một **"Xưởng sản xuất video AI hàng loạt"** phục vụ vận hành nhiều kênh mạng xã hội (**YouTube Shorts, TikTok, Instagram Reels, Facebook Reels**):
* **Từ thủ công đến Unattended Automation:** Hỗ trợ cả người dùng nhập tay trên UI lẫn chạy không cần người giám sát qua API `POST /api/automation/videos` (kết nối với **n8n, Make, Task Scheduler, Hot Trends**).
* **Quản lý theo Channel Preset (`data/channel-presets.json`):** Mỗi kênh có cấu hình cố định: phong cách (style bible), tỉ lệ khung hình (`9:16`), thời lượng clip (`10s`), ngôn ngữ, hashtag mặc định và tối đa 3 ảnh tham chiếu nhân vật/sản phẩm.
* **Đóng gói sẵn sàng xuất bản (`PublishPackage`):** Đầu ra không chỉ là file `.mp4` mà là một gói dữ liệu chuẩn hóa gồm file, metadata, caption, hashtag và kết quả kiểm tra tương thích từng nền tảng.

---

### 1.2. Kiến Trúc & Mô Hình Dữ Liệu (`AI-Video-Factory/prisma/schema.prisma`)

```mermaid
erDiagram
    PROJECT ||--o{ CONTENT : contains
    PROJECT ||--o{ SEQUENCE : owns
    PROJECT ||--o{ GENERATION : tracks
    PROJECT ||--o{ VIDEO_ASSET : stores

    GOOGLE_ACCOUNT ||--o{ GENERATION : "executes_with"
    SEQUENCE ||--o{ GENERATION : "splits_into_scenes"
    GENERATION ||--o{ GENERATION_EVENT : "logs_timeline"
    GENERATION ||--o| VIDEO_ASSET : "produces_clip"
    SEQUENCE ||--o| VIDEO_ASSET : "stitches_final"
```

Các thực thể nổi bật đáng học hỏi:
1. **`GoogleAccount`:** Quản lý nhiều tài khoản Google AI Pro (`account-a`, `account-b`), lưu `profileDir`, `status` (`NOT_CONNECTED`, `CONNECTED`, `EXPIRED`...), `lockStatus` (`AVAILABLE`, `IN_USE`), và `lastKnownFlowCredits` đọc trực tiếp từ UI (không tạo số dư giả).
2. **`Generation` & `GenerationEvent`:**
   * `GenerationStatus` có 13 trạng thái cực chi tiết (`DRAFT`, `QUEUED`, `STARTING_BROWSER`, `CHECKING_ACCOUNT`, `OPENING_FLOW`, `SUBMITTING`, `GENERATING`, `DOWNLOADING`, `PROCESSING`, `COMPLETED`, `FAILED`, `NEEDS_USER_ACTION`, `CANCELLED`).
   * Mọi bước đều ghi vào `GenerationEvent` (bao gồm cả sự kiện tài chính `CREDITS_SPENT`) để làm sổ cái (ledger) theo dõi chi phí thực tế.
   * Có `idempotencyKey` (`@unique`) chống tạo trùng job.
3. **`Sequence` & `VideoAsset`:** Gom `N` cảnh con (`Generation` có `sceneIndex`) thành một video dài, sau đó `ffmpeg` ghép lại thành `VideoAsset` duy nhất (`source = "SEQUENCE"`).

---

### 1.3. Workflow & Cơ Chế AI / Automation

```mermaid
flowchart TD
    TRIG["Trigger: POST /api/automation/videos (x-api-key)<br/>nhận topic / topics[] + presetId"] --> PLAN["Tạo Sequence (PLANNED) + N Generation (DRAFT)"]
    PLAN --> GUARD{"Credit Guard<br/>(assertCanSpend)"}
    GUARD -->|"DRYRUN (0 credit)"| DRY["Flow Agent báo giá -> Từ chối -> Trả báo cáo giá"]
    GUARD -->|"RUN (Đủ ngân sách)"| Q["BullMQ Queue (concurrency = 1)"]
    Q --> W["Worker Playwright (Persistent Browser Profile)"]
    W --> FLOW["Google Flow (Veo 3.1)<br/>Đính kèm ảnh tham chiếu + Flow Agent"]
    FLOW -->|"Lỗi TRƯỚC submit"| FAIL["FAILED (Không tốn credit -> Cho phép chạy lại)"]
    FLOW -->|"Lỗi SAU submit"| NEEDS["NEEDS_USER_ACTION (Dừng Sequence, tránh mất tiền 2 lần)"]
    FLOW -->|"Thành công"| DL["Tải MP4 720p + FFprobe"]
    DL --> STITCH["FFmpeg ghép N clip -> VideoAsset (H.264 + AAC)"]
    STITCH --> PUB["GET /api/videos/:id/publish-package + Bắn Webhook"]
```

#### Điểm đặc sắc trong cách dùng AI & Automation:
1. **Phân tầng chi phí AI (Hybrid API + Web Credits):**
   * Dùng `GEMINI_API_KEY` (rẻ/miễn phí) cho phần chữ (`Content` / `Sequence` scene planner).
   * Dùng **Playwright Persistent Context** (`data/browser-profiles/account-a`) để tận dụng **credits có sẵn của gói Google AI Pro** trên giao diện Google Flow thay vì trả tiền đắt cho Veo API.
2. **Cơ chế Bảo Vệ Chi Phí (`src/lib/sequence/credit-guard.ts`):**
   * **Trần mỗi sản phẩm (`FLOW_MAX_CREDITS_PER_VIDEO`):** Chặn cứng nếu ước tính vượt ngưỡng (mặc định 300).
   * **Ngân sách ngày (`FLOW_DAILY_CREDIT_BUDGET`):** Tính tổng `CREDITS_SPENT` từ `startOfLocalDay()`, chặn nếu vượt trần ngày.
   * **Chế độ `DRYRUN` (0đ):** Chạy thử để biết trước giá và kế hoạch chia cảnh trước khi chi tiền thật.
3. **An toàn khi lỗi (`NEEDS_USER_ACTION` & `RECOVER`):**
   * Nếu lỗi xảy ra *sau* khi đã gửi lệnh sinh media, hệ thống **tuyệt đối không tự retry** (tránh trừ tiền 2 lần) mà dừng chuỗi, chuyển sang `NEEDS_USER_ACTION` và hỗ trợ `RECOVER` (vào lại project tải kết quả đã có) hoặc Import thủ công.
4. **Giám sát chủ động (`flow:health` & Webhook):**
   * `npm run flow:health` kiểm tra định kỳ tình trạng kết nối/số dư tài khoản, trả exit code 1 cho Task Scheduler/Cron và bắn **Webhook** (`notifyWebhook`) khi hoàn tất hoặc lỗi.

---

## Phần 2: So Sánh Đối Chiếu `AI-Video-Factory` vs `StoryCanvas AI`

| Tiêu chí | `AI-Video-Factory` | `StoryCanvas AI` (Hiện tại) | Đánh giá & Cơ hội học hỏi |
| :--- | :--- | :--- | :--- |
| **Định dạng đầu ra** | Video MP4 (Shorts, Reels, TikTok) ghép bằng `ffmpeg` | Comic PNG `1080x1350` (Carousel, Grid 2x2, Vertical) ghép bằng `SVG + Sharp` | StoryCanvas tách chữ tiếng Việt bằng SVG rất chuẩn, chi phí rẻ hơn video rất nhiều |
| **Tìm kiếm nội dung** | Nhận `topic` hoặc `topics[]` từ bên ngoài | **Có sẵn `DiscoveryModule`** (RSS/Atom, Batch URLs, khử trùng SHA-256, AI Scoring 0–100) | **StoryCanvas vượt trội** ở khâu săn tìm & lọc bài từ Internet |
| **Chuyển thể & Chia cảnh** | Dùng Gemini chia cảnh hoặc giao cho `Flow Agent` | **Có sẵn 2 bước tách biệt** (`StoryAdaptation` + `Storyboard` 4–24 panels + `ComicVersion` + `Google Pro Bridge`) | StoryCanvas quản lý phiên bản & kiểm duyệt kịch bản chặt chẽ hơn |
| **Unattended Automation API** | Có `POST /api/automation/videos` (`x-api-key`) + `Channel Preset` + Webhook | **Chưa có** (hiện mới bấm từng bước trên Dashboard) | **Cần bổ sung ngay** để nối RSS/Cron/n8n chạy tự động đầu–cuối |
| **Bảo vệ ngân sách AI (Budget Guard)** | Có `credit-guard.ts` (trần mỗi bài, trần ngày, sổ cái `CREDITS_SPENT`, `DRYRUN`) | Đã lưu `estimatedCost`/`actualCost` trong `GenerationJob`, nhưng **chưa có cơ chế chặn trần ngân sách** | **Cần bổ sung** để tránh cháy ví khi chạy 10–20 ảnh/truyện hàng loạt |
| **Publish Package & Readiness** | Có `getPublishPackage()` & `readiness.ts` kiểm tra chuẩn từng MXH | Mới dừng ở xuất PNG & `ComicStatus = APPROVED` | **Cần bổ sung** để chuẩn bị cho bước auto-post lên TikTok/Facebook/Instagram |
| **Timeline Log & Recovery** | Có `GenerationEvent` + `NEEDS_USER_ACTION` + `RECOVER` | Mới có `WorkflowRun.currentStep` đơn lẻ | **Nên bổ sung** log chi tiết & chặn retry mù quáng khi gọi Image API tốn tiền |
| **Nhà cung cấp tạo ảnh 0đ** | Playwright chạy trên Google AI Pro Web | Mới có Gemini Image (cần Billing), OpenAI và Fallback Doodle SVG | **Nên bổ sung** `CloudflareImageProvider` (`flux-1-schnell` free 15–20 ảnh/ngày) hoặc Playwright Bridge |

---

## Phần 3: Đề Xuất Kế Hoạch Cải Tiến Cho `StoryCanvas AI` (Argon Action Plan)

Dưới đây là **5 hạng mục nâng cấp** sắp xếp theo độ ưu tiên để Argon lập kế hoạch triển khai (tương ứng **Sprint 7: Automation, Cost Guard & Publish Readiness**):

### Đề xuất 1 [P0]: Unattended Automation API, Channel Presets & Webhook
* **Mục tiêu:** Cho phép chạy tự động hoàn toàn từ 1 chủ đề / 1 bài RSS điểm cao → Comic PNG hoàn chỉnh mà không cần bấm tay từng bước (kết nối được với n8n, Make, hoặc Cron nội bộ).
* **Việc cần làm:**
  1. Tạo khái niệm **`ChannelPreset`** (lưu trong DB hoặc JSON config): định nghĩa `artStyleId`, `targetPanelCount` (10–20), `layoutMode` (`CAROUSEL` / `GRID`), `tone`, `language`, `autoApproveMinScore` (VD: bài RSS >= 80 điểm tự động đưa vào sản xuất).
  2. Xây dựng **`POST /api/v1/automation/comics`** (bảo vệ bằng `AUTOMATION_API_KEY` qua header `x-api-key`): nhận `{ topic / storyId / rssUrl, presetId, autostart, dryRunOnly }` và điều phối chuỗi: `Adapt → Storyboard → Generate Images → Render PNG`.
  3. Xây dựng **`GET /api/v1/automation/comics`** (trả tiến độ batch để n8n/scheduler polling) và **`WebhookService`** (`WEBHOOK_URL`) bắn thông báo khi comic hoàn thành hoặc lỗi.

### Đề xuất 2 [P0]: Cost & Budget Guard + Dry-Run Mode
* **Mục tiêu:** Bảo vệ ví tiền khi chạy sinh 10–20 ảnh/truyện tự động.
* **Việc cần làm:**
  1. Tạo `CostGuardService` (học theo `credit-guard.ts`):
     * `AI_MAX_COST_PER_COMIC` (VD: `$1.00`): chặn nếu `targetPanelCount * estimatedCostPerImage` vượt trần.
     * `AI_DAILY_COST_BUDGET` (VD: `$5.00`): cộng tổng `actualCost` của `GenerationJob` từ đầu ngày (local midnight), chặn enqueue nếu vượt ngân sách ngày.
  2. Thêm chế độ **`dryRunOnly: true`** cho phép chạy hết bước Text AI (Adaptation + Storyboard) và trả về **báo giá ước tính** cho `N` panels trước khi gọi Image API.

### Đề xuất 3 [P1]: Publish Readiness & Publish Package Contract
* **Mục tiêu:** Chuẩn hóa đầu ra sẵn sàng cho bước đăng mạng xã hội tự động (hoặc n8n/Buffer/Meta Graph API).
* **Việc cần làm:**
  1. Tạo `src/modules/publish/readiness.ts` (bảng spec chuẩn cho `tiktok_carousel`, `facebook_post`, `instagram_carousel`, `threads`): kiểm tra số lượng trang (`totalPages`), kích thước `1080x1350`, dung lượng file, định dạng PNG/JPG.
  2. Tạo **`GET /api/v1/comics/:id/publish-package`**: trả về danh sách ảnh `COMIC_PAGE` (paths + URLs), `title`, `caption` (tạo từ `summary` + `openingHook`), `hashtags` (từ `metadata.discovery.score.tags`), và mảng `checks[]` (`ok` / `warn` / `fail`).

### Đề xuất 4 [P1]: Workflow Event Timeline & Safe Error Recovery
* **Mục tiêu:** Theo dõi chi tiết từng bước và tuyệt đối không retry mù quáng khi đã gọi Image API tốn tiền.
* **Việc cần làm:**
  1. Thêm bảng `WorkflowEvent` (hoặc lưu mảng timeline events có cấu trúc) ghi lại từng mốc: `ADAPTATION_STARTED`, `STORYBOARD_READY`, `IMAGE_PANEL_3_FAILED`, `RENDER_COMPLETED`.
  2. Phân loại lỗi trong `ImageGenerationProcessor`:
     * Lỗi trước khi gọi API (thiếu prompt, sai config) → `FAILED` (cho phép retry).
     * Lỗi timeout/mạng **sau khi đã gửi request tạo ảnh** → gắn cờ `NEEDS_USER_ACTION` (không tự retry trừ khi user bấm **Regenerate** thủ công).

### Đề xuất 5 [P2]: Bổ Sung Provider Tạo Ảnh Miễn Phí (`Cloudflare Workers AI` + `Upload Panel Image`)
* **Mục tiêu:** Giải quyết bài toán `limit: 0` trên Gemini Free Tier mà không cần bật Billing ngay.
* **Việc cần làm:**
  1. Thêm `CloudflareImageProvider` gọi `@cf/black-forest-labs/flux-1-schnell` (miễn phí **10.000 Neurons/ngày ≈ 15–20 ảnh/ngày**, vượt mức chỉ ~$0.00063/ảnh).
  2. Thêm endpoint **`POST /api/v1/panels/:id/upload-asset`** cho phép người dùng tự upload ảnh vẽ từ gói **Google Pro** trên web vào thẳng panel để hệ thống ghép khung & chèn chữ tiếng Việt.
