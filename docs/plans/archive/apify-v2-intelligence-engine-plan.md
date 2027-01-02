# Kế hoạch Nâng cấp Apify v2 — Hệ sinh thái Đa Actor & Động cơ Phân tích Dữ liệu Viral

> **Mục tiêu:** Nâng cấp module Apify của Pengu từ bộ quét 3 Actor đơn tầng hiện tại (`apify-discovery.service.ts`) thành một **Hệ thống Tình báo Nội dung Đa nền tảng (Multi-Actor Viral Intelligence Engine)** — đa dạng Actor (từ siêu rẻ đến cao cấp/đắt tiền có ghi chú rõ), cào thông minh 2 tầng (*Scout → Enrich*), thuật toán phân tích định lượng chuyên sâu (*Velocity, Emotional Resonance, MAD Outlier, Cross-Platform Clustering*), và **lá chắn kiểm soát ngân sách USD** để dùng Actor đắt tiền mà không bao giờ cháy ví.

---

## 1. Giới hạn của hệ thống Apify hiện tại (v1)

Qua kiểm tra `apps/api/src/modules/discovery/apify/`:
1. **Cố định chỉ 3 Actor:** `apify~facebook-posts-scraper`, `a8lETyMNCF1YNLmWZ` (TikTok Search), `apify~instagram-scraper` — chưa khai thác **Threads** (mỏ vàng tâm sự Gen Z Việt Nam), **Facebook Groups**, **Bình luận TikTok/FB/IG**, **TikTok Photo Mode (Slideshow)**, hay **Google Trends**.
2. **Cào 1 tầng duy nhất:** Quét diện rộng lấy caption ngắn rồi đưa thẳng cho AI tóm tắt; chưa có tầng 2 đào sâu bình luận hoặc ảnh slide của các bài nổ view nhất.
3. **Thuật toán lọc còn tĩnh:** Chỉ lọc `views >= minViews` và tỷ lệ `views / median >= 2.5` — chưa tính **tốc độ tăng trưởng theo thời gian (Velocity)**, chưa phân biệt **Save/Share (cảm xúc)** với **View rác**, và chưa gom cụm trend trùng nhau giữa nhiều nền tảng.
4. **Chưa theo dõi chi phí thực tế:** Không lưu `usageTotalUsd` từ Apify Run API, chưa có giới hạn `maxTotalChargeUsd` cho từng lần chạy hay ngân sách tháng.

---

## 2. Kiến trúc `ApifyActorRegistry` — Danh mục 12 Actor chia theo 3 Tầng Chi phí

Thay thế `DEFAULT_ACTORS` tĩnh bằng một **Plugin Actor Registry** chuẩn hóa, nơi mỗi Actor khai báo rõ: `actorId`, `platform`, `tier`, `estimatedCostPer1k`, `inputBuilder`, `outputNormalizer`, và `costWarning`.

### Bảng phân tầng chi phí (Cost Tiers)
- **`TIER 1 — BUDGET ($)`** (`$0.3 – $0.8 / 1.000 items`): Dùng quét diện rộng hàng ngày (Stage 1 Scout).
- **`TIER 2 — PRO ($$)`** (`$1.5 – $4.0 / 1.000 items`): Dữ liệu đầy đủ, ổn định cao, dùng cho nguồn trọng điểm hoặc Stage 2.
- **`TIER 3 — PREMIUM / EXPENSIVE ($$$ ⚠️)`** (`$5.0 – $15.0 / 1.000 items` hoặc tính theo Residential Proxy): **Rất mạnh nhưng đắt tiền** — bắt buộc hiện cảnh báo màu đỏ trên UI, giới hạn `maxItems` nhỏ (`10–25`), và chỉ kích hoạt thủ công hoặc bắn tỉa Stage 2.

### Danh mục Actor đề xuất tích hợp

| # | Nền tảng | Actor ID (Apify Store) | Tầng & Ước tính giá | Mục đích & Giá trị cho Pengu | Ghi chú rủi ro / Chi phí |
| :-: | :--- | :--- | :---: | :--- | :--- |
| 1 | **TikTok** | `a8lETyMNCF1YNLmWZ` *(đang dùng)* | **`$ BUDGET`** (~$0.4/1k) | Quét nhanh diện rộng theo hashtag/từ khóa (Stage 1 Scout) | Rẻ nhất, phù hợp chạy thường xuyên |
| 2 | **TikTok** | `clockworks~tiktok-scraper` | **`$$ PRO`** (~$2–4/1k) | Lấy sâu profile đối thủ, âm thanh trending, **đặc biệt lấy đủ ảnh gốc của TikTok Photo Mode (Slideshow)** | Đắt gấp 5–8× #1 nhưng dữ liệu cực sạch & có ảnh slide |
| 3 | **TikTok** | `clockworks~tiktok-comments-scraper` | **`$$ PRO`** (~$1.5–3/1k) | **Stage 2 Enrich:** Đào top 50 bình luận tâm sự dưới video nổ view (giống mỏ vàng YouTube MV) | Chỉ nên chạy cho Top 3–5 video viral nhất |
| 4 | **Instagram** | `apify~instagram-scraper` *(đang dùng)* | **`$$ PRO`** (~$2.3/1k) | Quét Carousel, Reels, Hashtag và Profile đối thủ | Nên giới hạn `resultsLimit <= 20` |
| 5 | **Instagram** | `apify~instagram-comment-scraper` | **`$$ PRO`** (~$2.0/1k) | **Stage 2 Enrich:** Đào bình luận đồng cảm dưới bài Carousel viral | Dùng để lấy ý tưởng phần 2 hoặc góc nhìn đối lập |
| 6 | **Facebook** | `apify~facebook-posts-scraper` *(đang dùng)* | **`$$ PRO`** (~$3–5/1k) | Quét bài Confession trên Fanpage công khai | Chi phí trung bình-cao, cần lọc trùng URL chặt |
| 7 | **Facebook** | `apify~facebook-groups-scraper` | **`$$$ EXPENSIVE ⚠️`** (~$5–10/1k) | **Săn Group tâm sự / Review đời sống** — chất lượng chuyện thật cao hơn Fanpage gấp nhiều lần | **⚠️ ĐẮT:** Cần Residential Proxy, dễ tốn `$0.15–$0.30`/lần chạy. Khóa `maxPosts <= 15` |
| 8 | **Facebook** | `apify~facebook-comments-scraper` | **`$$$ EXPENSIVE ⚠️`** (~$4–6/1k) | **Stage 2 Enrich:** Hút các comment kể chuyện thật cực hay dưới bài confession hot | **⚠️ ĐẮT:** Chỉ bật cho bài có `>= 500` likes |
| 9 | **Threads** | `apidojo~threads-scraper` / `futurizerush~threads-scraper` | **`$$ PRO`** (~$1.5–3/1k) | **Mỏ vàng Gen Z Việt Nam:** bài tâm sự ngắn, triết lý chữa lành — cực hợp `SYMBOLIC_ABSTRACT` & `TEXT_MESSAGE_DIARY` | Ưu tiên triển khai sớm vì văn phong khớp 100% với Pengu |
| 10 | **X / Twitter** | `apidojo~tweet-scraper` | **`$ BUDGET`** (~$0.4–1/1k) | Săn thread kể chuyện / quotes tâm lý học / chữa lành quốc tế để dịch song ngữ | Rẻ, tốc độ rất nhanh |
| 11 | **Google Trends** | `apify~google-trends-scraper` | **`$ BUDGET`** (~$0.5/1k) | Bắt sóng từ khóa nóng tại Việt Nam (`geo=VN`) trước khi bùng lên TikTok 24–48h | Làm mồi tự động gợi ý hashtag cho TikTok Radar |
| 12 | **Anti-Bot Web** | `apify~website-content-crawler` | **`$$$ EXPENSIVE ⚠️`** (~$8–15/1k trang) | Dùng Playwright + Residential Proxy vượt tường Cloudflare cho các diễn đàn/blog khó cào mà Readability/Jina thất bại | **⚠️ RẤT ĐẮT:** Chỉ dùng làm fallback cấp cuối hoặc cào trang đặc thù theo yêu cầu |

---

## 3. Chiến lược Cào Đa Tầng (2-Stage Scout → Deep Enrich Pipeline)

Thay vì dùng Actor đắt để cào tràn lan, Pengu chạy theo **phễu 2 tầng**:

```mermaid
flowchart LR
    S1["STAGE 1: WIDE SCOUT ($)<br/>TikTok Search · Threads · X · Google Trends<br/>Quét 30–50 bài thô (~$0.02/lần)"] --> A["DATA INTELLIGENCE ENGINE<br/>Velocity + ERI + MAD Outlier<br/>Chấm điểm định lượng 0–100"]
    A -->|"Điểm < 75"| SKIP["Lưu thống kê nền<br/>(Không tốn thêm tiền)"]
    A -->|"Top 3–5 bài<br/>Điểm ≥ 75 hoặc Tier S"| S2["STAGE 2: DEEP ENRICH ($$ / $$$)<br/>• Đào 30–50 Top Comments<br/>• Tải cấu trúc Slide Photo Mode<br/>• Phân tích Hook & Visual DNA"]
    S2 --> OUT["XUẤT ĐẦU RA GIÁ TRỊ CAO<br/>• ViralTrendBrief (03 Trend Radar)<br/>• Comment tâm sự → 01 Hộp duyệt"]
```

- **Lợi ích kinh tế:** Giảm **70–85% chi phí Apify** so với việc dùng Actor cao cấp cào từ đầu, nhưng vẫn lấy được **dữ liệu sâu nhất** (comments + slideshow visual structure) cho đúng những bài đáng làm truyện nhất.
- **Chế độ kích hoạt Stage 2:**
  - *Thủ công 1-click (Mặc định an toàn):* Trên thẻ bài trong `03 Trend Radar`, hiện nút **`⛏ Đào bình luận sâu (~$0.05)`** để người dùng chủ động chọn bài muốn khai thác.
  - *Tự động (Tùy chọn):* Bật cờ `autoEnrichTopN: 2` cho nguồn quan trọng (có trần chi phí `maxUsdPerRun`).

---

## 4. Năm Thuật toán Phân tích Dữ liệu Nâng cao (Data Intelligence Engine)

Toàn bộ logic phân tích đặt tại module mới `apps/api/src/modules/discovery/apify/analytics/` (tách hoàn toàn khỏi code gọi API và có bộ unit test Vitest riêng):

### Thuật toán 1: Time-Decay Velocity Score (Phát hiện Trend Đang Lên)
Một bài đạt `40.000 views` trong **4 giờ** giá trị hơn rất nhiều so với bài `300.000 views` đăng từ **5 tháng trước** (đã nguội).
- **Công thức:**
  $$\text{Velocity} = \frac{\text{Views}}{(\text{ageHours} + 2)^{1.35}}$$
- Chuẩn hóa log-scale về thang `0–100` (`velocityScore`):
  - `>= 80`: **🔥 Đang bùng nổ (Emerging)** — ưu tiên làm truyện ngay trong 24h!
  - `50–79`: **📈 Đang tăng đều (Rising)**
  - `< 50`: **🧊 Evergreen / Đã nguội** (vẫn có thể lấy ý tưởng nhưng không gấp).

### Thuật toán 2: Emotional Resonance Index (`ERI` — Chỉ số Đồng cảm cho Truyện tranh)
Với nội dung visual storytelling, **Lượt Lưu (Save/Collect)** và **Lượt Chia sẻ (Share)** phản ánh chính xác mức độ "chạm tim" hơn lượt xem thuần túy.
- **Công thức:**
  $$\text{ERI} = \frac{\text{Saves} \times 4.0 + \text{Shares} \times 3.5 + \text{Comments} \times 2.5 + \text{Likes} \times 1.0}{\max(\text{Views}, 1)} \times 1000$$
- **Bộ lọc loại nhiễu thông minh:** Bài có `Views` rất cao nhưng `ERI` cực thấp (clip nhảy, câu view nhảm, quảng cáo) sẽ bị hạ điểm tự động, đẩy các bài **Save/Share cao** lên đầu bảng!

### Thuật toán 3: Robust Log-MAD Competitor Outlier Detection (Chống lệch chuẩn)
Nâng cấp từ `views / median >= 2.5` hiện tại lên **Modified Z-Score trên phân phối logarit** (chống nhiễu khi kênh đối thủ có 1–2 video chục triệu view):
- Bước 1: Tính $x_i = \ln(\text{views}_i + 1)$ cho toàn bộ mẫu của 1 kênh đối thủ.
- Bước 2: Tính $\text{med} = \text{median}(x)$ và $\text{MAD} = \text{median}(|x_i - \text{med}|)$.
- Bước 3: Tính điểm đột biến:
  $$M_i = \frac{0.6745 \times (x_i - \text{med})}{\max(\text{MAD}, 0.15)}$$
- **Phân hạng rõ ràng trên UI:**
  - **`TIER S` ($M_i \ge 3.5$ hoặc tỷ lệ $\ge 5\times$):** Siêu đột biến — bắt buộc giải phẫu!
  - **`TIER A` ($2.5 \le M_i < 3.5$):** Nổ view mạnh.
  - **`TIER B` ($1.8 \le M_i < 2.5$):** Đáng chú ý.

### Thuật toán 4: Cross-Platform Trend Clustering (Gom cụm Sóng Lớn Đa Nền tảng)
Khi cùng một chủ đề (VD: *"Áp lực tuổi 25"*, *"Người yêu cũ gửi thiệp cưới"*) xuất hiện đồng thời trên **TikTok + Threads + FB Confession** trong cửa sổ 72 giờ:
- Trích xuất từ khóa chuẩn hóa (bỏ stop-word tiếng Việt + bigram) và tính **Cosine / Jaccard Similarity** giữa các bài mới và các `ViralTrendBrief` trong 7 ngày gần nhất.
- Nếu độ tương đồng $\ge 0.42$ → gộp vào cùng `clusterKey`, cộng **Cross-Platform Multiplier (`×1.35`)** vào điểm ưu tiên tổng hợp (`compositeViralScore`) và gắn badge **`🌐 ĐA NỀN TẢNG (TikTok + Threads)`**.

### Thuật toán 5: Hook & Visual DNA Reverse-Engineering (Gắn thẳng vào 6 Story Directions của Pengu)
Đầu ra AI phân tích Trend được nâng cấp để trả về cấu trúc có thể **dùng ngay cho sản xuất truyện**:
- **Phân loại `hookArchetype`:** `CONFESSION_PAIN` (Nỗi đau thầm kín) | `PLOT_TWIST_OPEN` (Cú twist câu 1) | `UNSENT_LETTER` (Thư/tin nhắn chưa gửi) | `HEALING_LISTICLE` (Danh sách chữa lành) | `NOSTALGIA_OBJECT` (Ký ức qua kỷ vật) | `POV_RELATABLE` (Góc nhìn nhập vai).
- **Ánh xạ trực tiếp sang 6 Story Directions của Pengu:** Tự gợi ý `recommendedDirection` (`SYMBOLIC_ABSTRACT`, `TEXT_MESSAGE_DIARY`, `POV_FIRST_PERSON`, `SINGLE_OBJECT_TIMELINE`, `LISTICLE_HEALING`, `CHARACTER_COMIC`) + `recommendedPanels` (6–12 khung).
- **Phân tích nhịp Slide (nếu là TikTok Photo Mode / IG Carousel):** Đếm số ảnh slide của bài gốc, trích xuất cấu trúc *Slide 1 (Hook) → Slide giữa (Đẩy cảm xúc) → Slide cuối (Chốt/CTA)*.

---

## 5. Lá chắn Kiểm soát Ngân sách (`ApifyCostGuardService`)

Vì bổ sung các Actor mạnh & đắt tiền (`TIER 3 — EXPENSIVE`), bắt buộc xây lớp bảo vệ chi phí 3 tầng:

1. **Đọc chi phí thực từ Apify API:**
   - Khi đồng bộ kết quả (`GET /v2/actor-runs/:runId`), đọc trường `usageTotalUsd` do chính Apify trả về và lưu vào bảng **`ApifyRunAudit`**.
2. **Trần chi phí cứng cho từng lần chạy (`maxTotalChargeUsd`):**
   - Truyền trực tiếp tham số `maxTotalChargeUsd` lên query/header của Apify Run API (`$0.05` cho Budget, `$0.25` cho Pro, `$0.50` cho Expensive — người dùng chỉnh được trong `.env`). Nếu Actor gặp sự cố lặp vô hạn, chính Apify sẽ tự cắt run ngay tại ngưỡng đó!
3. **Ngân sách tháng (`APIFY_MONTHLY_BUDGET_USD`, mặc định `$5.00`):**
   - Tính tổng `usageTotalUsd` trong tháng hiện tại từ `ApifyRunAudit`.
   - Chạm **80%**: Hiện cảnh báo màu vàng trên UI.
   - Chạm **100%**: Tự động chặn chạy các Actor `EXPENSIVE` và tắt chế độ tự động (vẫn cho phép người dùng chủ động override nếu muốn).

---

## 6. Thay đổi Database, Backend & Frontend

### 6.1. Database Schema (`prisma/schema.prisma`)
- **Bảng mới `ApifyRunAudit`:**
  - `id`, `sourceId`, `runId` (unique), `datasetId`, `actorId`, `actorTier`, `platform`, `stage` (`SCOUT` | `ENRICH`), `status`, `itemsCollected`, `trendsCreated`, `usageTotalUsd` (`Float`), `startedAt`, `finishedAt`, `errorMessage`.
- **Mở rộng `ViralTrendBrief` (hoặc chuẩn hóa trong `viralMetrics` JSON + thêm cột index):**
  - Thêm các trường có thể lọc/sắp xếp nhanh: `compositeScore` (`Int`), `velocityScore` (`Int`), `resonanceIndex` (`Float`), `outlierTier` (`String?` — `S`/`A`/`B`), `hookArchetype` (`String?`), `recommendedDirection` (`String?`), `clusterKey` (`String?`), `enrichedAt` (`DateTime?`).

### 6.2. Cấu trúc Module Backend mới
```text
apps/api/src/modules/discovery/apify/
├── apify.client.ts                     # Bổ sung maxTotalChargeUsd & đọc usageTotalUsd
├── apify-actor.registry.ts             # Registry 12 Actor (Tier, Cost, Input/Output Adapters)
├── apify-cost-guard.service.ts         # Kiểm tra ngân sách tháng & ghi bảng ApifyRunAudit
├── analytics/
│   ├── velocity-and-eri.util.ts        # Thuật toán 1 (Velocity) & Thuật toán 2 (ERI)
│   ├── mad-outlier.util.ts             # Thuật toán 3 (Log-MAD Z-Score Tier S/A/B)
│   ├── trend-clustering.util.ts        # Thuật toán 4 (Cross-Platform Clustering)
│   └── apify-analytics.spec.ts         # Bộ unit test Vitest cho toàn bộ công thức toán
├── apify-enrichment.service.ts         # Stage 2 Deep Enrich (Comments + Photo Mode Slides)
└── apify-discovery.service.ts          # Orchestrator nối Registry + CostGuard + Analytics
```

### 6.3. Nâng cấp Giao diện Frontend (bám sát Darkroom & Archival Print)
1. **Trong `02 Kênh săn truyện → Apify Viral` (`ApifyChannelWorkspace.tsx`):**
   - **Thanh Ngân sách Tháng (Cost Meter):** `ĐÃ DÙNG THÁNG NÀY: $1.24 / $5.00 [████░░░░░░] 25%`.
   - **Bộ chọn Actor trực quan theo 3 Tầng:** Chọn nền tảng (`TikTok` / `Instagram` / `Facebook` / `Threads` / `X` / `Google Trends` / `Anti-Bot Web`) → chọn Actor kèm badge giá (`$`, `$$`, `$$$ ĐẮT ⚠️`).
   - Khi chọn Actor tầng `EXPENSIVE`: hiện hộp cảnh báo chi phí màu đỏ mảnh và tự khóa mặc định `maxItems = 15`.
2. **Trong `03 Trend Radar` (`ViralTrendRadarPanel.tsx`):**
   - Hiển thị 3 chỉ số thông minh mới ngay trong thẻ chi tiết: **`VELOCITY`**, **`CẢM XÚC (ERI)`**, **`OUTLIER TIER (S/A/B)`** và badge **`🌐 ĐA NỀN TẢNG`** nếu gom cụm được.
   - Hiện badge **`HƯỚNG GỢI Ý: Doodle Trừu tượng · 8 khung`** + **`HOOK ARCHETYPE`**.
   - Nút **`⛏ Đào bình luận sâu (Stage 2)`** ngay trên các bài mẫu nổ view (có hiện ước tính phí `~$0.05` trước khi bấm).

---

## 7. Lộ trình Triển khai 4 Phase (An toàn, không phá luồng v1)

| Phase | Phạm vi công việc | Kết quả đạt được | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Actor Registry & Cost Guard** | Tạo `apify-actor.registry.ts`, `ApifyRunAudit` (Prisma migration), `apify-cost-guard.service.ts`, bổ sung `maxTotalChargeUsd` & `usageTotalUsd`, thêm **Threads + X + Google Trends** vào Registry | Mở rộng lên 6 nền tảng, đo được từng cent Apify đã tiêu trên UI, có trần chống cháy ví | ~3–4 giờ |
| **Phase 2: Data Intelligence Engine** | Implement 4 thuật toán (`Velocity`, `ERI`, `Log-MAD Outlier Tier S/A/B`, `Cross-Platform Clustering`) + viết unit tests Vitest + nâng cấp prompt phân tích Hook Archetype & 6 Directions | Trend Radar lọc sạch rác, tự đẩy sóng mới & bài chạm cảm xúc lên đầu bảng | ~3–4 giờ |
| **Phase 3: Premium Actors & Stage 2 Enrich** | Tích hợp các Actor mạnh/đắt (`clockworks~tiktok-scraper` Photo Mode, `tiktok-comments-scraper`, `facebook-groups-scraper`, `facebook-comments-scraper`, `website-content-crawler`) + `apify-enrichment.service.ts` | Có nút 1-click đào mỏ vàng bình luận TikTok/FB/IG & săn Group tâm sự kín | ~3–4 giờ |
| **Phase 4: Frontend UI Upgrade** | Nâng cấp `ApifyChannelWorkspace` (Cost Meter + 3-Tier Actor Selector + cảnh báo đắt tiền) & `ViralTrendRadarPanel` (chỉ số Velocity/ERI/Tier S + nút Stage 2 Enrich) | Giao diện trực quan, minh bạch chi phí, sẵn sàng nối vào Agent Harness (`tool_call`) sau này | ~2–3 giờ |

---

## 8. Biến môi trường bổ sung (khi triển khai)

```env
# Ngân sách Apify tối đa mỗi tháng (USD) — tự cảnh báo ở 80%, khóa Actor đắt ở 100%
APIFY_MONTHLY_BUDGET_USD=5.00
# Trần chi phí cứng cho 1 lần chạy theo tầng (truyền thẳng lên Apify API)
APIFY_MAX_USD_BUDGET_RUN=0.05
APIFY_MAX_USD_PRO_RUN=0.25
APIFY_MAX_USD_EXPENSIVE_RUN=0.50
```
