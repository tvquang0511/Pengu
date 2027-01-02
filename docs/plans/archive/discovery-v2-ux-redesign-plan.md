# Kế hoạch Thiết kế lại "02 Săn truyện" (Discovery v2 — Editorial Newsroom Redesign)

> **Mục tiêu:** Biến trang `02 Săn truyện` từ một màn hình nhiều form ghép nối thành một **Bàn biên tập tin tức chuyên nghiệp (Editorial Triage Desk)** — rõ ràng, minh bạch trạng thái/chi phí, thao tác nhanh gấp 5–10 lần, và có kiến trúc component sạch để dễ nâng cấp về sau (kể cả khi nối lớp Agent Harness & `tool_call`).

---

## 1. Chẩn đoán 6 điểm nghẽn của giao diện hiện tại

Qua kiểm tra trực tiếp mã nguồn tại `apps/web/src/features/discovery/`, có 6 nguyên nhân chính khiến người dùng cảm thấy rối và khó nắm bắt:

1. **Quá tải form thêm nguồn (`SourcesManager.tsx` — ~1.200 dòng):**
   - Form `+ Thêm nguồn mới` là một dải ngang gồm nhiều ô input nhỏ không có nhãn rõ ràng, tự biến hình qua **7 loại nguồn hoàn toàn khác nhau** (`RSS`, `REDDIT`, `YOUTUBE_COMMENTS`, `YOUTUBE_TRANSCRIPT`, `APIFY_FB_CONFESSION`, `APIFY_TREND_RADAR`, `APIFY_COMPETITOR`).
   - Không giải thích **logic quét của từng kênh**, **kênh nào miễn phí / tốn credit Apify**, hay **kênh nào đang thiếu biến `.env`** → người dùng không biết mình đang cấu hình gì.
2. **Trùng lặp điểm vào giữa `Kho nguồn` và `Sáng tạo & Nhập nhanh`:**
   - Cùng là dán link YouTube hay RSS nhưng tồn tại ở 2 nơi khác nhau (`SourcesManager` vs `QuickCollectBar`) với tên gọi và tham số lệch nhau, gây lúng túng giữa *"lưu làm nguồn định kỳ"* và *"quét nhanh 1 lần"*.
3. **Hộp duyệt (`CollectorInbox.tsx` — 709 dòng) & Chi tiết bài (`CandidateDetailPane.tsx` — 862 dòng) bị quá tải thị giác:**
   - Thanh lọc có tới **11 bộ lọc rời rạc** dàn trải cùng lúc.
   - Khung chi tiết bên phải xếp chồng dọc quá nhiều khối (Header → Nút hành động → Điểm AI → Gợi ý Direction → Bản dịch song ngữ → Toàn văn → Ghi chú → Comic liên kết) nên phải cuộn rất dài mới bấm được nút **Duyệt / Loại**.
   - Thiếu **phím tắt duyệt nhanh** (`J/K/A/X/B`) cho quy trình biên tập số lượng lớn.
4. **Thiếu trung tâm trạng thái kênh & nhật ký chạy (Observability):**
   - Người dùng không biết ngay trên UI kênh nào đã sẵn sàng (`YOUTUBE_API_KEY`, `APIFY_API_TOKEN`, `TELEGRAM_BOT_TOKEN`, `DISCOVERY_INGEST_API_KEY`).
   - Khi bấm `Quét tất cả` hoặc chạy Apify async, chỉ hiện toast thoáng qua rồi mất — không có bảng xem lại lần quét nào thành công, lần nào lỗi 404/403, hút được bao nhiêu bài mới vs bỏ qua trùng.
5. **Cổng Ingest (Webhook / Telegram) bị chôn sâu dưới đáy trang:**
   - Nằm tuốt cuối `SourcesManager.tsx`, rất khó tìm và tách rời khỏi tư duy quản lý kênh đầu vào.
6. **Nút `Bộ lọc rác` bung khối lớn chèn giữa trang:**
   - Khi bật `CollectorSettingsPanel`, toàn bộ nội dung bên dưới bị đẩy tụt xuống, phá vỡ bố cục dọc của trang.

---

## 2. Triết lý thiết kế Discovery v2 ("Newsroom Triage Desk")

Giữ nguyên 100% bản sắc **Warm Archival Print / Editorial Darkroom** của Pengu (nền Paper `#FAF7F2` / Ink `#111111`, viền `1px` sắc nét `0px` radius, điểm nhấn đỏ son `#D9381E`, font monospace cho số liệu), đồng thời áp dụng 4 nguyên tắc UX hiện đại (lấy cảm hứng từ **Linear + Readwise Reader**):

1. **Progressive Disclosure (Ẩn phức tạp, hiện đúng lúc):** Màn hình chính luôn thoáng; các cấu hình phức tạp (`Thêm nguồn mới`, `Bộ lọc rác`, `Nhật ký quét`) mở trong **Slide-over Drawer** bên phải để không phá vỡ layout.
2. **Self-Documenting UI (Giao diện tự giải thích):** Mỗi loại kênh đều có **thẻ mô tả 1 dòng + badge chi phí (`FREE` / `FREE QUOTA` / `APIFY CREDITS`) + trạng thái `.env`** ngay nơi người dùng chọn.
3. **1-Click & Keyboard-First Triage:** Hộp duyệt tối ưu cho tốc độ ra quyết định — nhìn điểm AI + gợi ý Direction + 3 dòng đầu → bấm `A` (Duyệt) hoặc `X` (Loại) trong 2 giây.
4. **1 Ô Dán Thông Minh (Smart Universal Capture):** Khi nhập nhanh, người dùng chỉ cần dán bất kỳ thứ gì (link YouTube, link báo, link RSS, hoặc đoạn tâm sự) — hệ thống tự nhận diện và mở đúng tùy chọn.

---

## 3. Kiến trúc Thông tin (IA) & Wireframe đề xuất

### 3.1. Thanh đỉnh trang (Compact Header + Channel Readiness Strip)

Thay vì 4 ô số khổng lồ chiếm nửa màn hình + nút `Bộ lọc rác` đẩy layout xuống:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ 02 / SĂN TRUYỆN                                                              │
│ Bàn biên tập nguồn truyện          [⚡ Nhập nhanh]  [⚙ Bộ lọc rác]  [📋 Log] │
├──────────────────────────────────────────────────────────────────────────────┤
│ CHỜ DUYỆT: 24  │  ĐÃ DUYỆT: 18  │  TREND MỚI: 5  │  KÊNH SẴN SÀNG: 5/7 🟢   │
└──────────────────────────────────────────────────────────────────────────────┘
  01 Hộp duyệt (24)    02 Kênh & Nguồn (14)    03 Trend Radar (5)    04 Seed Studio
```

- **Nút `⚡ Nhập nhanh`** mở ngay **Quick Capture Modal/Drawer** từ bất kỳ tab nào (không cần chuyển sang tab 04 rồi quay lại tab 01).
- **Nút `⚙ Bộ lọc rác`** mở Slide-over Drawer cấu hình từ khóa chặn, độ dài tối thiểu, lọc trùng.
- **Nút `📋 Log` (Activity Drawer)** hiển thị lịch sử 20 lần quét gần nhất (kênh nào, trạng thái `OK/ERROR`, `+X bài mới / Y trùng`, lỗi chi tiết nếu có).
- **Badge `KÊNH SẴN SÀNG: 5/7`** bấm vào xem ngay checklist sức khỏe cấu hình (`RSS ✅`, `Reddit ✅`, `YouTube MV ✅`, `YouTube Radio ✅`, `Apify ✅`, `Telegram ⚠️ thiếu token`, `Webhook ⚠️ thiếu key`).

---

### 3.2. Tab `01 Hộp duyệt` (Editorial Triage Desk)

Thiết kế lại theo bố cục **Master-Detail 2 cột (38% danh sách / 62% bàn đọc)** với chiều cao cố định theo viewport (`h-[calc(100vh-220px)]`) để cuộn độc lập 2 bên:

#### A. Thanh Smart View Presets (thay cho 11 bộ lọc rối)
- Dòng 1 — **5 nút lọc nhanh 1-click (Segmented Tabs):**
  - `Chờ duyệt` (mặc định — tập trung vào việc cần làm!)
  - `Điểm cao ≥ 75`
  - `Cần dịch (EN)`
  - `Đã đánh dấu ★`
  - `Tất cả / Đã duyệt`
- Dòng 2 — **Ô tìm kiếm + Sắp xếp (`Mới nhất` / `Điểm AI cao nhất` / `Tương tác cao nhất`) + nút `Bộ lọc nâng cao (N)`** (mở popover nhỏ chứa Nguồn, Tag, Ngày, Độ dài khi thật sự cần).
- **Bulk Action Bar** chỉ hiện gọn ở đáy cột trái khi tick chọn `>= 1` bài (`Duyệt nhanh`, `Chấm điểm AI`, `Loại bỏ`, `Xóa`).

#### B. Thẻ bài bên cột trái (Dense Scannable Card)
Mỗi thẻ hiển thị tối đa **3 lớp thông tin rõ ràng** (không nhồi nhét):
1. **Dòng trên:** `[Badge nguồn màu/icon: YT MV / REDDIT / RSS / APIFY]` + `Thời gian` + **`[Điểm AI: 84]`** (màu xanh/vàng/xám).
2. **Dòng giữa:** **Tiêu đề tối đa 2 dòng** (đậm, rõ).
3. **Dòng dưới:** `[Badge Direction AI gợi ý: Doodle · 8 khung]` + `[Badge EN / Đã dịch VI]` + `[Like/Upvote nếu có]`.

#### C. Bàn đọc & Duyệt bên cột phải (`CandidateDetailPane` thiết kế lại)
1. **Sticky Header & Action Bar (luôn dính trên cùng, không bao giờ mất nút khi cuộn):**
   - Trái: Tiêu đề + Link gốc + Badge trạng thái (`PENDING` / `APPROVED` / `REJECTED`).
   - Phải: 3 nút hành động chính rõ cấp bậc:
     - **`Duyệt & Mở Kho truyện` (Primary đỏ son)** — phím tắt `A`
     - **`Dịch sang VI`** (nếu bài tiếng Anh chưa dịch) — phím tắt `T`
     - **`Loại`** (Ghost) — phím tắt `X` + Menu `⋯` (`Chấm lại AI`, `Tải lại bài gốc`, `Xóa vĩnh viễn`).
2. **3 Tab con gọn gàng bên trong bàn đọc:**
   - **Tab 1: `Nội dung & Dịch`** (Mặc định)
     - Nếu bài tiếng Việt: hiển thị bài đọc sạch kiểu báo giấy (font dễ đọc, có nút `Sửa nội dung` inline).
     - Nếu bài ngoại ngữ: thanh chuyển nhanh `Song ngữ (2 cột)` | `Bản dịch VI` | `Bản gốc EN` + checkbox xác nhận bản quyền gọn gàng.
   - **Tab 2: `Phân tích AI & Gợi ý`**
     - 3 thanh điểm ngang sắc nét: **Hook** / **Visual** / **Emotion** + nhận xét ngắn của AI.
     - **Khối Gợi ý Hướng kể chuyện (Top-2 Direction Cards):** hiện `fitScore`, `số khung đề xuất`, lý do phù hợp + nút **`Duyệt & Tạo Comic theo hướng này →`** đi thẳng sang Xưởng Comic!
   - **Tab 3: `Ghi chú & Liên kết`**
     - Ghi chú biên tập viên, metadata gốc (videoId, likeCount, extractor), và danh sách Comic đã tạo từ bài này.
3. **Thanh gợi ý phím tắt mảnh ở đáy màn hình:** `J / K Di chuyển` · `A Duyệt` · `X Loại` · `B Đánh dấu` · `T Dịch`.

---

### 3.3. Tab `02 Kênh săn truyện` — Kiến trúc Hub-and-Spoke (Tách riêng từng kênh + Quản lý chung nhanh gọn)

> **Nguyên tắc cốt lõi:** Mỗi cách săn truyện có một **không gian quản lý & xử lý riêng biệt** (đúng form, đúng tham số, đúng giải thích logic và chi phí của kênh đó — không trộn chung), đồng thời có một màn hình **`★ Tổng quan & Chạy nhanh`** ngay đầu để điều phối chung trong 1 cú click.

```text
┌───────────────────────────┬──────────────────────────────────────────────────────────┐
│ CỘT TRÁI: CHANNEL RAIL    │ CỘT PHẢI: WORKSPACE CHUYÊN BIỆT CỦA KÊNH ĐANG CHỌN       │
│ (240px cố định)           │                                                          │
├───────────────────────────┤  [Tiêu đề kênh] · [Đèn trạng thái .env] · [Badge chi phí]│
│ ★ Tổng quan & Chạy nhanh  │  Mô tả 1 dòng logic quét của kênh này                    │
│ ───────────────────────── │  ──────────────────────────────────────────────────────  │
│ KÊNH TỰ ĐỘNG QUÉT (PULL)  │                                                          │
│ 📰 RSS & Báo mạng     (5) │  • Khối thêm / quét nhanh chuyên biệt cho đúng kênh này  │
│ 🟠 Reddit             (3) │  • Danh sách nguồn ĐÃ LƯU chỉ thuộc kênh này             │
│ ▶️ YouTube (MV/Radio) (2) │    (có nút: Quét ngay · Sửa · Bật/Tắt · Xóa)             │
│ 🔥 Apify Viral        (4) │  • Trạng thái lần quét gần nhất & lỗi (nếu có)           │
│ ───────────────────────── │                                                          │
│ KÊNH ĐẨY VÀO (PUSH)       │                                                          │
│ 🤖 Telegram & Webhook     │                                                          │
│ ⚡ Nhập nhanh (1 lần)     │                                                          │
└───────────────────────────┴──────────────────────────────────────────────────────────┘
```

#### A. Điểm quản lý chung nhanh gọn (`★ Tổng quan & Chạy nhanh` — mặc định khi mở Tab 02)
Dành cho nhu cầu hàng ngày muốn kiểm soát toàn bộ hệ thống trong 5 giây:
- **Thanh hành động nhanh 1-click:**
  - `[ ▶ Quét tất cả kênh Miễn phí ]` (chạy RSS + Reddit + YouTube Radio — 0 đồng, an toàn tuyệt đối).
  - `[ ▶ Quét YouTube MV ]` (dùng YouTube free quota).
  - `[ 🔥 Chạy các nguồn Apify ]` (tách riêng, có hiện cảnh báo số nguồn Apify đang bật để tránh bấm nhầm tốn credit).
- **Lưới Sức khỏe Kênh (Channel Readiness Grid):** 6 thẻ nhỏ hiển thị trạng thái `.env` + số nguồn đang bật (`RSS 5/5 🟢`, `Reddit 3/3 🟢`, `YouTube 2/2 🟢`, `Apify 4/4 🟢`, `Telegram 🟡 thiếu token`, `Webhook 🟡 thiếu key`). Bấm vào thẻ nào nhảy thẳng sang phòng quản lý của kênh đó.
- **Bảng Quản lý Nhanh (Quick Control Table):** Liệt kê gọn tất cả nguồn đang lưu ở mọi kênh với **Switch bật/tắt**, **Nút Quét 1-click**, và **Kết quả lần chạy gần nhất** (`+12 bài · 2 giờ trước` hoặc `Lỗi 404`).

#### B. 6 Phòng quản lý chuyên biệt cho từng cách săn truyện
Mỗi mục bên Left Rail mở ra một bộ giao diện thiết kế riêng theo đúng đặc thù của kênh đó:

1. **`📰 RSS & Báo mạng` (`RssChannelWorkspace`):**
   - Form chuyên biệt chỉ gồm: Tên nguồn, RSS URL, Chủ đề, công tắc `Tự bóc toàn văn (Readability)`.
   - Có nút **Gợi ý nguồn báo Việt/EN phổ biến** (1-click điền mẫu) + bảng chỉ liệt kê nguồn RSS.
2. **`🟠 Reddit` (`RedditChannelWorkspace`):**
   - Form chuyên biệt: Tên nguồn, Subreddit (`r/...`), `Min Upvotes`, Chủ đề.
   - Ghi chú rõ cơ chế tự động dự phòng **Arctic Shift** khi Reddit chặn IP + gợi ý các subreddit hay (`unsentletters`, `TrueOffMyChest`, `BreakUps`...).
3. **`▶️ YouTube (MV & Radio)` (`YoutubeChannelWorkspace`):**
   - Chia rõ 2 phân mục con bên trong:
     - **Bình luận MV (`YOUTUBE_COMMENTS`)**: hiện đèn trạng thái `YOUTUBE_API_KEY`, form dán 1 hoặc nhiều link MV, chỉnh `Min Likes` + `Min ký tự` (có nút chọn nhanh *An toàn 20 like* / *Rộng 5 like*), kèm giải thích ngắn 1 dòng về logic quét top comments.
     - **Phụ đề Radio / Podcast (`YOUTUBE_TRANSCRIPT`)**: hiện badge `MIỄN PHÍ · KHÔNG CẦN KEY`, form dán link video có CC.
   - Có nút **Quét thử 1 link ngay** ngay trên cùng mà không bắt buộc phải lưu nguồn trước.
4. **`🔥 Apify Viral & Đối thủ` (`ApifyChannelWorkspace`):**
   - Hiện đèn trạng thái `APIFY_API_TOKEN` + **hộp nhắc kiểm soát chi phí** (ước tính `~$0.4/1k items`, giới hạn số mẫu/lần chạy).
   - Chia rõ 3 loại tác vụ Apify: **FB Confession**, **TikTok / IG Trend Radar**, và **Săn bài nổ view Đối thủ (`>= 2.5×` median)**.
   - Hiển thị danh sách nguồn Apify + **Trạng thái các Run Async đang chạy** + nút nhảy thẳng sang `03 Trend Radar`.
5. **`🤖 Telegram & Webhook` (`ExternalIntegrationsWorkspace`):**
   - Không trộn vào danh sách nguồn quét; hiển thị dạng **2 thẻ Tích hợp chuyên nghiệp**:
     - **Cổng Ingest API (`n8n` / iOS Shortcuts):** Trạng thái `DISCOVERY_INGEST_API_KEY`, Endpoint URL có nút Copy, đoạn `curl` mẫu copy 1-click, nút **Test gửi 1 bài mẫu vào Hộp duyệt**.
     - **Telegram Bot trực tiếp:** Trạng thái `TELEGRAM_BOT_TOKEN` & `TELEGRAM_WEBHOOK_SECRET`, danh sách Chat ID đang cho phép, câu lệnh `setWebhook` điền sẵn domain.
6. **`⚡ Nhập nhanh (1 lần)` (`QuickCaptureWorkspace`):**
   - 1 ô dán thông minh duy nhất: dán bất kỳ link YouTube / RSS / bài báo / đoạn văn bản tâm sự → tự nhận diện loại và đẩy thẳng vào **01 Hộp duyệt** mà không cần tạo nguồn lưu lại.
   - *(Ngoài ra vẫn có nút `⚡ Nhập nhanh` ở thanh đỉnh trang để mở nhanh dạng Drawer từ bất kỳ tab nào.)*

> **Khả năng mở rộng dài hạn:** Sau này khi thêm cách săn truyện thứ 7, thứ 8 (ví dụ: *Threads*, *Spotify Podcast*, *AI Agent tự săn*), chỉ cần thêm 1 mục trên Left Rail và 1 component `*ChannelWorkspace.tsx` độc lập — không ảnh hưởng hay làm phình các kênh cũ.

---

### 3.4. Tab `03 Trend Radar` (Viral Intelligence)

Giữ bố cục 2 cột (Danh sách Run bên trái / Nội dung phân tích bên phải) mà bạn đã ưng ý, nâng cấp thêm 4 điểm:
1. **Lọc trạng thái xử lý:** `Chưa viết truyện` / `Đã viết truyện` / `Tất cả` + lọc theo `Nền tảng (TikTok / IG / Outlier)`.
2. **Thẻ chỉ số gọn & đồng bộ:** Các ô `TB VIEWS`, `TOP SHARES`, `MẪU QUÉT` nằm gọn chuẩn lưới bên trong thẻ chi tiết.
3. **Luồng hành động liền mạch:** Khi bấm **`Remix thành truyện`** từ một Trend hoặc Hook, có tùy chọn:
   - *Đưa vào Hộp duyệt* (mở ngay bài đó ở Tab 01), hoặc
   - *Mở thẳng Kho truyện để chọn Direction & Vẽ*.
4. **Liên kết ngược về nguồn Apify:** Hiển thị rõ Run này chạy từ nguồn nào, lúc nào, tốn bao nhiêu mẫu, và có nút `Quét lại nguồn này`.

---

### 3.5. Tab `04 Seed Studio` + `⚡ Nhập nhanh` (Universal Quick Capture)

- **Tách `QuickCollectBar` thành Global Drawer `⚡ Nhập nhanh`** mở được từ mọi tab trong Săn truyện:
  - **1 ô dán thông minh duy nhất:**
    - Dán `youtube.com/...` hoặc `youtu.be/...` → tự hiện công tắc chọn `Quét Bình luận MV` hay `Bóc Phụ đề Radio` + nút Quét ngay.
    - Dán `...rss` hoặc `.xml` → tự nhận diện RSS Feed.
    - Dán link bài báo bất kỳ (`vnexpress.net/...`, `spiderum.com/...`) → tự bóc bài sạch bằng Readability.
    - Dán đoạn văn dài (`> 80` ký tự không phải URL) → tự chuyển sang chế độ **Nhập văn bản thủ công** & tự gợi ý tiêu đề từ câu đầu tiên!
- **Tab `04 Seed Studio`** trở thành phòng sáng tạo ý tưởng gốc chuyên biệt (chọn Ma trận Chủ đề × Bối cảnh × Cảm xúc × Direction mục tiêu → sinh 3–5 hạt giống truyện → chọn đẩy vào Hộp duyệt).

---

## 4. Đặc tả Giao diện & Trải nghiệm UI (Visual Design Spec — Chuẩn 10×)

> **Nguyên tắc vàng:** Không đổi nhận diện thương hiệu của Pengu, mà **nâng tầm độ hoàn thiện (UI Craft)** của hệ thống **Darkroom & Archival Print** (`apps/web/src/app/globals.css`) lên ngang tầm **Linear / Readwise Reader** trên cả **Paper Mode (sáng)** và **Darkroom Mode (tối)**.

### 4.1. So sánh trực quan: Trước → Sau

| Vùng giao diện | Hiện tại (Chưa tối ưu) | Sau nâng cấp (Discovery v2) |
| :--- | :--- | :--- |
| **Đỉnh trang & Thống kê** | 4 ô số rất to (`38px`) chiếm nhiều chiều cao + nút `Bộ lọc rác` bung hộp lớn đẩy tụt trang | **Compact Stat Bar** 1 dòng tinh gọn (`height ~56px`) + 3 nút tiện ích mở **Slide-over Drawer** |
| **Cột đọc bài (Hộp duyệt)** | Cuộn trang dài cả màn hình, nút Duyệt/Loại trôi mất khi đọc truyện dài, toàn văn dùng sans-serif chật | **Viewport-locked Split View** (`38% / 62%`), **Sticky Action Bar**, văn bản đọc bằng **serif `Newsreader` `16px/1.75` (`max-w-[66ch]`)** êm mắt như báo in |
| **Bộ lọc Hộp duyệt** | 11 ô dropdown/input dàn trải, nhìn vào bị ngợp | **5 Smart Presets 1-click** + 1 ô search + 1 nút `Lọc nâng cao` (popover) |
| **Thẻ bài trong danh sách** | Nhồi nhiều badge, khó quét nhanh bằng mắt | **Tối đa 3 dòng cố định**, đường kẻ dọc đỏ `2px` (`border-l-2 border-vermilion`) đánh dấu bài đang mở, điểm AI dùng đúng bộ màu `--score-*` |
| **Quản lý các cách săn truyện** | 1 form ngang biến hình theo 7 loại + 1 danh sách trộn chung tất cả, nút `Quét tất cả` dễ bấm nhầm tốn Apify | **Hub-and-Spoke Left Rail:** Mỗi cách săn có **phòng quản lý riêng** (RSS, Reddit, YouTube, Apify, Telegram/Webhook, Nhập nhanh) + **`★ Tổng quan & Chạy nhanh`** để điều phối chung trong 1 click |
| **Phản hồi khi thao tác** | Chờ API rồi mới đổi màn hình; trạng thái tải là chữ đơn điệu | **Optimistic UI** (bấm Duyệt/Loại chuyển ngay bài kế tiếp trong `0ms`), **Skeleton Loader** đúng khung, **Empty State có nút CTA** |

---

### 4.2. Kỷ luật Màu sắc, Bề mặt & Typography (dùng đúng token sẵn có)

- **Phân cấp bề mặt (Surface Hierarchy):**
  - Nền ngoài cùng: `bg-canvas` (`#f5f0e8` sáng / `#12100e` tối)
  - Bảng / Cột danh sách / Khung đọc: `bg-surface` (`#fcf9f4` / `#191614`) + viền `1px border-hairline`
  - Trạng thái Hover / Card đang chọn / Drawer header: `bg-elevated` (`#efe9de` / `#211d1a`)
  - Điểm nhấn hành động chính duy nhất trên mỗi màn hình: `bg-vermilion` (`#eb4526`) — **không lạm dụng nhiều nút đỏ cạnh nhau**; hành động phụ dùng `border-hairline hover:bg-elevated`, hành động xóa/loại dùng ghost `hover:text-[var(--status-danger)]`.
- **Hình học nhất quán:** Giữ nguyên **`0px` border-radius** sắc nét (kể cả switch bật/tắt `sc-switch`, badge, button, drawer) — tạo cảm giác ấn phẩm biên tập cao cấp, khác biệt hoàn toàn với các dashboard bo tròn đại trà.
- **Phân tầng Typography:**
  - **Tiêu đề khu vực / Tiêu đề truyện:** `font-sans font-bold tracking-[-0.03em] text-ink`
  - **Nội dung truyện trong bàn đọc:** `font-serif text-[16px] leading-[1.78] text-ink` trong khung `max-w-[66ch]` (tối ưu đọc truyện dài không mỏi mắt)
  - **Số liệu, điểm AI, ngày giờ, mã nguồn, phím tắt `<kbd>`:** `font-mono text-[11px]–[12px] tabular-nums`

---

### 4.3. Giải phẫu chi tiết 5 thành phần UI cốt lõi

#### 1. Thẻ bài trong Hộp duyệt (`CandidateListItem`)
```text
┃ [YT MV]  2 giờ trước                                  [86]
┃ Mùa đông năm đó ông nội giao cho tôi một nhiệm vụ...
┃ Doodle · 8 khung   ·   VI   ·   ♥ 412
```
- Padding cố định `px-4 py-3`, ngăn cách bằng `border-b border-hairline`.
- Khi được chọn: `bg-elevated border-l-2 border-l-vermilion` (trượt mượt khi bấm `J`/`K`).
- **Luật tối đa 3 badge:** Không hiển thị tag dài hay URL thô trong danh sách; mọi chi tiết sâu nằm bên cột đọc.
- **Điểm AI:** Ô vuông nhỏ `font-mono font-bold` bên góc phải, dùng chính xác biến `--score-excellent` (≥85), `--score-strong` (75–84), `--score-good` (60–74), `--score-review` (45–59), `--score-low` (<45).

#### 2. Bàn đọc & Sticky Action Bar (`CandidateDetailHeader` + 3 Tabs)
- **Thanh công cụ dính trên cùng (`sticky top-0 z-10 bg-surface/95 backdrop-blur-sm border-b border-hairline px-6 py-3`):**
  - Trái: Breadcrumb nhỏ (`Nguồn · Ngày · Tương tác`) + nút mở link gốc `↗`.
  - Phải: Nhóm nút rõ thứ bậc:
    - `[ ✓ Duyệt (A) ]` (Primary `bg-vermilion`)
    - `[ Dịch VI (T) ]` (Secondary — chỉ hiện khi bài ngoại ngữ chưa dịch)
    - `[ ✕ Loại (X) ]` (Ghost)
    - `[ ★ ]` (Bookmark toggle `B`) + `[ ⋯ ]` (Dropdown: *Chấm lại AI*, *Tải lại toàn văn*, *Xóa*).
- **3 Tab con gạch chân đỏ mảnh (`Nội dung & Dịch` | `Phân tích AI & Gợi ý` | `Ghi chú & Liên kết`):**
  - Giảm 70% chiều dài cuộn ở chế độ mặc định.
  - Ở tab `Nội dung & Dịch`, nếu là bài song ngữ: thanh chuyển đổi `Song ngữ 2 cột | Chỉ tiếng Việt | Chỉ bản gốc` đặt gọn góc trên phải khung đọc, 2 cột có đường chia dọc `border-hairline` rất sạch.

#### 3. Slide-over Drawer chuẩn chung (`StudioDrawer`)
Tái sử dụng 1 component `StudioDrawer` thống nhất cho 4 tác vụ phụ: **`⚡ Nhập nhanh`**, **`✏️ Sửa nguồn`**, **`⚙ Bộ lọc rác`**, và **`📋 Nhật ký quét`**:
- Chiều rộng `w-full max-w-[540px]`, cố định bên phải, viền trái `border-l border-line-strong`, nền `bg-surface`, lớp phủ ngoài `bg-ink/25 backdrop-blur-[1px]`.
- Cấu trúc 3 phần cố định: **Header (Eyebrow + Title + nút `✕`)** → **Body cuộn độc lập** → **Footer cố định (nút Hủy + nút Xác nhận)**.
- Hỗ trợ bấm `Esc` hoặc click vùng tối bên ngoài để đóng.

#### 4. Lưới Sức khỏe Kênh trong `★ Tổng quan & Chạy nhanh` (`ChannelsOverviewHub`)
Hiển thị lưới thẻ trạng thái gọn gàng cho tất cả các kênh — bấm vào thẻ nào nhảy thẳng vào phòng quản lý riêng của kênh đó:
```text
┌──────────────────────────────┐  ┌──────────────────────────────┐
│ 🎬 YOUTUBE (MV & RADIO)      │  │ 🔥 APIFY VIRAL & ĐỐI THỦ     │
│ Bình luận MV & phụ đề CC.    │  │ FB Confession · TikTok · IG. │
│ 2 nguồn đang bật             │  │ 4 nguồn đang bật             │
│ [FREE QUOTA]   🟢 Sẵn sàng   │  │ [APIFY $]      🟢 Sẵn sàng   │
└──────────────────────────────┘  └──────────────────────────────┘
```
- Nếu kênh nào thiếu `.env` (VD: chưa có `TELEGRAM_BOT_TOKEN` hay `DISCOVERY_INGEST_API_KEY`), hiện đèn **`🟡 Thiếu biến môi trường`** + tên biến cần thêm, tránh để người dùng cấu hình xong bấm chạy rồi mới báo lỗi.

#### 5. Micro-Interactions, States & Responsive
- **Optimistic Triage:** Khi bấm `Duyệt (A)` hoặc `Loại (X)` ở tab `Chờ duyệt`, bài đó biến mất mượt khỏi danh sách chờ và con trỏ **tự nhảy ngay sang bài kế tiếp** (kèm Toast có nút `Hoàn tác` nếu lỡ tay).
- **Skeleton Loaders:** Hiển thị khung xương 6 dòng ở cột trái + khung bài viết ở cột phải khi đang tải lần đầu (không giật layout).
- **Actionable Empty States:** Khi tab `Chờ duyệt` trống → hiện thông điệp chúc mừng *"Hộp duyệt đã sạch! 🎉"* + 2 nút CTA: `[ ⚡ Nhập nhanh 1 bài ]` và `[ 🔄 Quét các nguồn miễn phí ]`.
- **Keyboard Shortcut Strip:** Dải mảnh `h-8 border-t border-hairline bg-elevated/60` dưới đáy Hộp duyệt hiển thị `<kbd>J</kbd> <kbd>K</kbd> Di chuyển · <kbd>A</kbd> Duyệt · <kbd>X</kbd> Loại · <kbd>B</kbd> Lưu · <kbd>T</kbd> Dịch` (tự vô hiệu hóa phím tắt khi con trỏ đang gõ trong ô `<input>` hoặc `<textarea>`).
- **Responsive Mobile / Tablet (`< 1024px`):** Hộp duyệt tự chuyển thành 1 cột danh sách; bấm vào 1 bài sẽ mở bàn đọc trong Full-screen Slide-over có nút `← Danh sách`.

---

## 5. Kế hoạch Tái cấu trúc Code Frontend (Modular Architecture)

Chia nhỏ 4 file khổng lồ hiện tại thành cấu trúc thư mục rõ ràng, mỗi file `<= 250` dòng:

```text
apps/web/src/features/discovery/
├── pages/
│   └── CollectorPage.tsx                    # Shell: Header + Compact Stats + 4 Tabs + Global Drawers
├── hooks/
│   ├── useDiscoveryInbox.ts                 # Fetch, filter presets, polling scoring, keyboard shortcuts
│   └── useDiscoverySources.ts               # Sources CRUD, run single/all, readiness status
├── components/
│   ├── shared/
│   │   └── StudioDrawer.tsx                 # Slide-over Drawer chuẩn chung (Esc, sticky header/footer)
│   ├── header/
│   │   ├── DiscoveryHeader.tsx              # Title + Quick Capture / Filter / Log buttons
│   │   ├── ChannelReadinessBar.tsx          # Compact 4-stat strip + Channel Health popover
│   │   └── RunActivityDrawer.tsx            # Slide-over lịch sử quét & báo lỗi chi tiết
│   ├── inbox/
│   │   ├── InboxPresetBar.tsx               # 5 Smart Presets + Search + Sort + Advanced Popover
│   │   ├── CandidateListItem.tsx            # Thẻ bài gọn 3 dòng trong cột trái
│   │   ├── CandidateDetailHeader.tsx        # Sticky Action Bar (Duyệt / Dịch / Loại / ⋯)
│   │   ├── CandidateContentTab.tsx          # Đọc bài & Bàn duyệt song ngữ (Split/VI/EN)
│   │   ├── CandidateAiAnalysisTab.tsx       # 3 thanh điểm + Top-2 Direction Recommendations
│   │   └── CandidateMetaTab.tsx             # Ghi chú, Metadata nguồn & Comic liên kết
│   ├── channels/                            # Kiến trúc Hub-and-Spoke: Mỗi cách săn 1 workspace riêng
│   │   ├── ChannelsHubLayout.tsx            # Left Channel Rail (240px) + Right Workspace Container
│   │   ├── ChannelsOverviewHub.tsx          # ★ Tổng quan & Chạy nhanh (bảng chung + 1-click Free Run)
│   │   ├── RssChannelWorkspace.tsx          # Phòng quản lý riêng cho RSS & Báo mạng
│   │   ├── RedditChannelWorkspace.tsx       # Phòng quản lý riêng cho Reddit + Arctic Shift
│   │   ├── YoutubeChannelWorkspace.tsx      # Phòng quản lý riêng cho YouTube MV & YouTube Radio
│   │   ├── ApifyChannelWorkspace.tsx        # Phòng quản lý riêng cho Apify (FB / Trend / Competitor)
│   │   ├── ExternalIntegrationsWorkspace.tsx # Phòng quản lý riêng cho Telegram Bot & Webhook Ingest
│   │   └── SourceEditDrawer.tsx             # Drawer sửa cấu hình nguồn nhanh (dùng chung cho mọi kênh)
│   ├── capture/
│   │   └── UniversalQuickCaptureDrawer.tsx  # 1 ô dán thông minh tự nhận diện URL/YouTube/RSS/Text
│   ├── trends/
│   │   └── ViralTrendRadarPanel.tsx         # (Giữ layout 2 cột, thêm filter trạng thái & nút Remix mượt)
│   ├── studio/
│   │   └── SeedStudioPanel.tsx              # Phòng sinh ý tưởng gốc theo ma trận
│   └── settings/
│       └── NoiseFilterDrawer.tsx            # Chuyển CollectorSettingsPanel thành Slide-over Drawer
```

### API nhỏ cần bổ sung ở Backend (rất nhẹ, không phá schema DB)
1. `GET /api/v1/discovery/channels/health` — trả về trạng thái cấu hình `.env` của các kênh (chỉ trả `boolean` `configured: true/false`, tuyệt đối không lộ secret key!) để UI hiện badge `✅ Sẵn sàng` / `⚠️ Thiếu key`.
2. *(Tùy chọn)* `PATCH /api/v1/discovery/sources/:id` — kiểm tra xem đã hỗ trợ cập nhật `config` chưa; nếu đã có sẵn thì chỉ cần nối nút **Sửa** ở UI.

---

## 6. Lộ trình triển khai theo 4 Phase (An toàn, không làm hỏng luồng đang chạy)

| Phase | Phạm vi công việc | Kết quả nhìn thấy ngay | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Khung trang & Universal Capture** | Gọn Header + Stat Strip + `NoiseFilterDrawer` + `UniversalQuickCaptureDrawer` (1 ô dán thông minh) + API `channels/health` | Trang Săn truyện thoáng hơn ngay 50%, dán link YouTube/báo/text từ bất kỳ tab nào | ~2–3 giờ |
| **Phase 2: Hộp duyệt Triage Desk (`01`)** | Split-view cuộn độc lập, 5 Smart Presets, Sticky Action Bar, Inspector 3 tab (`Nội dung & Dịch` / `Phân tích AI` / `Ghi chú`), phím tắt `J/K/A/X/B/T` | Tốc độ đọc & duyệt truyện tăng gấp 5–10 lần, không còn cuộn dài tìm nút | ~3–4 giờ |
| **Phase 3: Hub-and-Spoke Kênh săn truyện (`02`)** | Dựng `ChannelsHubLayout` (Left Rail + `★ Tổng quan & Chạy nhanh`) và tách 5 phòng quản lý riêng: `RssChannel`, `RedditChannel`, `YoutubeChannel`, `ApifyChannel`, `ExternalIntegrations` + `SourceEditDrawer` | Mỗi cách săn có không gian chuyên biệt rõ như ban ngày; vẫn có bảng Tổng quan để bật/tắt & chạy nhanh nguồn Free trong 1 click | ~4–5 giờ |
| **Phase 4: Activity Log & Tinh chỉnh Trend Radar (`03`)** | Thêm `RunActivityDrawer` xem log quét, hoàn thiện bộ lọc trạng thái Trend Radar + liên kết Remix liền mạch, kiểm tra responsive & typecheck | Khép kín trải nghiệm chuyên nghiệp, dễ theo dõi lỗi và mở rộng cho Agent Harness | ~2 giờ |

---

## 7. Tiêu chí nghiệm thu (Definition of Done)

- [ ] **Zero clutter:** Không còn form ngang biến hình 7 loại; mọi form phụ (`Thêm nguồn`, `Nhập nhanh`, `Bộ lọc rác`, `Nhật ký quét`) nằm trong Slide-over Drawer.
- [ ] **Minh bạch tuyệt đối:** Nhìn vào `02 Kênh & Nguồn` biết ngay kênh nào **Free**, kênh nào **tốn Apify Credits**, và kênh nào **đã/chưa cấu hình `.env`**.
- [ ] **Duyệt bài siêu tốc:** Đọc và duyệt 10 bài liên tiếp bằng phím `J / K / A / X` mà không cần di chuột cuộn tìm nút.
- [ ] **Code sạch:** Không còn file component nào vượt quá ~300 dòng trong `apps/web/src/features/discovery/`; `pnpm typecheck:web` và `pnpm typecheck:api` pass 0 lỗi.
