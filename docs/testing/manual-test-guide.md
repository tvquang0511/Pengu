# Pengu (StoryCanvas) — Hướng dẫn Kiểm thử Thủ công Toàn diện (Manual Test Guide)

> **Mục đích:** Giúp bạn tự tay kiểm tra, hiểu sâu cơ chế hoạt động và rà soát lỗi cho **100% tính năng hiện có của Pengu** trước khi bước vào giai đoạn xây dựng **Pre-Agent Sprint & Agent Harness**.
>
> **Cách dùng:** Đọc lần lượt từ **Suite 0 → Suite 9**, làm từng bước, đánh dấu `[x]` khi đạt **Kết quả kỳ vọng**. Nếu bước nào không khớp, ghi chú lại lỗi để xử lý dứt điểm.

---

## Suite 0: Khởi động & Kiểm tra Sức khỏe Hệ thống (Pre-Flight)

### Chuẩn bị môi trường
1. Mở 2 terminal ở thư mục gốc `d:\projects\story-canvas`:
   - Terminal 1 (Backend): `pnpm dev:api` (chờ dòng `Nest application successfully started`, cổng `4000`).
   - Terminal 2 (Frontend): `pnpm dev:web` (chờ `Ready`, cổng `3000`).
2. Kiểm tra nhanh backend & Swagger:
   - [ ] **TC-0.1 Health Check:** Mở `http://localhost:4000/api/v1/health` → thấy `{"status":"ok","database":"connected",...}`.
   - [ ] **TC-0.2 Swagger Docs:** Mở `http://localhost:4000/api/docs` → thấy đầy đủ các nhóm API (`Discovery`, `Discovery · Apify`, `AI Credentials (BYOK Vault)`, `Stories`, `Comics`, `Social Publishing`...).
   - [ ] **TC-0.3 Giao diện Web:** Mở `http://localhost:3000/dashboard` → góc trên phải hiện badge xanh **`API READY`**, đổi qua lại giữa giao diện **Paper (sáng)** và **Darkroom (tối)** không bị vỡ màu chữ.

---

## Suite 1: `06 Hệ thống` (`/settings`) — Hạ tầng, BYOK AI Key Vault & Social

> **Nên test mục này đầu tiên** để đảm bảo toàn bộ AI Key (LLM & Image), Redis Queue và kết nối Meta đều thông suốt trước khi test pipeline.

### 1.1. Tab `01 Hạ tầng & Hàng đợi` (`/settings?tab=infra`)
- [ ] **TC-1.1 Kiểm tra kết nối DB / Redis / Storage:**
  - Thấy trạng thái PostgreSQL, Redis (Upstash), Storage (S3/Supabase/R2) đều xanh.
  - Bảng **Hàng đợi BullMQ** hiển thị các queue (`story-score`, `story-adapt`, `image-gen`, `comic-render`, `social-publish`...) cùng số lượng `wait / active / done / fail`.
- [ ] **TC-1.2 Dọn dẹp Storage (tùy chọn):**
  - Bấm nút **Dọn rác Storage** → hiện thông báo số file mồ côi đã xóa & dung lượng giải phóng (không xóa nhầm ảnh đang dùng).

### 1.2. Tab `02 AI Providers & Extension` (`/settings?tab=ai`) — **BYOK AI Key Vault**
- [ ] **TC-1.3 Kiểm tra 3 key đã seed:**
  - Trong khối **Quản lý API Key cá nhân (BYOK Vault)** thấy 3 key đã được mã hóa sẵn:
    1. `FIT-AI (Qwen-27B · Hệ thống)` (`MẶC ĐỊNH` cho LLM)
    2. `Google Gemini (Hệ thống)`
    3. `Cloudflare Workers AI Flux (Hệ thống)` (`MẶC ĐỊNH` cho IMAGE)
  - Góc phải hiện badge **`ĐANG DÙNG BYOK: FIT-AI ...`**.
  - Kiểm tra cột API Key chỉ hiện dạng đã che (`sk-or5...lmkw`), **không bao giờ lộ raw key**.
- [ ] **TC-1.4 Test kết nối trực tiếp:**
  - Bấm nút **`Test`** ở dòng FIT-AI và dòng Cloudflare → hiện Toast xanh **`Kết nối OK (...ms)`**, cột Kết nối chuyển sang chữ **`OK`**.
- [ ] **TC-1.5 Đổi key mặc định & Bật/Tắt không cần restart:**
  - Bấm **`Mặc định`** ở dòng `Google Gemini` → badge trên cùng đổi ngay sang Gemini.
  - Bấm **`Mặc định`** lại ở dòng `FIT-AI` để quay về Qwen-27B.
- [ ] **TC-1.6 Thêm & Xóa 1 key thử nghiệm:**
  - Bấm **`+ Thêm API Key`** → bấm 1 mẫu điền nhanh (VD: `OpenRouter` hoặc `Groq`) → nhập tên + key giả → bấm **Lưu API Key** → kiểm tra key xuất hiện trong bảng → bấm **`Xóa`** để dọn sạch.
- [ ] **TC-1.7 Giám sát Chi phí & Trần Ngân sách AI (`AiUsageMeterPanel`):**
  - Cuộn xuống khối **Lưu lượng AI hôm nay (Reset 07:00 sáng GMT+7)** ngay bên dưới bảng BYOK Key.
  - Kiểm tra 4 ô chỉ số: `CHI PHÍ HÔM NAY ($X.XXX / $2.00)`, `ẢNH ĐÃ VẼ HÔM NAY (X / 80)`, `TOKENS HÔM NAY`, `ƯỚC TÍNH THÁNG NÀY`.
  - Sau khi chạy 1 tác vụ AI bất kỳ (VD: Chấm điểm, Sinh Caption, Vẽ ảnh) → bấm **`Làm mới`** → xác nhận bản ghi mới xuất hiện trong bảng 10 lệnh AI gần nhất kèm `provider`, `model`, `tokens/ảnh`, `chi phí`, `trạng thái`.

### 1.3. Tab `04 Kênh mạng xã hội` (`/settings?tab=social`)
- [ ] **TC-1.8 Kiểm tra trạng thái Facebook / Instagram:**
  - Nếu đã cấu hình `META_APP_ID` & `META_APP_SECRET` trong `.env`: bấm **Kết nối Facebook / Instagram** (hoặc kiểm tra tài khoản Page/IG đã kết nối đang hiện trạng thái `ACTIVE` và ngày hết hạn token).

### 1.4. Tab `05 Brand Kit` (`/settings?tab=brand-kit`) — Hồ sơ Kênh & Ngữ cảnh cho Agent
- [ ] **TC-1.9 Tạo Brand Kit & Đặt mặc định:**
  - Mở `http://localhost:3000/settings?tab=brand-kit` → bấm **`+ Tạo Brand Kit`**.
  - Điền: Tên kênh (`Pengu Truyện Tranh`), Watermark (`@pengu.truyentranh`), Giọng văn, Direction mặc định (`SYMBOLIC_ABSTRACT`), ArtStyle mặc định, Số khung (`8`), Kho Hashtag (`#pengu #truyentranh #tamsu #chualanh`), và chọn sẵn Facebook Page / Instagram mặc định (nếu đã kết nối).
  - Tích chọn **`Đặt làm Brand Kit mặc định`** → bấm **`Lưu Brand Kit`** → xác nhận thẻ xuất hiện với nhãn `MẶC ĐỊNH`.
- [ ] **TC-1.10 Kiểm tra độc quyền `MẶC ĐỊNH` & Fallback:**
  - Tạo thử Brand Kit thứ 2 (VD: `Pengu Drama Công Sở`) → bấm nút **`Mặc định`** trên thẻ thứ 2 → xác nhận thẻ thứ 1 tự bỏ nhãn `MẶC ĐỊNH`. Sau đó bấm **`Xóa`** thẻ thứ 2 và đặt lại thẻ chính làm `MẶC ĐỊNH`.

---

## Suite 2: `02 Săn truyện` (`/collector`) — Kiến trúc Hub-and-Spoke & Hộp duyệt

Mở `http://localhost:3000/collector`.

### 2.1. Thanh đỉnh trang & 3 Slide-over Drawers
- [ ] **TC-2.1 Drawer `Nhập nhanh`:**
  - Bấm **`Nhập nhanh`** trên góc phải → Drawer trượt mượt từ phải sang (bấm `Esc` đóng được).
  - **Test tự nhận diện 4 loại đầu vào:**
    1. Dán 1 link báo mạng (VD: bài VnExpress Tâm sự) → badge đổi thành `NHẬN DIỆN: LINK BÀI VIẾT` → bấm **Bóc nội dung bài** → bài mới xuất hiện ở `01 Hộp duyệt`.
    2. Dán 1 đoạn tâm sự dài (> 100 chữ) → badge đổi thành `NHẬN DIỆN: VĂN BẢN THỦ CÔNG` & tự gợi ý tiêu đề → bấm **Đẩy vào Hộp duyệt**.
- [ ] **TC-2.2 Drawer `Bộ lọc rác`:**
  - Bấm **`Bộ lọc rác`** → kiểm tra độ dài tối thiểu (`120` ký tự), từ khóa Blacklist → bấm **Lưu bộ lọc** → Toast xanh xác nhận.
- [ ] **TC-2.3 Drawer `Nhật ký`:**
  - Bấm **`Nhật ký`** → thấy log của lần **Nhập nhanh** vừa chạy (`+1 bài mới`).

### 2.2. Tab `02 Kênh săn truyện` (`/collector?tab=channels`) — Kiểm tra từng phòng kênh
- [ ] **TC-2.4 Phòng `Tổng quan & Chạy nhanh`:**
  - Quan sát 3 nút chạy nhóm tách biệt: **Nguồn Miễn phí (0đ)**, **YouTube MV**, và **Apify Credits**.
  - Quan sát **Lưới Sức khỏe Kênh**: kiểm tra trạng thái `.env` của `RSS`, `Reddit`, `YouTube`, `Apify`, `Telegram & Webhook`.
  - Bấm **`Quét X nguồn Miễn phí`** → chờ hoàn tất → mở **`Nhật ký`** kiểm tra chi tiết từng nguồn.
- [ ] **TC-2.5 Phòng `RSS & Báo mạng`:**
  - Bấm mẫu nhanh **`VnExpress - Tâm sự`** → bấm **+ Lưu nguồn RSS** → bấm **`Quét`** ở dòng vừa tạo → kiểm tra có bài mới (hoặc báo trùng nếu đã quét trước đó).
  - Bấm **`Sửa`** ở 1 nguồn → Drawer `Sửa nguồn` mở ra → đổi thử tên hoặc chủ đề → bấm **Lưu thay đổi**.
- [ ] **TC-2.6 Phòng `Reddit`:**
  - Bấm gợi ý `r/unsentletters` hoặc `r/BreakUps` → lưu nguồn → bấm **`Quét`**.
  - Kiểm tra terminal backend: nếu Reddit trả 403/404, hệ thống tự fallback sang **Arctic Shift** và kéo bài tiếng Anh về Hộp duyệt.
- [ ] **TC-2.7 Phòng `YouTube (MV/Radio)`:**
  - Chọn tab **`1. Bình luận MV`** → kiểm tra nhãn `YOUTUBE_API_KEY sẵn sàng`.
  - Dán 1 link MV nhạc buồn có nhiều bình luận dài (VD: MV Vũ., Đen, Chillies), chọn ngưỡng nhanh **`Rộng (5 like · 80kt)`** → bấm **`Quét thử 1 link ngay`** → kiểm tra bình luận tâm sự xuất hiện trong `01 Hộp duyệt` kèm số tương tác.
  - Chuyển sang tab **`2. Phụ đề Radio / Podcast`** → dán 1 link video YouTube có bật phụ đề CC tiếng Việt → bấm **`Quét thử 1 link ngay`** → kiểm tra phụ đề đã được ghép đoạn sạch sẽ.
- [ ] **TC-2.8 Phòng `Apify Viral` (Apify v2 + Smart Sync UX):**
  - Kiểm tra dòng trạng thái `Chế độ Local` (hoặc `Webhook tự động`) và **Thước đo Ngân sách Tháng** (`$X.XX / $5.00`).
  - Thử đổi Nền tảng sang **`Threads`** / **`TikTok`** / **`Facebook`** và chọn thử 1 Actor tầng **`EXPENSIVE`** (VD: `Facebook Public Groups`) → xác nhận **hộp cảnh báo chi phí màu đỏ** hiện rõ và giới hạn `maxItems` tự co về mức an toàn (`12–15`).
  - Chọn 1 nguồn Apify tầng `BUDGET` (VD: TikTok Search `a8lETyMNCF1YNLmWZ`) → bấm **`Quét`**:
    - **Kiểm tra Smart Sync UX:** Trước khi quét, hàng đó **KHÔNG có nút Sync**. Ngay sau khi bấm `Quét`, hàng đó hiện badge **`Đang chờ đồng bộ`**, nút chuyển thành **`Đồng bộ`**, và trên đầu phòng Apify hiện thanh **`ĐANG CHỜ ĐỒNG BỘ (1 RUN)` + nút `Đồng bộ tất cả (1)`**.
  - Chờ 1–2 phút → chuyển sang Tab **`03 Trend Radar`** → xác nhận thanh **`ĐANG CHỜ ĐỒNG BỘ (1 RUN)`** cũng hiện ngay đầu Trend Radar → bấm **`Đồng bộ tất cả (1)`** → dữ liệu kéo về và thanh chờ tự biến mất!
- [ ] **TC-2.9 Phòng `Telegram & Webhook`:**
  - Kiểm tra trạng thái `DISCOVERY_INGEST_API_KEY` và `TELEGRAM_BOT_TOKEN`.
  - Bấm **`Copy cURL mẫu`** (nếu đã đặt `DISCOVERY_INGEST_API_KEY` trong `.env`, có thể chạy thử lệnh `curl` ở PowerShell để thấy bài nhảy thẳng vào Hộp duyệt).

### 2.3. Tab `03 Trend Radar` (`/collector?tab=trends`)
- [ ] **TC-2.10 Xem phân tích Apify v2:**
  - Chọn 1 Trend mới đồng bộ ở cột trái → cột phải hiển thị rõ:
    - 3 ô chỉ số `TB VIEWS`, `TOP SHARES`, `MẪU QUÉT`.
    - Dải chỉ số mới: **`VIRAL SCORE`**, **`VELOCITY`**, **`CẢM XÚC (ERI)`**, **`OUTLIER TIER`** (nếu là đối thủ), **`HOOK ARCHETYPE`**.
    - 3 mẫu Hook Slide 1 có nút `Copy`.
- [ ] **TC-2.11 Remix thành truyện gốc:**
  - Bấm **`AI Sáng tác truyện mới`** (hoặc `Copy Prompt Remix`) → bài truyện gốc mới 100% xuất hiện ở `01 Hộp duyệt`.
- [ ] **TC-2.12 (Tùy chọn — tốn ~`$0.05` Apify) Stage 2 Đào bình luận:**
  - Ở mục *Bài gốc đang viral để đối chiếu*, bấm **`Đào bình luận (Stage 2)`** trên 1 bài mẫu → Toast xác nhận đã kích hoạt Actor đào bình luận.

### 2.4. Tab `04 Seed Studio` (`/collector?tab=studio`)
- [ ] **TC-2.13 Sinh ý tưởng theo Ma trận:**
  - Chọn *Cặp nhân vật × Nghịch cảnh × Vật kỷ niệm × Tông kết* → bấm **Sinh prompt** hoặc **AI sinh truyện hạt giống** → kiểm tra bài mới vào `01 Hộp duyệt`.

### 2.5. Tab `01 Hộp duyệt` (`/collector`) — Editorial Triage Desk
- [ ] **TC-2.14 Bộ lọc Presets & Phím tắt:**
  - Thử chuyển qua lại 5 nút: `Chờ duyệt`, `Điểm cao ≥ 75`, `Cần dịch (EN)`, `Đã lưu`, `Tất cả`.
  - Bấm phím **`J` / `K`** trên bàn phím → vạch đỏ bên trái trượt mượt lên/xuống giữa các bài.
  - Bấm phím **`B`** → bài được gắn nhãn `LƯU`.
- [ ] **TC-2.15 Duyệt dịch song ngữ (trên 1 bài Reddit tiếng Anh):**
  - Chọn 1 bài tiếng Anh ở tab `Cần dịch (EN)` → bấm **`Dịch sang VI`** (hoặc `Copy Prompt` → `Nhập JSON dịch`).
  - Xác nhận hiển thị **2 cột Song ngữ (Bản gốc EN ↔ Bản dịch VI)**, nút chuyển `Bản dịch VI` / `Bản gốc` hoạt động, bản gốc không bị ghi đè.
- [ ] **TC-2.16 Xem Phân tích AI & Duyệt sang Kho truyện:**
  - Chuyển sang tab con **`Phân tích AI & Gợi ý`** → thấy 3 thanh điểm `HOOK / VISUAL / EMOTION` và **Top-2 Hướng kể chuyện gợi ý (`fitScore` + số khung đề xuất)**.
  - Bấm **`Duyệt (A)`** hoặc **`Duyệt & Mở theo hướng này →`** → chuyển thẳng sang `03 Kho truyện`.

---

## Suite 3: `03 Kho truyện` (`/stories`) & Kiến trúc `6 Story Directions × ArtStyles`

Mở `http://localhost:3000/stories` và bấm vào câu chuyện vừa duyệt.

- [ ] **TC-3.1 Chọn 6 Hướng kể chuyện (Story Direction):**
  - Kiểm tra đủ 6 hướng: `CHARACTER_COMIC`, `SYMBOLIC_ABSTRACT`, `POV_FIRST_PERSON`, `SINGLE_OBJECT_TIMELINE`, `TEXT_MESSAGE_DIARY`, `LISTICLE_HEALING`.
  - Thấy badge gợi ý của AI (`fitScore` + số khung tranh đề xuất tự điền sẵn vào ô số khung, nhưng bạn vẫn sửa tự do được).
- [ ] **TC-3.2 Lọc Phong cách theo Direction:**
  - Khi chọn **`SYMBOLIC_ABSTRACT`** (Ẩn dụ trừu tượng) → danh sách ArtStyle tự lọc chỉ hiện các phong cách hỗ trợ (VD: *Doodle 1 Màu Điểm Nhấn*, *Chì Than Giấy Nhám*, *Màu Nước Loang*).
  - Khi đổi sang **`CHARACTER_COMIC`** → danh sách ArtStyle tự cập nhật tương ứng.
- [ ] **TC-3.3 Hai luồng tạo kịch bản (API vs Thủ công):**
  - Xác nhận hệ thống **KHÔNG tự động gọi API tốn tiền** khi vừa bấm tạo Comic.
  - **Cách A (Gọi API):** Bấm **Chuyển thể bằng AI** → chờ hoàn tất → sang Xưởng Comic.
  - **Cách B (Copy Prompt + Nhập JSON):** Bấm **Copy Prompt chuyển thể** → dán vào ChatGPT/Gemini → copy JSON trả về → bấm **Nhập JSON** → xác nhận bộ parse chịu lỗi (kể cả có markdown fence ` ```json `) nạp thành công!

---

## Suite 4: `04 Xưởng Comic` (`/comics`) — Storyboard, Vẽ tranh Hybrid & Render `1080×1350`

Mở 1 bộ Comic vừa tạo trong `http://localhost:3000/comics/<id>`.

### 4.1. Kịch bản Storyboard
- [ ] **TC-4.1 Chọn tạo Storyboard (API hoặc Nhập JSON):**
  - Kiểm tra đủ các khung tranh (6–12 khung) với `narrativeText` / `dialogue`, `imagePrompt`, và bố cục slot (`MEDIUM_SHOT` cho Character Comic hoặc `TEXT_TOP / TEXT_CENTER / TEXT_BOTTOM` cho Symbolic Abstract).
- [ ] **TC-4.2 Chỉnh sửa lời thoại trước khi vẽ/render:**
  - Bấm nút **`Sửa lời`** (hình vuông gọn gàng) trên 1 khung tranh → sửa câu chữ tiếng Việt → bấm **Lưu** → F5 tải lại trang xác nhận chữ mới đã được lưu.
- [ ] **TC-4.2b Storyboard Linter — Quality Gate (`0ms` Rules & AI Critique):**
  - Ngay trên danh sách khung tranh ở tab **01 Kịch bản**, tìm thanh **STORYBOARD LINTER (KIỂM ĐỊNH TRƯỚC KHI VẼ)**.
  - Bấm **`Kiểm định nhanh (0ms)`** → điểm `XX/100 · ĐẠT CHUẨN / CẦN CHỈNH SỬA` hiện ngay lập tức kèm số lượng `ERROR / WARNING / INFO`.
  - **Thử tạo lỗi cố tình:** sửa lời dẫn Khung #1 dài hơn 140 ký tự → bấm **Lưu** → bấm **`Kiểm định nhanh (0ms)`** → xác nhận báo lỗi đỏ `ERROR · Khung #1 · NARRATION_TOO_LONG`.
  - Bấm **`Kiểm định sâu AI`** → kiểm tra nhận xét sâu về mạch cảm xúc (`[LLM]`) được gộp chung vào danh sách.
- [ ] **TC-4.2c Vòng lặp Tự sửa (`Auto-Fix`, giới hạn cứng 2 vòng):**
  - Khi có lỗi `ERROR`/`WARNING`, bấm **`Tự sửa lỗi AI`** (hoặc **`Tự sửa chữ AI`** nếu phiên bản đó đã có ảnh vẽ sẵn — hệ thống tự khóa `text_only` để không làm lệch tranh).
  - Xác nhận Toast báo điểm tăng (`previousScore → newScore/100`), bộ đếm tăng thành `Auto-Fix: 1/2`, và nội dung khung lỗi được cập nhật tự động.
  - Xác nhận sau khi dùng đủ `2/2` lượt, nút tự sửa ẩn đi (nếu gọi API trực tiếp sẽ bị chặn bằng mã `MAX_AUTO_FIX_ROUNDS_REACHED`).

### 4.2. Vẽ tranh (3 cách)
- [ ] **TC-4.3 Vẽ bằng Image API (Cloudflare Flux / Cascade):**
  - Bấm **Sinh ảnh** cho 1 khung (hoặc toàn bộ) → ảnh xuất hiện sau ~5–15 giây và được lưu lên Object Storage (S3/Supabase).
- [ ] **TC-4.4 Tùy chọn nhúng chữ thẳng vào prompt AI:**
  - Bật tùy chọn **Vẽ có sẵn chữ trong prompt** (nếu muốn Gemini tự vẽ chữ và bỏ qua bước render hậu kỳ) → bấm Copy Prompt kiểm tra prompt đã bao gồm lời thoại tiếng Việt.
- [ ] **TC-4.5 Upload ảnh thủ công / Chrome Extension Bridge (`$0 Web AI`):**
  - Test kéo thả hoặc chọn 1 ảnh từ máy để upload vào khung tranh.
  - Nếu đã cài Extension tại `tools/web-ai-assistant-extension`: mở Gemini Web, thử gửi prompt từ Pengu và bấm **Đẩy ảnh về Pengu** (đảm bảo backend `localhost:4000` đang chạy).

### 4.3. Render chữ & Bố cục (`Sharp + SVG`)
- [ ] **TC-4.6 Render bộ Character Comic (`1080×1350` Carousel):**
  - Bấm **Render truyện** → kiểm tra ảnh thành phẩm:
    - Độ phân giải `1080×1350` sắc nét.
    - Chữ tiếng Việt đầy đủ dấu (không bị ô vuông hay rớt dấu).
    - Ảnh bìa ngoài thư viện `04 Xưởng Comic` tự động cập nhật theo phiên bản mới render.
- [ ] **TC-4.7 Render bộ Symbolic Abstract Doodle:**
  - Render 1 bộ thuộc hướng `SYMBOLIC_ABSTRACT` → xác nhận dùng font viết tay **`Patrick Hand`**, chế độ **không viền / không đóng khung cứng**, chữ nằm gọn đúng vị trí (`TEXT_TOP` / `TEXT_CENTER` / `TEXT_BOTTOM`) và không làm méo hay thu nhỏ hình vẽ.

---

## Suite 5: Xuất bản (`Smart Caption`, `ZIP Export`, `Meta Auto-Publish` & `Idempotency`)

Ngay trong trang chi tiết Comic đã Render xong:

- [ ] **TC-5.0 Smart Platform Caption Generator (kết nối Brand Kit):**
  - Ngay phía trên ô `Caption & Hashtags`, chọn lần lượt **`FACEBOOK`**, **`INSTAGRAM`**, **`TIKTOK`** và chọn Brand Kit vừa tạo ở TC-1.9.
  - Bấm **`Sinh Caption FACEBOOK`** → xác nhận ô caption tự điền 2 dòng hook mở đầu + đoạn dẫn không spoil + câu hỏi CTA + 3–5 hashtag (có chứa hashtag từ Brand Kit).
  - Đổi sang **`INSTAGRAM`** → bấm **`Sinh Caption INSTAGRAM`** → xác nhận ra 8–12 hashtag và CTA kêu gọi Lưu bài.
  - Bấm **`Copy Prompt Caption`** → xác nhận đã copy prompt chuẩn sang Clipboard để dùng miễn phí trên ChatGPT/Gemini Web.
- [ ] **TC-5.1 Tải gói `.zip`:**
  - Bấm **Tải gói ZIP** → giải nén file `.zip` kiểm tra đủ các file ảnh `slide-01.png ... slide-NN.png` đúng thứ tự.
- [ ] **TC-5.2 Đăng / Hẹn giờ Facebook Page & Instagram Carousel:**
  - Mở panel **Xuất bản MXH** → chọn Page Facebook (và/hoặc Instagram Business) đã kết nối ở Suite 1.3.
  - Nhập Caption + Hashtag → chọn **Đăng ngay** hoặc **Hẹn giờ** (chọn giờ trong tương lai >= 15 phút).
  - Kiểm tra trạng thái job chuyển `SCHEDULED` / `PUBLISHED` và kiểm tra trực tiếp bài đăng trên Facebook Page / Instagram!
- [ ] **TC-5.3 Idempotency & Chống Đăng Bài Trùng (Pre-Agent Safety Check):**
  - **Chống đăng trùng MXH:** Nếu vừa tạo 1 lệnh `SCHEDULED` (hoặc vừa `PUBLISHED` trong 10 phút) cho cùng phiên bản lên cùng 1 Page → thử bấm đăng lại lần nữa (không bật `forceRepublish`) → hệ thống phải từ chối với thông báo trùng (`409 DUPLICATE_SOCIAL_PUBLISH`), **không tạo job đăng trùng**.
  - **Test `Idempotency-Key` qua Swagger (`http://localhost:4000/api/docs`) hoặc PowerShell:** Gửi 2 lần liên tiếp cùng 1 request `POST /api/v1/comics/:id/versions/:versionId/render` kèm header `Idempotency-Key: test-render-001` → lần 2 trả về ngay kết quả cũ có cờ `"_idempotentReplay": true` mà không chạy render lại.

---

## Suite 6: `05 Phong cách` (`/art-styles`), `01 Tổng quan` (`/dashboard`) & Linh vật Pengu

- [ ] **TC-6.1 Quản lý Phong cách (`/art-styles`):**
  - Kiểm tra 6 phong cách mặc định hiển thị đúng các Direction hỗ trợ (`supportedDirections`).
  - Thử tạo 1 ArtStyle mới hoặc upload ảnh mẫu tham chiếu (`Style Reference Image`).
- [ ] **TC-6.2 Dashboard (`/dashboard`):**
  - Các số liệu tổng hợp (Truyện chờ duyệt, Tổng Comic, Trạng thái xuất bản) khớp với dữ liệu thật.
- [ ] **TC-6.3 Linh vật Pengu nổi (`PenguFloatingBuddy`):**
  - Thử **kéo thả** linh vật Pengu sang góc khác của màn hình (F5 vẫn nhớ vị trí).
  - Bấm vào Pengu → đổi biểu cảm & lời thoại ngẫu nhiên.
  - Khi hoàn thành 1 công đoạn (Quét truyện xong, Duyệt truyện, Render xong) → Pengu tự đổi biểu cảm & nói câu chúc mừng tương ứng.

---

## Suite 7: Phân công API theo Công đoạn & `07 Agent` (`/agent`)

- [ ] **TC-7.1 Phân công API mặc định theo Công đoạn (`/settings?tab=ai`):**
  - Kéo xuống bảng **`TASK ROUTING · Chọn API & Model mặc định cho từng hoạt động`** (ngay dưới BYOK Vault).
  - Thử gán `STORY_SCORE` dùng `Google Gemini` với model ghi đè `gemini-3.5-flash-lite`, còn `STORYBOARD_WRITE` dùng `FIT-AI (Qwen-27B)` → bấm **Lưu phân công mặc định**.
  - F5 tải lại trang → xác nhận cột **Đang hiệu lực** hiển thị đúng `TASK_DEFAULT` kèm model tương ứng; bấm **Đặt lại** trên 1 dòng để kiểm tra trả về `GLOBAL_DEFAULT`.
- [ ] **TC-7.2 Màn hình `07 Agent` Command Center (`/agent`) & Chọn Truyện theo Tên:**
  - Mở **`07 Agent`** (`/agent`) → xác nhận giao diện trung tâm có ô lệnh ngôn ngữ tự nhiên, 4 Mẫu Nhiệm vụ 1-Click, chọn **Persona** (VD: `Biên tập viên Chữa lành`), và nút **`+ Đính kèm truyện`** mở modal tìm truyện theo tên (không còn ô nhập UUID).
  - Thử bấm mẫu **`04 / SĂN & SƠ TUYỂN`** hoặc chọn 1 truyện rồi bấm **`Giao việc cho Agent →`**.
- [ ] **TC-7.3 Không gian 2 Cột (Hội thoại & Live Artifact Canvas) + Chat Sửa Trực Tiếp:**
  - Khi nhiệm vụ chạy, kiểm tra thanh tiến độ **6 chặng** (`01 Chọn bài` → `06 Đăng bài`) và cột trái hiển thị hoạt động tiếng Việt thân thiện + số **Pengu Credits** đã dùng.
  - Kiểm tra cột phải (**Bàn Xem Trước Sản Phẩm**) với 4 tab: `01 Bản thảo`, `02 Storyboard` (thử bấm **`Sửa nhanh`** 1 khung), `03 Tranh & Slides` (xem ảnh thật & nút `Vẽ lại khung này`), `04 Bài đăng MXH`.
  - Khi Agent dừng ở điểm duyệt, gõ thử vào ô chat bên trái: *"Sửa lời khung cuối ngắn và ấm áp hơn"* → bấm **Gửi** → xác nhận Agent chạy tool `revise_storyboard_panels` và cập nhật lại cột phải; bấm **`Nhật ký Kỹ thuật`** để kiểm tra toàn bộ log JSON & model cho Admin.
- [ ] **TC-7.4 Bộ Lập Lịch Trực Quan (`Lịch hàng ngày`):**
  - Bấm **`Lịch hàng ngày`** ở góc dưới thanh lịch sử → chọn `Mỗi ngày` hoặc chọn thứ `T2, T4, T6` + giờ `08:00` (không cần gõ Cron) → lưu, bật/tắt công tắc và bấm **`Chạy thử`**.

---

## Bảng Ghi Chú Lỗi Khi Test (Bug Tracker nhanh)

| Mã TC | Mô tả lỗi gặp phải | Ảnh/Log terminal backend | Mức độ |
| :--- | :--- | :--- | :---: |
| *VD: TC-2.7* | *...* | *...* | *Cao / TB / Thấp* |
| | | | |
| | | | |
