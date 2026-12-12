# Content Collector & Discovery Architecture (Chi Tiết Công Đoạn 1)

[← Content Intelligence](./content-intelligence.md) | [← Kế hoạch Công đoạn 1](../plans/stage-1-content-discovery-plan.md) | [← Trang chủ Wiki](../README.md)

> **Tài liệu kỹ thuật chi tiết** cho toàn bộ hệ thống thu thập nội dung (`apps/api/src/modules/discovery/engine/`), lớp điều phối Backend (`apps/api/src/modules/discovery/`) và giao diện kiểm duyệt chuyên biệt (`/collector` trên Next.js).

---

## 1. Bức Tranh Tổng Thể & Kiến Trúc Modular Trong `apps/api`

Toàn bộ logic nằm gọn trong `apps/api` (không cần build package trung gian), nhưng vẫn tách bạch rõ **3 lớp độc lập**:

1. **`apps/api/src/modules/discovery/engine/`:** Lõi thu thập **TypeScript thuần** (0% NestJS, 0% Prisma). Đảm nhiệm việc gọi nguồn tin, bóc trọn bài báo, làm sạch URL, lọc rác và khử trùng. Sau này muốn mang sang dự án Node.js khác chỉ cần copy đúng thư mục `engine/` này.
2. **`apps/api/src/modules/discovery/`:** Lớp điều phối mỏng chia làm **3 service nhỏ** (`Sources` — `Ingest` — `Candidates`), lưu dữ liệu vào PostgreSQL (`discovery_sources` & `stories`) và đẩy job sang BullMQ (`story-scoring`).
3. **`apps/web/src/app/collector/` & `apps/web/src/features/discovery/`:** Route adapter và màn hình chuyên biệt để quản lý nguồn, test nhanh 1 link và đọc toàn bộ nội dung bài đã bóc theo bố cục 2 cột.

### Luồng xử lý khi bấm "Quét ngay"

```mermaid
sequenceDiagram
    participant UI as Web UI (/collector)
    participant CTRL as DiscoverySourcesController
    participant SRC as DiscoverySourcesService
    participant REG as CollectorRegistry
    participant RSS as RssCollector + ArticleExtractor
    participant ING as DiscoveryIngestService
    participant DB as PostgreSQL (stories & sources)
    participant Q as BullMQ (story-scoring)

    UI->>CTRL: POST /api/v1/discovery/sources/:id/run
    CTRL->>SRC: runSource(id)
    SRC->>DB: Đọc cấu hình DiscoverySource
    SRC->>REG: collect(source.type, config)
    REG->>RSS: RssCollector.collect(config)
    Note over RSS: Parse XML -> nếu mô tả < 400 ký tự<br/>mở tối đa 3 link song song bóc bằng Readability
    RSS-->>SRC: CollectedItem[]
    SRC->>ING: ingestCollectedItems(items, options)
    Note over ING: 1. applyPreFilter (minChars, blacklist)<br/>2. deduplicateItems (cleanUrl, SHA-256, Title Jaccard)
    ING->>DB: Tạo các bản ghi Story mới (DRAFT)
    ING->>Q: Enqueue job chấm điểm AI (nếu autoScore=true)
    ING-->>SRC: { collectedCount, skippedDuplicates, filteredOutCount, items }
    SRC->>DB: Cập nhật lastFetchedAt, totalCollected, lastError=null
    SRC-->>UI: 200 OK (tóm tắt kết quả)
```

---

## 2. Chi Tiết Từng File Trong `apps/api/src/modules/discovery/engine/`

| File | Vai trò chính | Hàm / Class cốt lõi |
| :--- | :--- | :--- |
| `engine/types.ts` | Hợp đồng dữ liệu dùng chung cho mọi collector | `CollectedItem`, `ContentCollector<TConfig>`, `RssCollectorConfig`, `UrlBatchCollectorConfig`, `PreFilterResult`, `DeduplicationResult` |
| `engine/collectors/collector-registry.ts` | Đăng ký & điều phối collector theo Strategy Pattern | `CollectorRegistry.register()`, `CollectorRegistry.collect(type, config)` |
| `engine/collectors/rss.collector.ts` | Đọc RSS 2.0 / Atom và tự động mở link lấy trọn bài dài | `parseRssOrAtomXml()`, `RssCollector.collect()` |
| `engine/collectors/url-batch.collector.ts` | Thu thập trực tiếp từ danh sách URL bài viết | `UrlBatchCollector.collect()` |
| `engine/extractors/article-extractor.ts` | Bóc nội dung bài báo sạch theo cơ chế 3 tầng | `extractArticleFromHtml()`, `fetchAndExtractArticle()`, `stripHtml()` |
| `engine/utils/url-cleaner.ts` | Chuẩn hóa URL & xóa tham số tracking | `cleanUrl()` |
| `engine/utils/pre-filter.ts` | Lọc rác / bài quá ngắn trước khi gọi AI | `applyPreFilter()`, `DEFAULT_BLACKLIST_KEYWORDS` |
| `engine/utils/deduplicator.ts` | Khử trùng 3 lớp (URL + SHA-256 + Tiêu đề gần đúng) | `computeContentHash()`, `computeTitleSimilarity()`, `deduplicateItems()` |

---

### 2.1. Chi tiết thuật toán của từng thành phần

#### A. `ArticleExtractor` — Cơ chế bóc bài 3 tầng (`src/extractors/article-extractor.ts`)
1. **Tầng 1 — `@mozilla/readability` + `linkedom` (`extractor: "readability"`):**
   - Gọi `fetch` với `User-Agent` trình duyệt Chrome, `Accept-Language: vi-VN`, timeout `15s`.
   - Kiểm tra nhanh nếu server trả về XML (`content-type` chứa `xml` hoặc nội dung bắt đầu bằng `<?xml` / `<rss`) → trả `null` ngay để tránh nhận nhầm feed làm bài báo.
   - Dựng DOM nhẹ trong RAM bằng `linkedom` và chạy `new Readability(document).parse()` — tự động tính mật độ văn bản để giữ đúng phần thân câu chuyện và loại bỏ menu, quảng cáo, bài liên quan, chân trang.
   - Chuẩn hóa xuống dòng giữa các đoạn văn và giới hạn tối đa `12.000` ký tự.
2. **Tầng 2 — Fallback HTML cục bộ (`extractor: "html-fallback"`):**
   - Nếu `Readability` không bóc được hoặc text `< 120` ký tự, fallback sang tìm `<article>` / `<main>` và gom các thẻ `<p>` có độ dài `> 20` ký tự.
3. **Tầng 3 — Fallback Jina Reader (`extractor: "jina-reader"`):**
   - Nếu fetch trực tiếp bị lỗi mạng/chặn bot hoặc nội dung `< 200` ký tự (thường gặp ở trang SPA render bằng JavaScript), tự động gọi `https://r.jina.ai/<url>` để lấy bản Markdown sạch.

#### B. `RssCollector` — Đọc Feed & Nâng cấp Full-Text (`src/collectors/rss.collector.ts`)
- Dùng `fast-xml-parser` hỗ trợ cả **RSS 2.0** (`rss.channel.item`) lẫn **Atom** (`feed.entry`).
- Dùng helper `mapWithConcurrency(items, 3, worker)` để giới hạn **tối đa 3 kết nối mở trang báo cùng lúc** (vừa nhanh, vừa tránh bị báo chặn vì gửi quá nhiều request đồng thời).
- **Điều kiện kích hoạt lấy trọn bài:** `fetchFullArticle === true` **VÀ** có `entry.link` **VÀ** nội dung RSS `< 400` ký tự (`fullArticleThreshold`). Nếu nội dung bóc được dài hơn tóm tắt RSS thì thay thế vào `originalText`; nếu lỗi thì giữ nguyên tóm tắt RSS (`extractor: "rss-feed"`).

#### C. `cleanUrl` (`src/utils/url-cleaner.ts`)
- Dùng `new URL()` để xóa `#hash` (VD `#comments`), xóa mọi query bắt đầu bằng `utm_` và các tham số tracking phổ biến (`fbclid`, `gclid`, `dclid`, `ref`, `source`, `vn_source`, `vn_campaign`...), sắp xếp lại các query còn lại theo thứ tự chữ cái và cắt dấu `/` thừa ở cuối đường dẫn.

#### D. `applyPreFilter` (`src/utils/pre-filter.ts`)
Chạy **trước** khi ghi DB và **trước** khi gọi LLM chấm điểm để tiết kiệm chi phí:
- Từ chối bài tiêu đề rỗng (`empty_title`).
- Từ chối bài quá ngắn (`originalText.length < minContentLength`; mặc định `120` ký tự khi quét nguồn có `fetchFullArticle = true`).
- Từ chối bài chứa từ khóa rác trong `DEFAULT_BLACKLIST_KEYWORDS` (`tuyển dụng`, `khuyến mãi`, `quảng cáo`, `cá độ`, `nhà cái`, `lô đề`, `vay tiền nhanh`, `bán đất`, `mở bán căn hộ`...).
- Cắt an toàn `title <= 500` ký tự và `originalText <= 8.000` ký tự.

#### E. `deduplicateItems` — Khử trùng 3 lớp (`src/utils/deduplicator.ts`)
Mỗi `CollectedItem` được kiểm tra tuần tự qua 3 lớp (so với cả bài đã lưu trong DB lẫn bài trước đó trong cùng đợt quét):
1. **Lớp 1 (`reason: "url"`):** Trùng `cleanUrl` trong `Set<string>` (`O(1)`).
2. **Lớp 2 (`reason: "hash"`):** Đưa text về chữ thường, gom khoảng trắng liên tiếp thành 1 dấu cách, băm **SHA-256** → trùng hash là loại.
3. **Lớp 3 (`reason: "title"` — Jaccard Similarity):** Tách tiêu đề thành tập hợp các từ (chuẩn hóa Unicode NFC, bỏ dấu câu, chỉ giữ từ `>= 2` ký tự), tính `|A ∩ B| / |A ∪ B|`. Nếu tỷ lệ giống `>= 0.8` (80%) → loại bài copy lại từ trang khác.

---

## 3. Lớp Điều Phối Backend (`apps/api/src/modules/discovery/`)

### 3.1. Phân chia trách nhiệm 3 Service & 2 Controller

| File | Trách nhiệm duy nhất |
| :--- | :--- |
| `discovery-sources.controller.ts` | Nhận HTTP requests `/api/v1/discovery/sources/*` (kèm Swagger DTOs). |
| `discovery-sources.service.ts` | CRUD bảng `discovery_sources`, tự động seed 3 báo Tâm sự VN (có khóa `seedInFlight` chống race condition khi gọi song song), chạy `runSource(id)` và `runAllEnabledSources()`. |
| `discovery-ingest.service.ts` | Cổng nhập liệu trung tâm: nhận `CollectedItem[]` → chạy `applyPreFilter` + `deduplicateItems` đối chiếu bảng `stories` → lưu `Story` (`DRAFT`) → đẩy queue `story-scoring`. |
| `discovery-candidates.service.ts` | Truy vấn/lọc Discovery Inbox (`minScore`, `decision`, `search`, `category`, `sourceName`), kích hoạt chấm điểm lại, duyệt `APPROVED` (đẩy sang `story-adaptation`) hoặc `REJECTED` (`ARCHIVED`). |
| `discovery.service.ts` | Facade mỏng (~80 dòng) giữ tương thích ngược cho `DiscoveryController` (`/collect/rss`, `/collect/urls`, `/candidates`). |
| `dto/discovery-swagger.dto.ts` | Định nghĩa toàn bộ schema & dữ liệu mẫu tiếng Việt cho Swagger UI (`/api/docs`). |

### 3.2. Bảng Database `discovery_sources` (`apps/api/prisma/schema.prisma`)

| Cột | Kiểu | Ý nghĩa |
| :--- | :--- | :--- |
| `id` | `UUID` | Khóa chính |
| `name` | `VarChar(150)` | Tên hiển thị (VD: `VnExpress - Tâm sự`) |
| `type` | `DiscoverySourceType` | `RSS` \| `URLS` \| `REDDIT` \| `YOUTUBE_COMMENTS` \| `YOUTUBE_TRANSCRIPT` \| `SEED_MATRIX` |
| `config` | `Json` | Cấu hình riêng theo từng loại nguồn (VD: `{ "feedUrl": "...", "limit": 10 }`) |
| `category` | `VarChar(80)` | Chủ đề mặc định (`tinh-yeu`, `gia-dinh`, `doi-thuong`, `cong-so`) |
| `language` | `VarChar(10)` | Ngôn ngữ nguồn (`vi`, `en`...) |
| `isEnabled` | `Boolean` | Bật/tắt khi bấm **Quét tất cả** |
| `autoScore` | `Boolean` | Tự động đẩy queue `story-scoring` sau khi thu |
| `fetchFullArticle` | `Boolean` | Bật tự động mở link lấy trọn bài dài |
| `lastFetchedAt` | `DateTime?` | Thời điểm quét gần nhất |
| `lastError` | `Text?` | Thông báo lỗi gần nhất (nếu có) |
| `totalCollected` | `Int` | Tổng số bài mới đã thu thành công từ nguồn này |

### 3.3. Danh sách REST API (Swagger: `http://localhost:4000/api/docs`)

| Method | Endpoint | Chức năng |
| :---: | :--- | :--- |
| `GET` | `/api/v1/discovery/sources` | Lấy danh sách nguồn (tự seed 3 báo Tâm sự nếu DB trống) |
| `POST` | `/api/v1/discovery/sources` | Tạo nguồn mới |
| `PATCH` | `/api/v1/discovery/sources/:id` | Cập nhật / bật-tắt nguồn |
| `DELETE` | `/api/v1/discovery/sources/:id` | Xóa nguồn |
| `POST` | `/api/v1/discovery/sources/:id/run` | Quét ngay 1 nguồn cụ thể |
| `POST` | `/api/v1/discovery/sources/run-all` | Quét tất cả nguồn đang bật (`isEnabled = true`) |
| `GET` | `/api/v1/discovery/candidates` | Lấy danh sách ứng viên (query: `minScore`, `decision`, `search`, `category`, `sourceName`) |
| `POST` | `/api/v1/discovery/collect/rss` | Quét nhanh 1 RSS feed không cần lưu nguồn |
| `POST` | `/api/v1/discovery/collect/urls` | Quét nhanh danh sách URL thủ công |
| `POST` | `/api/v1/discovery/candidates/:id/score` | Đẩy 1 bài vào queue AI chấm điểm (`202 Accepted`) |
| `POST` | `/api/v1/discovery/candidates/:id/decision` | Duyệt (`APPROVED`, tùy chọn `autoAdapt`) hoặc loại (`REJECTED`) |

---

## 4. Giao Diện Chuyên Biệt Trên Frontend (`http://localhost:3000/collector`)

| File | Vai trò |
| :--- | :--- |
| `apps/web/src/shared/layout/TopNav.tsx` | Thanh điều hướng trên cùng chuyển nhanh giữa `/collector`, `/` (Studio) và `Swagger API Docs ↗`. |
| `apps/web/src/features/discovery/pages/CollectorPage.tsx` | Trang chính Công đoạn 1: thanh thống kê (*Tổng bài, Full bài, Chờ duyệt, Đã duyệt*) + tự động polling mỗi **4 giây** khi có bài đang ở trạng thái `QUEUED`/`RUNNING`. |
| `apps/web/src/features/discovery/components/SourcesManager.tsx` | Quản lý danh sách nguồn tin, bật/tắt, Quét ngay, Quét tất cả, thêm/xóa nguồn RSS. |
| `apps/web/src/features/discovery/components/QuickCollectBar.tsx` | Thanh test nhanh 1 lần cho 1 link RSS hoặc danh sách URL bài viết. |
| `apps/web/src/features/discovery/components/CollectorInbox.tsx` | Bố cục 2 cột (Master–Detail): cột trái lọc & chọn bài (hiển thị số ký tự, bộ bóc `readability`/`rss-feed`, điểm AI); cột phải đọc toàn bộ `originalText`, xem bảng điểm `Tổng / Hook / Hình ảnh / Cảm xúc`, lý do AI, link bài gốc và 3 nút hành động. |

---

## 5. Cách Mở Rộng Thêm Nguồn Mới (VD: Reddit, YouTube, Story Seeds)

Để cắm thêm một nguồn mới (ví dụ `RedditCollector`) mà không làm rối code hiện có, bạn chỉ cần làm đúng **3 bước**:

1. **Tạo 1 file mới** trong `apps/api/src/modules/discovery/engine/collectors/reddit.collector.ts`:
   ```ts
   export class RedditCollector implements ContentCollector<RedditCollectorConfig> {
     readonly type = "REDDIT" as const;
     async collect(config: RedditCollectorConfig): Promise<CollectedItem[]> {
       // Fetch Reddit JSON -> trả về mảng CollectedItem[]
     }
   }
   ```
2. **Đăng ký vào `CollectorRegistry`** (`apps/api/src/modules/discovery/engine/collectors/collector-registry.ts`):
   ```ts
   this.register(new RedditCollector(fetchImpl));
   ```
3. **Chạy ngay:** NestJS watch mode tự nhận ngay không cần build package trung gian. Toàn bộ cơ chế `Pre-Filter`, `Deduplicator 3 lớp`, lưu DB, AI Scoring và giao diện `/collector` sẽ **tự động chạy luôn** cho nguồn mới!

---

## 6. Lệnh Kiểm Thử & Build Nhanh

```powershell
# 1. Build và chạy toàn bộ unit + integration tests của API (gồm cả engine/collector.spec.ts)
pnpm build:api
pnpm --filter @storycanvas/api test

# 2. Build kiểm tra TypeScript Frontend
pnpm build:web
```
