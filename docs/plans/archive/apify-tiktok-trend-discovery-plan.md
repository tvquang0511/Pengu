# Kế hoạch tích hợp Apify TikTok cho Pengu

> **Trạng thái:** Đề xuất  
> **Mục tiêu MVP:** Thu thập các video TikTok theo từ khóa/hashtag, dùng AI phát hiện chủ đề đang nổi và biến tín hiệu xu hướng thành ứng viên ý tưởng truyện trong Discovery Inbox.  
> **Phạm vi:** Apify là nhà cung cấp crawler; dữ liệu vẫn đi qua Discovery pipeline hiện có.

## 1. Mục tiêu sản phẩm

Pengu cần phát hiện xu hướng phù hợp với truyện tranh ngắn cảm xúc, chứ không chỉ nhập danh sách video phổ biến. MVP sẽ:

- Quét một tập từ khóa/hashtag tiếng Việt do người dùng cấu hình.
- Lưu tín hiệu video như caption, URL, tác giả, thời điểm đăng và số liệu tương tác mà Actor trả về.
- Gọi AI để phân cụm chủ đề, nhận diện hook/motif/cảm xúc và đề xuất một góc truyện mới.
- Đưa ứng viên vào Discovery Inbox để người dùng xem nguồn và duyệt.
- Không tự động sao chép caption, lời thoại hoặc transcript thành truyện hoàn chỉnh.

## 2. Hiện trạng trong codebase

- `CollectorSourceType` và Prisma `DiscoverySourceType` hiện có `RSS`, `URLS`, `REDDIT`, `YOUTUBE_*`, `SEED_MATRIX`, `INGEST`, nhưng chưa có TikTok.
- `CollectorRegistry` đăng ký collector RSS, URL và Reddit.
- `DiscoverySourcesService.runSource()` đọc cấu hình nguồn, gọi collector rồi chuyển `CollectedItem[]` qua `DiscoveryIngestService`.
- Ingest đã tiền lọc, khử trùng lặp, tạo `Story` ở trạng thái `DRAFT` và enqueue `story-scoring` khi `autoScore` bật.
- `AiService` hiện chấm điểm câu chuyện; tính năng phân cụm xu hướng và tạo `suggestedAngle` cần một bước AI riêng hoặc mở rộng scoring có chủ đích.
- Giao diện quản lý nguồn hiện chủ yếu tạo RSS/Reddit; cần bổ sung form TikTok và cách hiển thị chỉ số video.

## 3. Luồng đề xuất

```mermaid
flowchart LR
  UI[Collector UI: TikTok source] --> API[DiscoverySourcesService]
  API --> AP[Apify TikTok Actor]
  AP --> MAP[Normalize Actor dataset]
  MAP --> PRE[Pre-filter + deduplicate]
  PRE --> TREND[AI trend analysis]
  TREND --> ING[Discovery ingest]
  ING --> SCORE[Existing story scoring queue]
  SCORE --> INBOX[Discovery Inbox review]
```

### Quyết định tích hợp

Thêm một `TIKTOK_APIFY` source type và `TikTokApifyCollector` vào `discovery/engine/collectors/`. Collector gọi Apify API phía backend, đọc dataset của Actor run, ánh xạ kết quả về `CollectedItem`, rồi để luồng nguồn hiện có tiếp tục xử lý.

MVP nên gọi Actor qua API run và đọc dataset sau khi run hoàn tất. Đặt timeout, giới hạn số item và concurrency rõ ràng; nếu run thường xuyên vượt thời gian HTTP của API, chuyển sang queue/job nền ở giai đoạn kế tiếp. Không để token Apify trong cấu hình nguồn hoặc frontend.

## 4. Cấu hình nguồn TikTok

`DiscoverySource.config` có thể chứa cấu hình theo nguồn, ví dụ:

```json
{
  "actorId": "clockworks/tiktok-scraper",
  "searchQueries": ["chuyện tình cảm", "chuyện công sở"],
  "hashtags": ["tamly", "chuyentinhcam"],
  "resultsPerQuery": 20,
  "dateWindowDays": 7,
  "minViews": 1000,
  "minEngagementRate": 0.02,
  "country": "VN",
  "includeTranscript": false
}
```

Actor ID và schema input phải được kiểm tra theo Actor đã chọn trước khi triển khai; các Actor trong Apify Store có schema, trường trả về và cách tính chi phí riêng. MVP chỉ nên hỗ trợ một Actor đã xác minh, nhưng lưu `actorId` trong config để tránh khóa cứng trong collector. Mọi ngưỡng lọc đều có thể cấu hình; không giả định Actor nào cũng trả đủ view/like/comment/share.

Biến môi trường backend: `APIFY_API_TOKEN`, và tùy chọn `APIFY_DEFAULT_TIKTOK_ACTOR_ID`. Token chỉ được đọc ở API service/worker. Không ghi token vào log, database, payload API trả frontend hoặc exception message.

## 5. Chuẩn hóa dữ liệu TikTok

Ánh xạ dataset Actor sang `CollectedItem`:

| `CollectedItem` | TikTok |
|---|---|
| `title` | Caption rút gọn; fallback tên chủ đề nếu caption trống |
| `originalText` | Caption và mô tả công khai đã chuẩn hóa; không lấy transcript ở MVP |
| `sourceUrl`, `cleanUrl` | URL video chuẩn hóa |
| `sourceName` | Tên nguồn trong DiscoverySource |
| `sourceType` | `TIKTOK_APIFY` |
| `language`, `category` | Cấu hình nguồn hoặc kết quả nhận diện ngôn ngữ/chủ đề |
| `author`, `publishedAt` | Tác giả và thời điểm đăng nếu Actor cung cấp |
| `engagementScore` | Điểm tương tác chuẩn hóa, không chỉ dùng view tuyệt đối |
| `metadata` | `platform`, `videoId`, `views`, `likes`, `comments`, `shares`, `engagementRate`, `hashtags`, `actorId`, `runId`, `trendAnalysis` |

Dedup ưu tiên `videoId`/URL chuẩn hóa. Lượt tương tác cần giữ riêng từng chỉ số metadata; `engagementScore` chỉ là giá trị hỗ trợ xếp hạng, không thay dữ liệu gốc.

## 6. Bước AI: từ video đến tín hiệu xu hướng

### 6.1 Tiền lọc trước AI

- Bỏ item không có URL hợp lệ hoặc caption/nội dung hữu ích.
- Khử trùng lặp theo video ID/URL, sau đó theo nội dung.
- Bỏ hashtag spam, nội dung quảng cáo hoặc ngoài chủ đề theo settings Discovery.
- Áp dụng giới hạn số video mỗi lần quét để kiểm soát chi phí Actor và LLM.

### 6.2 Phân tích xu hướng

Tạo một prompt/schema có version, nhận một batch item đã lọc và trả về JSON hợp lệ gồm:

```ts
interface TikTokTrendAnalysis {
  topic: string;
  topicSummary: string;
  trendEvidence: string[];
  emotionalMotifs: string[];
  hookPatterns: string[];
  visualAnchors: string[];
  suggestedAngle: string;
  trendScore: number;
  confidence: number;
  safetyFlags: string[];
}
```

AI chỉ suy luận từ caption/metadata được cung cấp; không khẳng định một trend “đang tăng” nếu chỉ có một lần quét. `trendScore` nên kết hợp:

- Độ mới của bài đăng.
- Tốc độ/tín hiệu tương tác khi có dữ liệu theo thời gian; nếu chưa có snapshot lịch sử, chỉ gọi là điểm phổ biến tương đối.
- Mức phù hợp với niche Pengu.
- Khả năng chuyển thành câu chuyện trực quan.
- Độ an toàn và độ tin cậy của cụm chủ đề.

### 6.3 Tạo Story Candidate

MVP tạo một Story Candidate cho mỗi video đủ điều kiện hoặc mỗi cụm xu hướng đã được AI xác nhận, không tạo một truyện trùng lặp cho mọi video cùng trend. Candidate lưu góc khai thác nguyên bản trong `metadata.discovery.trendAnalysis`; `Story.originalText` chứa tóm tắt tín hiệu ngắn do AI tạo, không chứa transcript/caption dài lấy nguyên văn. Sau đó có thể enqueue scoring hiện tại.

## 7. Thay đổi dự kiến

### API / Database

- `apps/api/prisma/schema.prisma`: thêm `TIKTOK_APIFY` vào enum `DiscoverySourceType` và tạo migration.
- `apps/api/src/schemas/story/discovery.dto.ts` và `apps/api/src/modules/discovery/dto/discovery-swagger.dto.ts`: cho phép source type mới và validate cấu hình.
- `apps/api/src/modules/discovery/engine/types.ts`: thêm source type và `TikTokApifyCollectorConfig`.
- `apps/api/src/modules/discovery/engine/collectors/tiktok-apify.collector.ts`: gọi Apify, xử lý trạng thái run, đọc dataset, normalize output, timeout và lỗi.
- `apps/api/src/modules/discovery/engine/collectors/collector-registry.ts`: đăng ký collector và cho phép inject HTTP client để dễ thay thế trong kiểm thử.
- `apps/api/src/modules/discovery/engine/index.ts`: export collector/config nếu cần.
- Thêm service/prompt/schema AI phân tích trend; dùng provider/structured-output pattern hiện có trong `modules/ai`.
- `apps/api/src/modules/discovery/discovery-ingest.service.ts`: merge metadata TikTok/trend có kiểm soát, không làm mất metadata discovery hiện tại.
- `.env.example` hoặc tài liệu cấu hình: khai báo `APIFY_API_TOKEN` và actor mặc định; không thêm secret thật.

### Web

- `apps/web/src/features/discovery/types.ts` và `discovery.api.ts`: thêm `TIKTOK_APIFY`.
- `SourcesManager.tsx`: form cấu hình keyword/hashtag, giới hạn kết quả, category và auto-score; hiển thị trạng thái chạy/lỗi.
- `CandidateDetailPane.tsx` hoặc card liên quan: hiển thị URL nguồn, tác giả, ngày đăng, views/likes/comments/shares, trend score, chủ đề và suggested angle.
- Cho phép mở video nguồn trong tab mới; không tải/lưu media video trong MVP.

## 8. Các giai đoạn triển khai

### Giai đoạn 0 — Chốt Actor và hợp đồng dữ liệu

- Chọn một TikTok Actor trên Apify Store, kiểm tra input schema, output dataset, trường tương tác, giới hạn run và điều khoản sử dụng.
- Chạy thử thủ công một bộ từ khóa nhỏ; lưu mẫu output đã ẩn thông tin nhạy cảm để thiết kế mapper.
- Chốt quy tắc caption-only cho MVP; transcript/video download để ngoài phạm vi.

### Giai đoạn 1 — Collector và cấu hình nguồn

- Thêm enum/DTO/config/schema và migration.
- Viết client Apify nhỏ có timeout, giới hạn item, parse lỗi API và che token trong log.
- Thêm collector, normalize dataset thành `CollectedItem` và nối vào Registry/`runSource()`.
- Bổ sung seed mẫu hoặc hướng dẫn tạo nguồn TikTok; không bật tự động quét mặc định trước khi có token.

### Giai đoạn 2 — AI trend và ingest

- Thêm prompt/schema JSON cho phân tích batch.
- Ghi trend evidence, prompt version, thời điểm phân tích và chỉ số nguồn vào metadata.
- Gộp các video cùng chủ đề trong một lượt quét để giảm số candidate và lượt gọi LLM.
- Chuyển candidate qua ingest/khử trùng lặp và scoring queue hiện tại.

### Giai đoạn 3 — Quản trị trong Collector/Inbox

- Thêm form tạo/sửa nguồn TikTok và nút quét ngay.
- Hiển thị kết quả quét: số item đọc được, bị lọc, trùng, candidate mới, Actor run ID và lỗi.
- Hiển thị trend score cùng giải thích, metrics và liên kết TikTok trong Inbox.

### Giai đoạn 4 — Chạy định kỳ và mở rộng

- Sau khi MVP ổn định, thêm lịch quét và job nền để không giữ HTTP request trong suốt Actor run.
- Lưu snapshot metrics theo lần quét để tính đà tăng thật thay vì suy luận từ một snapshot.
- Thêm gom cụm trend qua nhiều ngày, cảnh báo trend mới và cấu hình nhiều nguồn/Actor nếu cần.

## 9. Lỗi, vận hành và chi phí

- Phân biệt lỗi xác thực, Actor không tồn tại, Actor run thất bại, timeout, dataset rỗng và dữ liệu output sai schema.
- Không tạo candidate một phần nếu chưa đọc/validate dataset xong; ghi `lastError` và thời gian run theo quy ước source hiện tại.
- Đặt cứng giới hạn `resultsPerQuery`, tổng item mỗi run, thời gian chạy và số lần retry.
- Tránh chạy trùng cùng một source song song; nếu chuyển sang job nền, dùng khóa theo `sourceId`.
- Lưu `actorRunId`/`datasetId` để truy vết; tránh lưu response thô đầy đủ nếu không cần.
- Ước lượng chi phí bằng số run × compute/usage của Actor đã chọn + lượt gọi AI. Cần xác minh pricing hiện hành và đơn giá Actor trước khi đặt lịch tự động.

## 10. Quyền sử dụng và chính sách nội dung

- Chỉ thu thập dữ liệu công khai theo cấu hình và giới hạn cần thiết; xem xét điều khoản TikTok, điều khoản Actor và các yêu cầu pháp lý áp dụng trước khi chạy định kỳ.
- Lưu attribution/URL nguồn và tác giả khi có; cung cấp cách bỏ nguồn hoặc loại candidate.
- Dùng tín hiệu trend để tạo ý tưởng mới, không đăng lại video, hình ảnh, caption hay lời thoại.
- Không lưu/tải video hoặc transcript trong MVP. Nếu mở rộng sang transcript, cần một bước đánh giá quyền sử dụng và chính sách riêng.
- Giữ kiểm duyệt con người trước khi chuyển candidate thành truyện hoặc xuất bản.

## 11. Tiêu chí hoàn thành MVP

- Có thể cấu hình một nguồn TikTok từ UI mà không cần sửa JSON thủ công.
- Backend gọi Actor bằng token server-side, giới hạn run và chuẩn hóa kết quả hợp lệ.
- Một lần quét ghi nhận được số item nhận/lọc/trùng/tạo mới cùng lỗi có thể đọc được.
- Candidate mới có URL/metrics nguồn, thông tin trend có cấu trúc và vẫn qua Discovery Inbox/scoring hiện tại.
- Retry/quét lặp không tạo candidate trùng cho cùng video.
- AI không gắn nhãn “đang tăng” nếu thiếu dữ liệu lịch sử và không ghi nguyên văn transcript/caption dài vào nội dung story.
- UI cho phép người dùng mở nguồn, xem lý do AI và duyệt/từ chối candidate.

## 12. Rủi ro và quyết định cần chốt khi bắt đầu code

| Rủi ro | Cách xử lý |
|---|---|
| Output hoặc input Actor đổi | Chỉ hỗ trợ Actor đã pin/kiểm tra; validate schema và báo lỗi rõ |
| TikTok chặn hoặc Actor thất bại | Có timeout, retry giới hạn, hiển thị trạng thái; không tạo dữ liệu giả |
| Một snapshot không chứng minh trend tăng | Gọi là phổ biến tương đối; cần nhiều snapshot mới tính velocity |
| View cao nhưng không hợp Pengu | Xếp hạng theo độ phù hợp, cảm xúc, visual potential và safety cùng metrics |
| Chi phí tăng theo keyword và tần suất | Giới hạn item/run, bắt đầu quét thủ công, theo dõi chi phí trước khi lên lịch |
| Dùng lại nội dung của creator | Lưu link/attribution, chỉ sinh góc kể mới, giữ duyệt thủ công |

Quyết định triển khai đầu tiên là chọn Actor cụ thể và xác nhận dataset schema. Sau đó mới cố định mapper và cấu hình form để không gắn thiết kế vào những trường chưa chắc Actor cung cấp.
