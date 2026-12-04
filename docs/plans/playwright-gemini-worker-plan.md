# Kế Hoạch Chi Tiết: Xây Dựng Playwright Browser Worker (`BrowserAutomationModule`)

[← Quay lại Trang chủ Wiki](../README.md) | [← Tài liệu MVP Production Studio & Storage](../features/mvp-production-studio-and-storage-guide.md)

> **Mục tiêu cốt lõi:**
> Xây dựng phân hệ tự động hóa trình duyệt chạy nền bằng **Playwright + Chrome thật (`channel: "chrome"`) + BullMQ** trong `apps/api`, học hỏi các mẫu thiết kế thực chiến từ `AI-Video-Factory` (Persistent Profile, khóa tài khoản chống chạy trùng, tắt auto-retry mù, lưu URL cuộc chat để Resume, và tự động chụp DOM/Screenshot khi lỗi).

---

## 1. Kiến Trúc Tổng Thể & Luồng Xử Lý

```mermaid
flowchart TB
    UI["StoryCanvas Web (:3000)<br/>/comics/[id]/artwork"] -->|"1. POST /browser-automation/connect"| CTRL["BrowserAutomationController"]
    UI -->|"2. POST /browser-automation/comics/:id/versions/:vid/run"| CTRL
    CTRL --> Q[("BullMQ Queue: gemini-web-automation<br/>concurrency = 1, attempts = 1")]
    Q --> W["GeminiWebAutomationProcessor"]
    W --> LOCK["BrowserProfileService<br/>(Khóa profile IN_USE + Mở Chrome thật)"]
    LOCK --> PROF[("apps/api/data/browser-profiles/gemini-pro<br/>(Đã có trong .gitignore)")]
    W --> LOOP["GeminiWebBatchService<br/>(Vòng lặp 1-Chat Panel #start -> #N)"]
    LOOP --> DOM["gemini-web.dom.ts<br/>(Đính kèm Style Ref, gửi Prompt từng khung, chờ & tải ảnh gốc)"]
    LOOP -->|"Mỗi khung xong"| STORE["StorageService (MinIO / Local)<br/>+ Prisma Asset & Panel=GENERATED"]
    LOOP -.->|"Khi gặp lỗi / cần xác minh"| DIAG["diagnostics.util.ts<br/>(Lưu screenshot.png + page.html + Dừng an toàn)"]
```

---

## 2. 6 Nguyên Tắc An Toàn & Chống Bị Chặn (Rút Kinh Nghiệm Thực Chiến)

1. **Dùng trình duyệt Chrome/Edge chính thức trên máy (`channel: "chrome"` hoặc `"msedge"`):**
   - Không dùng bản Chromium trần đi kèm Playwright vì Google thường từ chối đăng nhập với thông báo *"This browser or app may not be secure"*.
   - Mặc định luôn chạy **có giao diện (`GEMINI_WEB_HEADLESS=false`)** để Google hiển thị đúng giao diện thật và bạn quan sát trực tiếp tiến trình.
2. **Đăng nhập thủ công 100% — Không bao giờ lưu mật khẩu hay can thiệp CAPTCHA:**
   - Lần đầu bấm **Kết nối phiên**, hệ thống mở cửa sổ Chrome thật tới `https://gemini.google.com/app` để **chính bạn tự đăng nhập và qua 2FA/CAPTCHA**.
   - Nếu trong lúc chạy batch mà phiên hết hạn hoặc xuất hiện trang đăng nhập / xác minh bảo mật, worker **dừng ngay lập tức (`PAUSED_USER_ACTION`)**, tuyệt đối không tự động thử vượt qua rào chắn bảo mật.
3. **Khóa cứng `attempts: 1` (Không bao giờ để BullMQ tự retry mù):**
   - Nếu job đang vẽ dở tới Panel #5 mà gặp lỗi, BullMQ **không được tự chạy lại từ đầu** (tránh mở trình duyệt liên tục gây khóa tài khoản). Thay vào đó, người dùng kiểm tra và bấm **Resume từ Panel #5**.
4. **Cơ chế Pacing & Jitter tự nhiên giữa các khung:**
   - Sau khi điền prompt vào ô chat → chờ ngẫu nhiên **`800 – 1.500 ms`** rồi mới bấm Gửi.
   - Sau khi lưu xong ảnh Panel `#i` → nghỉ ngẫu nhiên **`5.000 – 10.000 ms`** trước khi gõ lệnh cho Panel `#(i+1)`.
   - Giữa 2 bộ truyện liên tiếp → khuyến nghị cooldown **`90 – 120 giây`**.
5. **Nhắc lại mô tả chi tiết ở mỗi lượt (Chống trôi ngữ cảnh):**
   - Lượt 1 gửi **Master Prompt** (khóa ArtStyle + danh sách nhân vật + yêu cầu vẽ Panel #1) kèm file **Ảnh mẫu ArtStyle** (nếu có).
   - Các lượt `2 → N` gửi câu lệnh đầy đủ của khung đó (*"Now generate Panel #k in the exact same style and character design as Panel #1: [Camera + Scene + Action + Expression]. Vertical 4:5, pure white background, NO text."*) thay vì chỉ gửi chữ `"next"`.
6. **Lưu `geminiChatUrl` để Resume đúng cuộc trò chuyện cũ:**
   - Sau khi gửi lượt 1 và URL chuyển sang `https://gemini.google.com/app/<chatId>`, lưu URL này vào `comicVersion` (hoặc metadata của job).
   - Khi bấm **Chạy tiếp từ Panel #6**, Playwright mở thẳng lại `geminiChatUrl` đó để giữ nguyên 100% trí nhớ hình ảnh của Panel #1 → #5!

---

## 3. Cấu Trúc Module Độc Lập Trong `apps/api`

Tách riêng hoàn toàn tại `apps/api/src/modules/browser-automation/` để không làm phình `modules/images/`:

```text
apps/api/src/modules/browser-automation/
├── browser-automation.module.ts
├── browser-automation.controller.ts       # Các API kết nối, kiểm tra session, chạy/dừng/resume batch
├── browser-profile.service.ts             # Quản lý thư mục profile, file lock tránh chạy trùng, launchLoginSession, checkSession
├── gemini-web.dom.ts                      # Các hàm tương tác DOM tách biệt (dễ cập nhật khi Gemini đổi giao diện)
├── gemini-web-batch.service.ts            # Vòng lặp chạy Panel #start -> #N, lưu MinIO + DB, lưu chatUrl để resume
├── gemini-web.processor.ts                # BullMQ Worker (@Processor("gemini-web-automation", { concurrency: 1 }))
└── diagnostics.util.ts                    # Chụp screenshot.png + page.html + state.json vào apps/api/data/browser-debug/
```

---

## 4. Thiết Kế Chi Tiết Từng Thành Phần

### 4.1. `BrowserProfileService` — Quản lý Profile & Khóa Đồng Thời
- Đường dẫn mặc định: `apps/api/data/browser-profiles/gemini-pro` (cấu hình qua `BROWSER_PROFILE_DIR`, đã được `.gitignore` bỏ qua).
- Quản lý trạng thái bằng in-memory mutex + file `session-meta.json` nhỏ trong thư mục data:
  - `status`: `"DISCONNECTED" | "CONNECTING" | "CONNECTED" | "BUSY" | "NEEDS_LOGIN"`
  - `lastConnectedAt`, `lastCheckedAt`, `browserChannel` (`"chrome"` mặc định, fallback `"msedge"`).
- Hàm `launchLoginSession()`:
  - Kiểm tra nếu đang `BUSY` → trả `409 Conflict` ngay.
  - Mở `chromium.launchPersistentContext(profilePath, { headless: false, channel: "chrome", viewport: { width: 1360, height: 900 } })`.
  - Điều hướng tới `https://gemini.google.com/app`, chờ tối đa `120 giây` tới khi người dùng đăng nhập xong và ô nhập chat (`div[contenteditable="true"][role="textbox"]`) xuất hiện rõ trên trang → đóng trình duyệt gọn gàng và lưu trạng thái `CONNECTED`.

### 4.2. `gemini-web.dom.ts` — Tương Tác DOM & Tải Ảnh Gốc
Tất cả thao tác phụ thuộc giao diện trang web được gom vào **duy nhất 1 file này**:
- `isSignedOutOrChallenge(page)`: Kiểm tra URL có rơi về `accounts.google.com` / `ServiceLogin` hoặc thiếu ô nhập chat không → nếu có thì ném `SessionExpiredError` để dừng an toàn.
- `attachStyleReferenceIfPresent(page, filePath)`: Nếu `ArtStyle` có ảnh mẫu, xuất tạm ra file `.png` trong thư mục scratch rồi gắn qua `fileChooser` / `<input type="file">` trước khi gửi Master Prompt.
- `submitChatMessage(page, promptText)`:
  - Focus ô nhập chat → điền nội dung → chờ jitter `800–1.500 ms` → click nút Send.
- `waitForNewGeneratedImage(page, previousImageCount, timeoutMs = 90000)`:
  - Poll mỗi `1.000 ms`: kiểm tra không còn nút *Stop* đang chạy và số lượng ảnh kết quả lớn (`naturalWidth >= 384`) lớn hơn `previousImageCount`.
  - Chờ thêm `1.800 ms` cho ảnh tải hoàn chỉnh.
  - Nếu hết `timeoutMs` mà số lượng ảnh không tăng (ví dụ Gemini chỉ trả lời bằng văn bản): ném `NoImageGeneratedError` kèm nội dung text phản hồi của Gemini để người dùng biết lý do.
- `extractLatestImageBuffer(page)`:
  - Ưu tiên 1: Bấm nút tải ảnh gốc của tấm ảnh mới nhất kết hợp `page.waitForEvent("download", { timeout: 10000 })` để lấy bản full-resolution PNG/JPEG.
  - Ưu tiên 2 (Fallback nếu UI đổi nút download): Chạy `page.evaluate(async (src) => ...)` fetch trực tiếp `blob` từ `img.currentSrc` ngay bên trong trang (có sẵn cookie phiên) và trả mảng byte về Node.js → chuẩn hóa sang PNG qua `sharp`.

### 4.3. `GeminiWebBatchService` — Vòng Lặp Tuần Tự & Hỗ Trợ Resume
Nhận tham số `{ comicId, versionId, startPanelNumber = 1, resumeChatUrl?: string, stopRequestedRef }`:
1. Tải `ComicVersion` + `ArtStyle` + `Panels` + `Characters`.
2. Đánh dấu các panel từ `startPanelNumber` đang chờ xử lý; mở Chrome context từ `BrowserProfileService`.
3. **Mở cuộc trò chuyện:**
   - Nếu `startPanelNumber > 1` và có `resumeChatUrl` đã lưu từ lần chạy trước: `page.goto(resumeChatUrl)` để nối tiếp đúng cuộc chat cũ!
   - Ngược lại: `page.goto("https://gemini.google.com/app")` mở cuộc chat mới.
4. **Chạy vòng lặp `for (panel of targetPanels)`:**
   - Kiểm tra cờ `stopRequested` (nếu người dùng bấm nút **Dừng** trên UI thì thoát êm đẹp).
   - Nếu là lượt đầu tiên của cuộc chat mới: đính kèm `Style Reference Image` (nếu có) + gửi **Master Prompt kèm yêu cầu vẽ Panel đầu tiên**. Lưu lại `page.url()` thành `geminiChatUrl`.
   - Nếu là các lượt tiếp theo: gửi **Turn Prompt có kèm mô tả đầy đủ của `panel` hiện tại**.
   - Chờ ảnh mới → lấy `Buffer` → gọi `storageService.saveImageBuffer(...)` lưu lên **MinIO** → lưu `Asset` (`isSelected: true`, `metadata: { provider: "gemini-web", chatUrl }`) & cập nhật `Panel.status = "GENERATED"`.
   - Nếu chưa phải panel cuối: nghỉ jitter ngẫu nhiên **`5.000 – 10.000 ms`**.
5. **Khi xảy ra bất kỳ lỗi nào:**
   - Gọi `dumpDiagnostics(page, jobId, panel.panelNumber)` lưu `screenshot.png`, `page.html`, `error.json` vào `apps/api/data/browser-debug/<timestamp>-panel-<n>/`.
   - Đánh dấu riêng panel đang dở về `FAILED` kèm thông báo rõ (VD: *"Dừng tại Khung #6: Gemini phản hồi bằng chữ thay vì ảnh. Có thể bấm Chạy tiếp từ Khung #6."*).
   - Luôn đóng `context.close()` và nhả khóa `BUSY` trong khối `finally`.

---

## 5. Thiết Kế API & Giao Diện Điều Khiển

### 5.1. Các API Endpoint (`BrowserAutomationController`)

| Method & Path | Chức năng |
| :--- | :--- |
| `GET /api/v1/browser-automation/status` | Trả trạng thái profile (`CONNECTED / DISCONNECTED / BUSY / NEEDS_LOGIN`), tiến độ job hiện tại (`currentPanel / totalPanels`), và `lastError`. |
| `POST /api/v1/browser-automation/connect` | Mở cửa sổ Chrome thật để người dùng đăng nhập `gemini.google.com/app` và lưu session. |
| `POST /api/v1/browser-automation/comics/:id/versions/:versionId/run` | Xếp hàng job chạy tự động (`body: { startPanelNumber?: number, useSavedChat?: boolean }`). |
| `POST /api/v1/browser-automation/stop` | Gửi tín hiệu dừng an toàn ngay sau khi xong bước hiện tại. |

### 5.2. Tích hợp trên Giao diện (`/comics/[id]/artwork`)
Thêm thẻ điều khiển nhỏ gọn `GeminiWebAutomationBar.tsx` trong `features/comics/components/`:
- Hiển thị đèn trạng thái phiên (`🟢 Chrome Gemini: Đã kết nối` / `⚪ Chưa kết nối` + nút **`Kết nối Chrome`**).
- Dropdown chọn **`Chạy từ: Khung #1`** (tự gợi ý khung đầu tiên chưa có ảnh nếu lần trước dừng giữa chừng!).
- Nút **`🤖 Chạy tự động bằng Chrome`** và nút **`⏹ Dừng an toàn`** khi đang chạy.

---

## 6. Biến Môi Trường Mới (`apps/api/.env.example`)

```env
# Playwright Gemini Web Automation (optional)
BROWSER_PROFILE_DIR=./data/browser-profiles/gemini-pro
BROWSER_CHANNEL=chrome
GEMINI_WEB_HEADLESS=false
GEMINI_WEB_MIN_DELAY_MS=5000
GEMINI_WEB_MAX_DELAY_MS=10000
```

---

## 7. Lộ Trình Triển Khai Từng Bước (Implementation Checklist)

1. **Bước 1 — Cài đặt:** Cài `playwright` vào `apps/api` (`pnpm --filter @storycanvas/api add playwright`) — tận dụng sẵn Google Chrome trên máy nên không bắt buộc tải thêm Chromium rời.
2. **Bước 2 — Hạ tầng Profile & Diagnostics:** Viết `browser-profile.service.ts` và `diagnostics.util.ts` kèm cơ chế khóa chống chạy trùng.
3. **Bước 3 — Lớp DOM tách biệt:** Viết `gemini-web.dom.ts` với đầy đủ kiểm tra phiên đăng nhập, đính kèm ảnh mẫu, gửi tin nhắn có jitter, chờ ảnh mới và tải ảnh full-res.
4. **Bước 4 — Batch Service & BullMQ Worker:** Viết `gemini-web-batch.service.ts`, `gemini-web.processor.ts` (`concurrency: 1`, `attempts: 1`) và `browser-automation.controller.ts`.
5. **Bước 5 — Giao diện điều khiển:** Thêm API vào `images.api.ts` và tạo component `GeminiWebAutomationBar.tsx` gắn vào trang `/comics/[id]/artwork`.
6. **Bước 6 — Kiểm thử End-to-End:** Test kết nối đăng nhập → chạy thử bộ 4 khung → test chủ động bấm **Dừng** ở khung #2 → bấm **Resume từ khung #3** nối tiếp đúng `geminiChatUrl` cũ.
