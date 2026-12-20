# Kế Hoạch Chi Tiết — Tính Năng 4 (Cách 4): YouTube Comments + Cổng Ingest + Telegram Bot

> Tham chiếu: [stage-1-content-discovery-plan.md](./stage-1-content-discovery-plan.md) — Mục 3, Tính năng 4 (Cách 4).
> Trạng thái: **✅ Đã hoàn tất triển khai**

---

## 1. Mục tiêu & Tổng quan kiến trúc

Mở thêm 3 kênh thu thập mẩu chuyện đời thực cô đọng của giới trẻ Việt (YouTube nhạc buồn, Facebook Confession, Threads, TikTok) và chuẩn hóa toàn bộ về bảng `stories` (`status = "DRAFT"`) trong **Discovery Inbox**:

```mermaid
flowchart LR
  subgraph S1["Nhánh 4A · YouTube Comments"]
    YT["MV Nhạc Buồn VN (URL / Video ID)"] --> YTC["YouTubeCommentsCollector (YouTube Data API v3)"]
  end

  subgraph S2["Nhánh 4B · Cổng Webhook Ingest"]
    N8N["n8n / Apify / Bookmarklet / Script ngoài"] -->|"POST /discovery/ingest (x-api-key)"| ING["DiscoveryIngestService"]
  end

  subgraph S3["Nhánh 4C · Telegram Bot Trực Tiếp (Không cần n8n)"]
    TG["Telegram App trên điện thoại (Copy/Forward bài hay)"] -->|"POST /discovery/telegram/webhook"| TGW["TelegramIngestController"]
    TGW --> ING
  end

  YTC --> PIPE["Dedup + Filter + Auto-Score AI"]
  ING --> PIPE
  PIPE --> DB[("PostgreSQL · Story DRAFT (Discovery Inbox)")]
```

> **Tối ưu thực chiến:** Làm **Telegram Webhook trực tiếp trên NestJS API** (`POST /api/v1/discovery/telegram/webhook`) nên **không bắt buộc cài server n8n** vẫn dùng được Bot Telegram trên điện thoại. Vẫn mở sẵn cổng `POST /api/v1/discovery/ingest` để sau này nối thêm n8n/Apify/Shortcuts nếu cần.

---

## 2. Chi tiết triển khai kỹ thuật

### Phần A — YouTube Sad Song Comments Collector (`YOUTUBE_COMMENTS`)
**Mục tiêu:** Nhập link MV nhạc buồn (Vũ., Hà Anh Tuấn, Đen Vâu, Nhạc Lofi đêm khuya...) → kéo top bình luận kể chuyện tình thật (`likeCount >= 20`, độ dài `>= 120` ký tự) vào Discovery Inbox.

1. **Biến môi trường (`apps/api/.env` & Render):**
   - `YOUTUBE_API_KEY`: Lấy miễn phí trên Google Cloud Console → bật **YouTube Data API v3** → tạo API Key (hạn mức miễn phí 10.000 units/ngày; mỗi lần quét 1 MV chỉ tốn ~1 unit).
2. **Backend:**
   - Tạo `apps/api/src/modules/discovery/engine/collectors/youtube-comments.collector.ts`:
     - Parse tự động các dạng URL YouTube (`youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, hoặc `videoId` thô).
     - Gọi `GET https://www.googleapis.com/youtube/v3/videos?part=snippet&id={videoId}` lấy tiêu đề MV + tên kênh.
     - Gọi `GET https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId={videoId}&order=relevance&textFormat=plainText&maxResults=100`.
     - Lọc bỏ comment quá ngắn (`< minLength`, mặc định `120`), ít tương tác (`likeCount < minLikes`, mặc định `20`), hoặc spam/link (`http://`, `https://`, `sub chéo`).
     - Chuẩn hóa thành `CollectedItem` (`sourceType: "YOUTUBE_COMMENTS"`, `engagementScore: likeCount`).
   - Thêm `"YOUTUBE_COMMENTS"` vào `CollectorSourceType` (`apps/api/src/modules/discovery/engine/types.ts`).
   - Đăng ký `new YoutubeCommentsCollector(fetchImpl)` trong `apps/api/src/modules/discovery/engine/collectors/collector-registry.ts`.
   - Thêm endpoint `POST /api/v1/discovery/collect/youtube-comments` trong `discovery.controller.ts` & `discovery.service.ts`.
3. **Frontend (`apps/web/src/features/discovery/components/SourcesManager.tsx`):**
   - Trong form **Thêm nguồn mới**: thêm lựa chọn **`YouTube Comments`** (Link MV YouTube, Min Likes, Min ký tự).
   - Tab lọc **Nguồn đã lưu** (`ALL` · `RSS` · `REDDIT`) sẽ tự động hiện thêm tab **`YOUTUBE_COMMENTS`**.

---

### Phần B — Cổng Webhook Ingest Song Song (`POST /api/v1/discovery/ingest`)
**Mục tiêu:** Cổng HTTP chuẩn bảo vệ bằng `x-api-key` để mọi tool ngoài (n8n, Make, Zapier, Apple Shortcuts, Chrome Bookmarklet, Apify) đẩy truyện vào Pengu.

1. **Biến môi trường:**
   - `DISCOVERY_INGEST_API_KEY`: Chuỗi bí mật tự tạo (VD: `pengu_ingest_...`).
2. **Endpoint:** `POST /api/v1/discovery/ingest`
   - Header bắt buộc: `x-api-key: <DISCOVERY_INGEST_API_KEY>` (trả `401 Unauthorized` nếu sai hoặc chưa cấu hình).
   - Payload hỗ trợ cả 1 bài lẫn mảng nhiều bài:
     ```json
     {
       "sourceName": "Threads - Tâm sự",
       "category": "tinh-yeu",
       "autoScore": true,
       "items": [
         {
           "title": "5 năm bên nhau chỉ còn lại một tin nhắn",
           "originalText": "Nội dung câu chuyện...",
           "sourceUrl": "https://threads.net/...",
           "author": "@user123",
           "engagementScore": 1500
         }
       ]
     }
     ```
   - Chạy qua pipeline chuẩn: **Dedup (URL + SHA-256 hash) → Lưu `Story DRAFT` → Đẩy BullMQ AI chấm điểm**.

---

### Phần C — Telegram Bot "Thấy Hay Là Lưu" (Direct Webhook — không cần n8n)
**Mục tiêu:** Lướt Facebook / Threads / TikTok trên điện thoại thấy bài hay → Copy dán hoặc gửi link vào Bot Telegram cá nhân → Bot lưu thẳng vào Pengu Inbox và nhắn lại xác nhận.

1. **Biến môi trường:**
   - `TELEGRAM_BOT_TOKEN`: Tạo bot miễn phí qua `@BotFather` trong 1 phút.
   - `TELEGRAM_ALLOWED_CHAT_IDS`: Chat ID cá nhân của bạn (phẩy ngăn cách nếu nhiều ID) để chặn người lạ.
   - `TELEGRAM_WEBHOOK_SECRET`: Secret token cho header `x-telegram-bot-api-secret-token`.
2. **Endpoint:** `POST /api/v1/discovery/telegram/webhook`
   - Xác thực `x-telegram-bot-api-secret-token` và `chat.id`.
   - Hỗ trợ 2 kiểu tin nhắn:
     - **Văn bản thuần:** Dòng đầu làm tiêu đề, phần dưới làm nội dung → lưu thẳng vào Inbox + AI chấm điểm.
     - **Đường link bài viết:** Tự gọi `ArticleExtractor` / Jina Reader bóc full bài báo rồi lưu vào Inbox.
   - Nhắn lại qua Telegram `sendMessage` báo trạng thái (đã lưu / trùng lặp / số ký tự).
3. **UI cấu hình (`06 Hệ thống → Bộ lọc thu thập`):**
   - Hiển thị trạng thái `YouTube API`, `Ingest API Key`, `Telegram Bot` + nút copy lệnh `setWebhook` cho Telegram và lệnh `curl` mẫu cho n8n.

---

## 3. Kế hoạch kiểm thử (Verification)

1. **Unit Tests (`apps/api/src/modules/discovery/engine/collector.spec.ts`):**
   - `YoutubeCommentsCollector`: parse nhiều dạng URL YouTube, lọc comment ngắn/ít like/spam, map đúng `CollectedItem`.
   - `POST /discovery/ingest`: chặn sai `x-api-key`, nhận 1 item & batch nhiều items, chống trùng lặp.
   - `TelegramWebhook`: chặn chat ID lạ, nhận văn bản thuần & nhận URL.
2. **Typecheck:** `pnpm typecheck:api` và `pnpm typecheck:web` đạt 0 lỗi.

---

## 4. Lộ trình chia 3 commit khi triển khai

1. `feat(discovery): add YouTube sad-song comments collector and UI source form` (~2h)
2. `feat(discovery): add API-key protected webhook ingest endpoint for n8n and external tools` (~1.5h)
3. `feat(discovery): add direct Telegram bot webhook ingest and status panel` (~1.5h)
