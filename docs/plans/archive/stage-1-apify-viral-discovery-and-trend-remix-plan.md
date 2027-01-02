# Kế Hoạch Chi Tiết — Săn Nội Dung Viral Đa Nền Tảng Với Apify (Async Webhook + FB Confession + TikTok/IG Trend Remix)

> Tham chiếu: Mở rộng Giai đoạn 1 ([stage-1-content-discovery-plan.md](./stage-1-content-discovery-plan.md)).
> Phạm vi bản này (**Phase 1 + Phase 2**): Kết hợp **Phương án 3 (Async Trigger & Webhook)** + **Phương án 1 (Direct Story cho Facebook Confession)** + **Phương án 2 (Viral Trend & Hook Radar → AI Remix cho TikTok/Instagram)** + **Phương án 4 (Competitor Outlier Radar — Săn bài nổ view ≥ 2.5x của kênh đối thủ)**.
> Trạng thái: **✅ Đã hoàn tất triển khai (cả Phase 1 & Phase 2)**

---

## 1. Kiến trúc tổng thể (Không bao giờ treo Render Free, chạy được cả ở Localhost)

Một job cào TikTok / Instagram / Facebook trên Apify thường chạy mất **30–120 giây**. Để **Render Free** không bị timeout HTTP và không tốn RAM chờ đợi, đồng thời vẫn test mượt trên **`localhost:4000`** (nơi Apify không gọi ngược webhook vào được), hệ thống dùng kiến trúc **Async Run + Dual Delivery (Webhook trên Prod / Pull Dataset ở Local)**:

```mermaid
flowchart TB
  subgraph TRIGGER["1. Kích hoạt (2 cách)"]
    UI["Bấm 'Quét Apify' trên Pengu Web"] -->|"POST /v2/acts/:actorId/runs (waitForFinish=0)"| APIFY["Apify Cloud Platform ($5 Free/tháng)"]
    CRON["Lịch hẹn tự động trên Apify Schedule (06:00 sáng)"] --> APIFY
  end

  subgraph DELIVERY["2. Nhận kết quả (Dual Mode)"]
    APIFY -->|"Production: Ad-hoc / Saved Webhook"| WH["POST /api/v1/discovery/apify/webhook"]
    UI2["Localhost / Thủ công: Bấm 'Đồng bộ Run'"] -->|"POST /api/v1/discovery/sources/:id/sync-apify"| SYNC["Fetch Dataset /v2/datasets/:id/items"]
  end

  WH --> NORM["3. ApifyDatasetNormalizer + Lọc ngưỡng Viral"]
  SYNC --> NORM

  NORM -->|"Mode A: DIRECT_STORY (FB Confession chữ dài)"| INBOX[("PostgreSQL · stories (DRAFT) -> Discovery Inbox")]
  NORM -->|"Mode B: TREND_RADAR (TikTok / IG caption + top comments)"| LLM1["FIT-AI (Qwen-27B) · Đúc kết 3-5 Trend Briefs"]

  LLM1 --> TRENDS[("PostgreSQL · viral_trend_briefs")]
  TRENDS -->|"Bấm 'Viết Story mới theo Trend' (hoặc Copy Prompt)"| LLM2["FIT-AI (Qwen-27B) + Ngân hàng Motif -> Sáng tác Story gốc 100%"]
  LLM2 --> INBOX
```

---

## 2. Thiết kế Cơ sở dữ liệu (Prisma Schema)

Cập nhật `apps/api/prisma/schema.prisma` (tương thích ngược 100% với dữ liệu hiện tại):

1. **Mở rộng `enum DiscoverySourceType`:**
   ```prisma
   enum DiscoverySourceType {
     RSS
     URLS
     REDDIT
     YOUTUBE_COMMENTS
     YOUTUBE_TRANSCRIPT
     SEED_MATRIX
     APIFY_FB_CONFESSION   // PA1: Lấy thẳng bài tâm sự dài từ Page Confession
     APIFY_TREND_RADAR     // PA2: Quét TikTok / IG / FB ngắn để đúc kết Trend & Hook
     APIFY_COMPETITOR      // PA4 (Phase 2): Theo dõi kênh đối thủ & bắt bài Outlier
   }
   ```

2. **Thêm bảng `ViralTrendBrief` (`viral_trend_briefs`):**
   Lưu trữ các "Bản tin Xu hướng & Công thức Hook" do AI đúc kết từ mỗi đợt quét TikTok/IG, kèm danh sách bài viral gốc để tham khảo:
   ```prisma
   model ViralTrendBrief {
     id                    String   @id @default(uuid()) @db.Uuid
     sourceId              String?  @db.Uuid
     apifyRunId            String?  @db.VarChar(100)
     platform              String   @db.VarChar(30)  // TIKTOK | INSTAGRAM | FACEBOOK
     topicTitle            String   @db.VarChar(300) // VD: "Yêu 5 năm nhưng buông tay đúng ngày sinh nhật"
     emotionalCore         String   @db.Text         // Nỗi đau / mâu thuẫn cảm xúc khiến người xem share mạnh
     hookTemplates         Json     @default("[]")   // string[]: 3 mẫu câu mở đầu Slide 1 đắt giá nhất
     visualMotifs          Json     @default("[]")   // string[]: Vật thể / hình ảnh ẩn dụ gợi ý vẽ tranh
     recommendedVisualMode String   @default("CHARACTER_COMIC") @db.VarChar(40) // CHARACTER_COMIC | SYMBOLIC_ABSTRACT
     hashtags              Json     @default("[]")   // string[]
     viralMetrics          Json     @default("{}")   // { sampleCount, avgViews, maxViews, topShareCount, samplePosts: [{url, snippet, views, likes, shares}] }
     status                String   @default("NEW") @db.VarChar(20) // NEW | USED | ARCHIVED
     generatedCount        Int      @default(0)
     createdAt             DateTime @default(now())
     updatedAt             DateTime @updatedAt

     @@index([status, createdAt])
     @@index([apifyRunId])
     @@map("viral_trend_briefs")
   }
   ```
   - `DiscoverySource.config` sẽ lưu thêm `lastApifyRunId`, `lastDatasetId`, `runStatus` (`RUNNING` | `SUCCEEDED` | `FAILED`) để chống xử lý trùng (`idempotency`) khi webhook bắn lại và hỗ trợ nút **Đồng bộ Run** ở Localhost.

---

## 3. Các Actor Apify chuẩn & Chiến lược tiết kiệm \$5 Free Credit/tháng

Để gói Free **\$5/tháng** của Apify dùng thoải mái cả tháng (ước tính **40–60 lần quét/tháng**), luôn khóa cứng `resultsLimit` vừa đủ trong config mặc định:

| Nền tảng & Mục đích | Actor ID trên Apify | Giới hạn mặc định / lần chạy | Dữ liệu bóc tách chính |
|---|---|---|---|
| **Facebook Confession** (`APIFY_FB_CONFESSION`) | `apify~facebook-posts-scraper` | `resultsLimit: 15` bài mới nhất / Page | `text`, `url`, `likes`, `shares`, `comments`, `time` |
| **TikTok Hashtag / Search** (`APIFY_TREND_RADAR`) | `clockworks~free-tiktok-scraper` *(hoặc `clockworks~tiktok-scraper`)* | `resultsPerPage: 20` video/carousel | `text` (caption), `webVideoUrl`, `playCount`, `diggCount`, `shareCount`, `commentCount`, `hashtags` |
| **Instagram Hashtag / Page** (`APIFY_TREND_RADAR`) | `apify~instagram-scraper` | `resultsLimit: 20` bài Carousel/Reels | `caption`, `url`, `likesCount`, `commentsCount`, `videoViewCount`, `latestComments` (3–5 top comments) |

### Công thức chấm điểm lọc bài Viral thật (`ViralFilter`)
Trước khi đưa vào DB hoặc gửi qua AI, hệ thống tự loại bài rác / bài flop bằng công thức:
- **Facebook Confession:** `text.length >= minLength (250)` **VÀ** `engagementScore = likes + comments * 2 + shares * 4 >= minEngagement (100)`.
- **TikTok:** `playCount >= minViews (10.000)` **HOẶC** `shareCount >= minShares (50)` **HOẶC** tỷ lệ tương tác `(diggCount + commentCount + shareCount * 2) / playCount >= 3.5%`.
- **Instagram:** `likesCount >= minLikes (300)` hoặc bài có bình luận kể chuyện dài.

---

## 4. Chi tiết triển khai Backend (`apps/api/src/modules/discovery/apify/`)

### 4.1. Biến môi trường (`apps/api/.env` & Render)
- `APIFY_API_TOKEN`: Personal API Token lấy trong Apify Console → Settings → Integrations.
- `APIFY_WEBHOOK_SECRET`: Chuỗi bí mật tự đặt để xác thực header `x-apify-webhook-secret` (hoặc query `?secret=...`).
- `PUBLIC_API_URL`: Đã hỗ trợ sẵn (trên Render tự động gắn ad-hoc webhook `https://<render-app>.onrender.com/api/v1/discovery/apify/webhook` ngay trong lúc gọi API start Actor, bạn **không cần cài đặt webhook thủ công** cho từng Actor!).

### 4.2. Các module file cần tạo
1. **`apify.client.ts` (`ApifyClientService`)**:
   - Sử dụng `fetch` chuẩn của Node 22 (không cần cài SDK `apify-client` nặng nề chứa nhiều sub-dependencies).
   - `startActorRun(actorId, input, webhookUrl?)`: Gọi `POST https://api.apify.com/v2/acts/${actorId}/runs?waitForFinish=0` (kèm header `Authorization: Bearer ${token}` và mảng `webhooks` mã hóa base64 cho sự kiện `ACTOR.RUN.SUCCEEDED` / `ACTOR.RUN.FAILED`). Trả ngay `{ runId, defaultDatasetId, status }` trong < 1 giây!
   - `getRunStatus(runId)` & `getDatasetItems(datasetId, limit)`: Gọi `GET https://api.apify.com/v2/datasets/${datasetId}/items?clean=true&format=json`.
2. **`apify-normalizer.util.ts`**:
   - Chuẩn hóa JSON trả về từ 3 Actor khác nhau (`facebook-posts-scraper`, `tiktok-scraper`, `instagram-scraper`) về chung 1 định dạng `NormalizedSocialPost`:
     ```ts
     export interface NormalizedSocialPost {
       platform: "FACEBOOK" | "TIKTOK" | "INSTAGRAM";
       externalId: string;
       url: string | null;
       author: string | null;
       text: string;
       topComments: string[];
       hashtags: string[];
       metrics: { views: number; likes: number; comments: number; shares: number };
       engagementScore: number;
       publishedAt?: string;
     }
     ```
3. **`apify-discovery.service.ts`**:
   - **`triggerSourceRun(sourceId)`**: Đọc `DiscoverySource` → build payload chuẩn cho Actor tương ứng → gọi `startActorRun` → lưu `lastApifyRunId` vào `source.config` → trả trạng thái `RUNNING`.
   - **`ingestDatasetFromRun(sourceId, runId, datasetId)`** *(được gọi tự động bởi Webhook HOẶC khi bấm nút "Đồng bộ Run" ở Localhost)*:
     - Kiểm tra idempotency (nếu `processedRunId === runId` thì bỏ qua).
     - Kéo items từ `datasetId` → chạy `apify-normalizer` + lọc ngưỡng Viral.
     - **Nếu `source.type === "APIFY_FB_CONFESSION"` (Phương án 1):**
       - Chuyển từng bài dài thành `CollectedItem`, chạy qua bộ **Dedup (URL + SHA-256 hash)** sẵn có → lưu vào bảng `stories` (`DRAFT`) → đẩy hàng đợi BullMQ để `Qwen-27B` tự chấm điểm cảm xúc & hình ảnh!
     - **Nếu `source.type === "APIFY_TREND_RADAR"` (Phương án 2):**
       - Gom Top 15–25 bài viral nhất (caption + chỉ số view/share + top comments) → gửi 1 lần duy nhất sang `AiService.synthesizeViralTrends(...)` (`Qwen-27B`) → tạo ra **3–5 bản ghi `ViralTrendBrief`** lưu vào DB!
4. **Mở rộng `AiService` (`apps/api/src/modules/ai/`)**:
   - Prompt 1 — **`viral-trend-synthesis.prompt.ts`**: Phân tích chùm bài MXH đang viral, nhóm theo mạch cảm xúc, rút ra chủ đề cốt lõi, 3 câu Hook mở đầu Slide 1 theo phong cách TikTok Việt Nam, gợi ý vật thể ẩn dụ và đề xuất nên vẽ theo `CHARACTER_COMIC` hay `SYMBOLIC_ABSTRACT`.
   - Prompt 2 — **`trend-story-remix.prompt.ts`**: Nhận 1 `ViralTrendBrief` + (tùy chọn) ghi chú cá nhân / trục Motif từ `SeedMatrix` → sáng tác **1 câu chuyện mới hoàn toàn (450–750 chữ)** không sao chép tên nhân vật hay câu chữ bài gốc, nhưng mở đầu bằng Hook sắc bén và đi đúng mạch cảm xúc đang viral. *(Hỗ trợ cả **Gọi AI API tự động** lẫn **Copy Prompt Remix** dán vào ChatGPT/Gemini Web).*

### 4.3. Các API Endpoints mới trong `DiscoveryController`
- `POST /api/v1/discovery/apify/webhook` — Nhận kết quả tự động từ Apify Cloud (xác thực `APIFY_WEBHOOK_SECRET`).
- `POST /api/v1/discovery/sources/:id/sync-apify` — Kéo thủ công kết quả của `lastApifyRunId` (hoặc nhập `datasetId` bất kỳ từ Apify Console để nạp dữ liệu ngay lập tức ở Localhost).
- `GET /api/v1/discovery/trends` — Lấy danh sách `ViralTrendBrief` (lọc theo `platform`, `status`).
- `POST /api/v1/discovery/trends/:id/generate-story` — Gọi AI (`Qwen-27B` / Gemini) sáng tác 1–3 Story mới từ Trend và đẩy thẳng vào Discovery Inbox.
- `POST /api/v1/discovery/trends/:id/remix-prompt` — Sinh prompt copy-paste để người dùng tự chạy trên ChatGPT / Gemini Web nếu muốn.
- `DELETE /api/v1/discovery/trends/:id` (hoặc `PATCH` đổi `status: "ARCHIVED"`).

---

## 5. Chi tiết Giao diện Web (`apps/web` — Chuẩn Darkroom & Archival Print)

1. **Nâng cấp `SourcesManager.tsx` (`02 Săn truyện → Nguồn đã lưu`):**
   - Trong form **Thêm nguồn mới**, mở rộng ô chọn Loại nguồn:
     - `RSS` (Báo tâm sự VN)
     - `REDDIT` (Chuyện quốc tế Việt hóa)
     - `APIFY_FB_CONFESSION` (**Apify · FB Confession** — nhập danh sách URL Page Confession + Min Tương tác)
     - `APIFY_TREND_RADAR` (**Apify · TikTok / IG Viral Radar** — chọn TikTok hoặc Instagram + nhập Hashtags / URL trang + Min Views/Likes)
   - Trên thẻ nguồn Apify:
     - Nút **`Chạy Apify`** (gửi lệnh chạy ngầm, hiện trạng thái `RUNNING` không đơ trang).
     - Nút **`Đồng bộ kết quả`** (kéo ngay dataset khi chạy ở `localhost` hoặc dán trực tiếp `Dataset ID` có sẵn trên Apify).
   - Các tab lọc (`ALL` · `RSS` · `REDDIT` · `APIFY_FB_CONFESSION` · `APIFY_TREND_RADAR`) tự động hiển thị gọn gàng.

2. **Component mới `ViralTrendRadarPanel.tsx` (Đặt ngay phía trên `Seed Studio` ở trang `02 Săn truyện`):**
   - Hiển thị lưới các thẻ **Bản tin Xu hướng Viral (`Trend Briefs`)**:
     - Header thẻ: Tag nền tảng (`TIKTOK` / `INSTAGRAM`), thông số thực tế (`TB 240K views · Top 4.2K shares`), gợi ý chế độ vẽ (`Doodle Trừu tượng` hoặc `Truyện khóa nhân vật`).
     - Thân thẻ: **Chủ đề cốt lõi**, **Nỗi đau đồng cảm**, danh sách **3 mẫu Hook Slide 1** và expander nhỏ xem link các bài gốc đang viral trên TikTok/IG.
     - Chân thẻ (3 nút vuông đồng bộ):
       1. **`Viết Story từ Trend`** (gọi `Qwen-27B` sinh truyện mới đẩy thẳng vào Inbox bên dưới + Mascot Pengu báo hoàn tất!).
       2. **`Copy Prompt Remix`** (nếu muốn dán sang ChatGPT Web).
       3. **`Lưu trữ`** (ẩn trend đã khai thác xong).

3. **Tab `06 Hệ thống → 03 Bộ lọc thu thập`:**
   - Hiển thị trạng thái kết nối `APIFY_API_TOKEN` (`Ready` / `Missing`) và địa chỉ Webhook URL kèm nút Copy để tiện dán lên Apify Schedule khi muốn hẹn giờ chạy 06:00 sáng hằng ngày.

---

## 6. Thiết kế mở sẵn cho Phase 2 — Phương án 4 (Competitor Outlier Radar)

Nhờ kiến trúc trên, khi bước sang **Phase 2 (Săn bài nổ view của đối thủ)** sẽ cực kỳ nhẹ nhàng:
- Dùng chung `ApifyClientService`, `ApifyDatasetNormalizer` và cổng Webhook đã xây ở Phase 1.
- Chỉ cần thêm bộ tính toán cho nguồn `APIFY_COMPETITOR`:
  - Kéo 20 bài gần nhất của 1 kênh TikTok/IG đối thủ → tính `medianViews` (dùng trung vị thay vì trung bình để không bị 1 bài triệu view làm lệch chuẩn) → gắn cờ mọi bài có `views / medianViews >= 2.5x` là **`VIRAL OUTLIER (2.5x - 10x)`** và đẩy thẳng lên đầu bảng **Viral Trend Radar**!

---

## 7. Kế hoạch kiểm thử & Lộ trình 4 Commit

### Kiểm thử (Verification)
1. **Unit Tests (`apps/api/src/modules/discovery/apify/apify.spec.ts`):**
   - Test `ApifyDatasetNormalizer` với payload JSON mẫu thực tế của cả 3 Actor (Facebook Posts, TikTok Scraper, Instagram Scraper).
   - Test công thức lọc ngưỡng Viral & chống nạp trùng `apifyRunId` (idempotency).
   - Test luồng Webhook chặn sai `APIFY_WEBHOOK_SECRET`.
2. **Typecheck:** `pnpm typecheck:api` và `pnpm typecheck:web` đạt 0 lỗi.
3. **E2E Smoke Test:** Dán `APIFY_API_TOKEN` → quét thử 1 Page FB Confession (vào thẳng Inbox) và 1 Hashtag TikTok `#tamsu` (sinh ra 3 Trend Briefs → bấm **Viết Story từ Trend** → ra truyện mới trong Inbox).

### Thứ tự 4 Commit gọn gàng khi triển khai
1. **Commit 1:** `feat(discovery): add Prisma ViralTrendBrief model and Apify async client + dataset normalizer` *(Hạ tầng PA3)*
2. **Commit 2:** `feat(discovery): support APIFY_FB_CONFESSION direct story ingestion and webhook/sync endpoints` *(PA3 + PA1)*
3. **Commit 3:** `feat(discovery): add AI viral trend synthesis and trend-to-story remix engine` *(Backend PA2)*
4. **Commit 4:** `feat(web): add Apify source manager controls and Viral Trend Radar remix studio` *(Frontend PA1 + PA2 + PA3)*
