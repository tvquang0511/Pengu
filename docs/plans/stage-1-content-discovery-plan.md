# Kế Hoạch Chi Tiết Công Đoạn 1: Tìm Kiếm & Sáng Tạo Nguồn Truyện Ngắn Cảm Xúc

[← Quay lại Trang chủ Wiki](../README.md) | [← Tài liệu Content Intelligence hiện tại](../features/content-intelligence.md)

> **Định hướng nội dung trọng tâm (Content Niche):**
> Tập trung vào **truyện đọc ngắn giàu cảm xúc**: chuyện tình chàng trai và cô gái, tình yêu lỡ dở, sự bất hạnh, nghịch cảnh, hoàn cảnh éo le, hy sinh thầm lặng, hối tiếc muộn màng — định dạng cực kỳ cuốn hút cho truyện tranh đọc lướt `10–20` khung (`1080×1350`).

---

## 1. Quyết Định Kiến Trúc: Có Nên Tách Riêng Thành 1 Service Để Tái Sử Dụng?

### Khuyến nghị: **KHÔNG tách Microservice chạy riêng lúc này — HÃY tách thành Package độc lập `packages/content-collector`**

| Phương án | Ưu điểm | Nhược điểm | Đánh giá cho hiện tại |
| :--- | :--- | :--- | :---: |
| **1. Viết dính chặt trong `apps/api/src/modules/discovery`** | Nhanh lúc đầu | Dính chặt NestJS + Prisma + logic Comic, muốn mang sang dự án khác phải cắt gọt lại từ đầu | Không tối ưu |
| **2. Tách hẳn Microservice riêng (chạy server/port/DB riêng)** | Độc lập hoàn toàn về hạ tầng | Phải nuôi 2 server, 2 DB/env, gọi API nội bộ rườm rà, tốn gấp đôi công debug khi làm 1 mình | Quá nặng lúc này |
| **3. Tách thành thư viện `packages/content-collector` trong Monorepo** *(Khuyên dùng)* | • **Code TypeScript thuần** (không dính NestJS, không dính Prisma).<br/>• Mang sang dự án khác (làm Video TikTok, Podcast AI, Web đọc truyện...) chỉ cần copy/import package.<br/>• Tương lai muốn biến thành Microservice riêng chỉ mất 30 phút bọc Fastify/NestJS bên ngoài. | Gần như không có (vì `pnpm-workspace.yaml` đã hỗ trợ sẵn `packages/*`) | **Tối ưu nhất** |

### Sơ đồ phân tách để tái sử dụng 100%

```mermaid
flowchart TB
    subgraph ReusablePkg["packages/content-collector (Thư viện độc lập - Tái sử dụng mọi dự án)"]
        C1["Tính năng 1: Báo Tâm sự VN<br/>(RSS + Mozilla Readability)"]
        C2["Tính năng 2: Reddit Tâm sự Quốc tế<br/>(Reddit JSON Collector)"]
        C3["Tính năng 3: Ngân hàng Motif<br/>(Story Seed Matrix Builder)"]
        C4["Tính năng 4: YouTube Comments<br/>(Bình luận MV nhạc buồn)"]
        C5["Tính năng 5: YouTube Transcript<br/>(Radio / Kể chuyện đêm khuya)"]
        DEDUP["Bộ chuẩn hóa & Khử trùng<br/>(Clean URL, SHA-256, Title Similarity, Pre-Filter)"]
    end

    subgraph ExternalFlow["Luồng ngoài chạy song song"]
        TG["Telegram Bot cá nhân<br/>(Copy/Forward chuyện hay)"]
        N8N["n8n + RSSHub / Apify<br/>(FB Confession, Threads)"]
    end

    subgraph StoryCanvasApp["apps/api (StoryCanvas Backend - Lớp điều phối mỏng)"]
        INGEST["DiscoveryModule<br/>(Lưu Sources, Gọi Collector, Nhận Webhook Ingest)"]
        AI["AiService<br/>(Việt hóa + Chấm điểm cảm xúc v2.0)"]
        DB[("PostgreSQL: bảng stories<br/>(Discovery Inbox)")]
    end

    C1 & C2 & C3 & C4 & C5 --> DEDUP
    DEDUP -->|"Trả về CollectedItem[] chuẩn"| INGEST
    TG & N8N -->|"POST /api/v1/discovery/ingest"| INGEST
    INGEST --> AI --> DB
```

---

## 2. Tổng Hợp Toàn Bộ Công Cụ Cần Sử Dụng

| Nhóm việc | Công cụ / Thư viện cụ thể | Cài ở đâu | Chi phí | Vai trò chính |
| :--- | :--- | :--- | :---: | :--- |
| **Bóc sạch nội dung bài báo** | `@mozilla/readability` + `linkedom` | `packages/content-collector` | 0đ | Mở link bài báo lấy trọn vẹn câu chuyện tâm sự dài, loại sạch quảng cáo/menu/rác HTML (nhẹ hơn JSDOM rất nhiều). |
| **Fallback đọc web động** | **Jina Reader** (`https://r.jina.ai/<url>`) | Gọi HTTP `fetch` | 0đ (gói cơ bản) | Dự phòng khi gặp trang báo chặn fetch thường hoặc render bằng JS. |
| **Đọc RSS / Atom XML** | `fast-xml-parser` *(hoặc parser sẵn có)* | `packages/content-collector` | 0đ | Đọc chuẩn xác mọi định dạng RSS 2.0 / Atom và thẻ `<content:encoded>`. |
| **Lấy chuyện Reddit** | **Reddit Public JSON Endpoint** (`fetch` chuẩn) | `packages/content-collector` | 0đ | Lấy top bài tâm sự tình cảm quốc tế mà không cần đăng ký OAuth phức tạp. |
| **Lấy bình luận nhạc buồn** | **YouTube Data API v3** (`commentThreads.list`) | `packages/content-collector` | 0đ (10.000 quota/ngày) | Hút những câu chuyện tình thật cực ngắn, cực chạm dưới các MV nhạc buồn Việt Nam. |
| **Lấy phụ đề Radio kể chuyện** | `youtube-transcript` *(npm)* | `packages/content-collector` | 0đ | Bóc toàn bộ lời kể từ các video Blog Radio / Podcast tâm sự trên YouTube. |
| **Mở rộng MXH không có RSS** | **RSSHub** (`diygod/rsshub` Docker) | `docker-compose.yml` *(tùy chọn)* | 0đ | Biến kênh Telegram sưu tầm tản văn, Threads... thành link RSS chuẩn. |
| **Gom bài thủ công & FB/Threads** | **n8n** (`n8nio/n8n` Docker) + **Telegram Bot** + **Apify** | Ngoài / Docker riêng | 0đ (free tier) | Cào Facebook Confession/Threads định kỳ hoặc nhận tin nhắn bạn forward từ điện thoại đẩy vào StoryCanvas. |
| **Dịch / Việt hóa & Chấm điểm** | `AiService` sẵn có (Gemini Free Tier / OpenAI) | `apps/api` | 0đ (với Gemini Flash free) | Bản địa hóa chuyện ngoại sang bối cảnh Việt Nam + chấm điểm độ chạm cảm xúc. |

---

## 3. Lộ Trình Đi Từng Tính Năng Một (Feature-by-Feature)

> **Nguyên tắc triển khai:** Làm dứt điểm từng tính năng từ **Tính năng 0 → Tính năng 6**. Xong tính năng nào là test chạy thật, ra dữ liệu thật trong DBeaver / Dashboard ngay tính năng đó rồi mới sang tính năng tiếp theo.

---

### Tính năng 0: Dựng Khung `packages/content-collector` & Quản Lý Nguồn Tin (~4 giờ)
**Mục tiêu:** Tạo thư viện độc lập `@storycanvas/content-collector`, bộ khử trùng thông minh và bảng quản lý danh sách nguồn tin (`DiscoverySource`) để không phải nhập lại link bằng tay mỗi lần quét.

- **Công cụ sử dụng:** TypeScript, `zod` (đã có), `node:crypto` (đã có), Prisma 7 (đã có).
- **Những gì sẽ xây dựng:**
  1. Khởi tạo `packages/content-collector` với chuẩn đầu ra chung `CollectedItem` (`title`, `rawText`, `cleanUrl`, `contentHash`, `sourceType`, `sourceName`, `author?`, `engagementScore?`, `language`).
  2. Bộ lọc dùng chung (`normalizer & deduplicator`):
     - Cắt đuôi tracking URL (`utm_*`, `fbclid`, `ref`...).
     - Khử trùng 3 lớp: trùng `cleanUrl` + trùng `SHA-256` + trùng tiêu đề gần đúng (`Jaccard similarity >= 0.8`).
     - Lọc rác trước khi tốn AI (`minChars >= 150`, chặn `blacklistKeywords`: quảng cáo, tuyển dụng, khuyến mãi...).
  3. Tạo bảng `discovery_sources` trong Prisma + API `GET/POST/PATCH/DELETE /api/v1/discovery/sources` và nút `POST /api/v1/discovery/sources/:id/run` / `run-all`.
- **Kết quả kiểm chứng ngay:** Thêm/sửa/bật-tắt nguồn trong DB, test bộ lọc chặn URL trùng và bài rác.

---

### Tính năng 1 (Cách 1): Thu Thập Chuyên Mục "Tâm Sự" Báo Việt + Bóc Trọn Bài Dài (~4 giờ)
**Mục tiêu:** Tự động kéo các câu chuyện tình yêu, hoàn cảnh gia đình, nghèo khó, chia ly có thật của người Việt.

- **Công cụ cần cài thêm:**
  ```bash
  pnpm --filter @storycanvas/content-collector add @mozilla/readability linkedom fast-xml-parser
  ```
- **Nguồn thực tế cấu hình sẵn (Seed mặc định):**
  - **VnExpress Tâm sự:** `https://vnexpress.net/rss/tam-su.rss` *(nguồn chất lượng số 1 về chuyện tình cảm & hoàn cảnh éo le)*.
  - **Ngôi Sao - Tâm sự / Gỡ rối:** `https://ngoisao.vnexpress.net/rss/tam-su.rss`.
  - **Dân Trí - Tình yêu & Đời sống:** `https://dantri.com.vn/rss/tinh-yeu-gioi-tinh.rss`.
- **Cách hoạt động (Input → Output):**
  - **Input:** `RssSourceConfig` (`feedUrl`, `limit`, `fetchFullArticle: true`).
  - **Xử lý:** Đọc RSS lấy danh sách link mới → nếu đoạn mô tả RSS ngắn (`< 400` ký tự), tự động mở URL bài báo → dùng `linkedom` + `@mozilla/readability` bóc sạch phần thân bài tâm sự dài (nếu trang chặn thì fallback sang `https://r.jina.ai/<url>`).
  - **Output:** Mảng câu chuyện tiếng Việt đầy đủ đầu–cuối đẩy vào Discovery Inbox + nâng cấp prompt chấm điểm AI ưu tiên tiêu chí **tình yêu / nghịch cảnh / chi tiết dễ vẽ tranh**.
- **Kết quả kiểm chứng ngay:** Bấm chạy 1 lần có ngay 10–20 câu chuyện tâm sự tiếng Việt dài, sạch đẹp trong bảng `stories` và được AI chấm điểm xếp hạng.

---

### Tính năng 2 (Cách 2): Săn Chuyện Tình Buồn Quốc Tế Trên Reddit + Tự Động Việt Hóa (~5 giờ)
**Mục tiêu:** Mở kho chuyện tình cảm/chia ly/thư chưa gửi khổng lồ trên thế giới, chọn những bài đã được hàng nghìn người đọc rơi nước mắt, rồi Việt hóa mượt mà sang bối cảnh Việt Nam.

- **Công cụ sử dụng:**
  - `fetch` chuẩn của Node.js gọi Reddit JSON API (`https://www.reddit.com/r/{subreddit}/top.json?t={week|day}&limit=...` với `User-Agent` chuẩn).
  - `AiService` hiện có (Gemini / OpenAI) chạy prompt **Localization & Emotional Adaptation**.
- **Nguồn Subreddit thực chiến cho ngách Tình yêu & Bất hạnh:**
  - `r/unsentletters` *(những lá thư gửi người yêu không thể đến được với nhau — cực hợp làm comic buồn)*.
  - `r/BreakUps` *(chuyện chia tay, lỡ dở, phản bội hoặc buông tay vì hoàn cảnh)*.
  - `r/TrueOffMyChest` & `r/confession` *(những bí mật giấu kín trong lòng, hy sinh thầm lặng)*.
- **Cách hoạt động (Input → Output):**
  - **Input:** `{ subreddit, timeRange: "day" | "week" | "month", minUpvotes: 200, minLength: 300, localizeToVi: true }`.
  - **Xử lý:** Chỉ lấy bài tự sự dạng chữ (`is_self === true`), đạt mốc `ups >= minUpvotes` → lưu bản gốc tiếng Anh vào `metadata.discovery.rawOriginalText` → gọi LLM dịch và **Việt hóa tự nhiên** (đổi sang xưng hô *"anh – em"* hoặc *"tôi – cô ấy"*, bối cảnh gần gũi Việt Nam, giữ nguyên nút thắt bi kịch) lưu vào `originalText`.
  - **Output:** Câu chuyện tiếng Việt hoàn chỉnh, cốt truyện mới lạ không đụng hàng tại Việt Nam.

---

### Tính năng 3 (Cách 3): Bộ Máy "Ngân Hàng Motif & Công Thức Nước Mắt" (Story Seed Generator) (~4.5 giờ)
**Mục tiêu:** Chủ động 100% nguồn truyện bất cứ lúc nào mà không phụ thuộc trang web ngoài; đảm bảo câu chuyện luôn có **hình ảnh đắt giá** dễ vẽ thành khung tranh.

- **Công cụ sử dụng:**
  - Bộ `StoryMatrixBuilder` viết trong `packages/content-collector` + `AiService` (Gemini/OpenAI) trong `apps/api`.
- **Thiết kế Ma trận Hạt giống (4 trục kết hợp):**
  1. **Nhân vật & Hoàn cảnh (`characterPair`):** Chàng trai nghèo chạy xe công nghệ & cô sinh viên nhạc viện; Đôi trẻ cùng quê lên thành phố ở trọ; Chàng thợ sửa đồng hồ câm & cô gái bán hoa tươi...
  2. **Nghịch cảnh / Bất hạnh (`adversity`):** Phát hiện bệnh nặng nên cố tình đóng vai kẻ tệ bạc để người yêu rời đi; Gia đình lâm nợ buộc phải chia tay; Khoảng cách giàu nghèo bị gia đình sỉ nhục; Chờ đợi nhau qua năm tháng nhưng lỡ hẹn ngày trở về...
  3. **Vật kỷ niệm / Chi tiết thị giác (`visualAnchor`):** Chiếc ô rách dưới cơn mưa chiều, hộp cơm nguội để phần, chiếc nhẫn bạc rẻ tiền, tờ giấy khám bệnh nhàu nát trong ngăn kéo, tấm thiệp cưới không gửi...
  4. **Dư âm cái kết (`endingTone`):** Buồn day dứt (bittersweet), Hối hận muộn màng, Hy sinh thầm lặng, hoặc Chữa lành sau giông bão.
- **Cách hoạt động (Input → Output):**
  - Endpoint mới: `POST /api/v1/discovery/generate-from-seeds` (`count: 1..5`, có thể tự chọn trục hoặc để hệ thống bốc ngẫu nhiên không trùng tổ hợp cũ).
  - Sinh ra câu chuyện đọc ngắn `400–700` chữ giàu cảnh hành động & lời thoại, đưa thẳng vào Discovery Inbox để bạn duyệt như các nguồn khác.

---

### Tính năng 4 (Cách 4): Cổng Ingest Song Song + YouTube Top Comments Nhạc Buồn + Telegram Bot / n8n (~5.5 giờ)
**Mục tiêu:** Thu thập những mẩu chuyện tình thật cực cô đọng của giới trẻ Việt trên YouTube, Telegram, Facebook Confession, Threads.

- **Công cụ sử dụng:**
  1. **YouTube Data API v3** (chỉ cần 1 `YOUTUBE_API_KEY` miễn phí trên Google Cloud Console — 10.000 đơn vị/ngày dư sức lấy hàng nghìn bình luận).
  2. **Cổng Webhook Ingest:** `POST /api/v1/discovery/ingest` (bảo vệ bằng `x-api-key`).
  3. **n8n** (`docker run` hoặc Docker Compose) + **Telegram Bot API** (tạo miễn phí qua `@BotFather` trong 1 phút) + *(tùy chọn)* **RSSHub** / **Apify** cho FB Confession & Threads.
- **Cách hoạt động thực tế:**
  - **Nhánh 4A — YouTube Sad Song Comments Collector (`packages/content-collector`):** Nhập ID/URL các MV nhạc buồn tâm sự Việt Nam → gọi `commentThreads.list(order="relevance")` → lọc các bình luận kể chuyện dài `>= 120` ký tự và có nhiều lượt Like (`likeCount >= 20`) → gom thành hạt giống chuyện tình đời thực cực "chạm".
  - **Nhánh 4B — Con Bot Telegram "Thấy Hay Là Lưu" + n8n:** Bạn lướt Facebook/Threads/TikTok trên điện thoại thấy 1 câu chuyện buồn quá hay → chỉ cần Copy hoặc Forward vào Bot Telegram cá nhân → n8n bắt tin nhắn bắn thẳng vào `POST /api/v1/discovery/ingest` → về mở máy tính là truyện đã được AI chấm điểm nằm chờ sẵn trong Inbox!

---

### Tính năng 5 (Cách 5): Rút Cốt Truyện Từ Radio Tâm Sự / Kể Chuyện Đêm Khuya Trên YouTube (~3.5 giờ)
**Mục tiêu:** Biến các video kể chuyện tình buồn dài 15–30 phút (dạng audio/podcast) thành kịch bản truyện tranh đọc lướt 12 trang.

- **Công cụ cần cài thêm:**
  ```bash
  pnpm --filter @storycanvas/content-collector add youtube-transcript
  ```
- **Cách hoạt động (Input → Output):**
  - **Input:** Link video YouTube (Blog Radio, Podcast tâm sự, hoạt hình tâm sự có phụ đề tiếng Việt/Anh/Trung).
  - **Xử lý:** `YoutubeTranscript.fetchTranscript(videoUrl)` nối toàn bộ lời thoại thành văn bản thô → `AiService` tóm lược bỏ phần lời chào/quảng cáo của MC, giữ lại trọn vẹn cốt truyện chàng trai – cô gái (`500–800` chữ) → đưa vào Discovery Inbox.

---

### Tính năng 6: Nâng Cấp Giao Diện Discovery Inbox Trên Next.js Dashboard (~4.5 giờ)
**Mục tiêu:** Quản lý tập trung cả 5 nguồn trên cùng một màn hình trực quan, dễ lọc và duyệt nhanh sang Công đoạn 2.

- **Công cụ sử dụng:** Next.js 16, React 19, Tailwind CSS v4 sẵn có trong `apps/web`.
- **Các khu vực trên UI:**
  1. **Tab Nguồn Thu Thập (Sources):** Thêm/bật-tắt nguồn Báo Tâm sự, Subreddit, Video YouTube; nút **Quét ngay** & **Quét tất cả**.
  2. **Hộp Sáng Tạo Nhanh (Seed Studio):** Chọn nhanh Hoàn cảnh + Biến cố + Chi tiết đắt giá → bấm **Tạo cốt truyện mẫu**.
  3. **Hộp Duyệt Ứng Viên (Discovery Inbox):**
     - Lọc theo nguồn (`VnExpress`, `Reddit`, `Seed`, `YouTube`, `Telegram/n8n`), lọc theo điểm cảm xúc (`emotionScore`, `visualScore`).
     - Xem song song bản tiếng Việt & bản gốc (nếu từ Reddit/YouTube), xem `suggestedAngle` (góc khai thác gợi ý).
     - Duyệt đơn lẻ hoặc **Bulk Approve / Bulk Reject** chuyển thẳng sang Công đoạn 2 (Biên kịch & Tạo nhân vật).

---

## 4. Bảng Theo Dõi Tiến Độ Từng Tính Năng

| Thứ tự | Tính năng | Công cụ chính | Ước lượng | Trạng thái |
| :---: | :--- | :--- | :---: | :---: |
| **0** | Khung `packages/content-collector` + Dedup + Quản lý `DiscoverySource` | TypeScript, Prisma, Zod | ~4.0h | ✅ Đã xong |
| **1** | **Cách 1:** Báo Tâm sự Việt Nam + Bóc full bài dài | `@mozilla/readability`, `linkedom`, `fast-xml-parser`, Jina Reader | ~4.0h | ✅ Đã xong |
| **2** | **Cách 2:** Reddit Chuyện tình buồn/Thư chưa gửi + AI Việt hóa | Reddit JSON API, `AiService` | ~5.0h | ⬜ Chưa làm |
| **3** | **Cách 3:** Ngân hàng Motif & Công thức Nước mắt (Story Seeds) | `StoryMatrixBuilder`, `AiService` | ~4.5h | ⬜ Chưa làm |
| **4** | **Cách 4:** Cổng `Ingest` + YouTube Comments nhạc buồn + Telegram/n8n | YouTube Data API v3, `n8n`, Telegram Bot | ~5.5h | ⬜ Chưa làm |
| **5** | **Cách 5:** Bóc cốt truyện từ YouTube Radio / Kể chuyện đêm khuya | `youtube-transcript`, `AiService` | ~3.5h | ⬜ Chưa làm |
| **6** | Giao diện Discovery Studio & Inbox mới trên Next.js + Tests | Next.js, Tailwind CSS, Vitest | ~4.5h | ⬜ Chưa làm |

---

## 5. Đảm Bảo Tách Biệt Với Các Công Đoạn Sau

- Toàn bộ 5 cách thu thập/sáng tạo ở trên đều chuẩn hóa về **duy nhất một định dạng bản ghi `Story` (`status = "DRAFT"`)** kèm `metadata.discovery` trong PostgreSQL.
- Khi bạn bấm **Approve** một câu chuyện, nó bàn giao sang **Công đoạn 2 (`story-adaptation`)** y hệt luồng hiện tại — nhờ vậy bạn có thể thêm/bớt/sửa bất kỳ nguồn thu thập nào mà không bao giờ làm hỏng phần Biên kịch, Storyboard hay Vẽ ảnh phía sau.
