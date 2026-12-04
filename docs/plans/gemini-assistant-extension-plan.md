# Kế Hoạch Chi Tiết: Xây Dựng Chrome Extension Trợ Lý (`StoryCanvas Gemini Assistant`)

[← Quay lại Trang chủ Wiki](../README.md) | [← Tài liệu MVP Production Studio & Storage](../features/mvp-production-studio-and-storage-guide.md)

> **Mục tiêu cốt lõi:**
> Tự động hóa quy trình vẽ tuần tự `Panel 1 → Panel N` ngay trên **trình duyệt Chrome chính hàng ngày** của bạn (nơi đã đăng nhập sẵn **Gemini Pro**), tự canh nhịp nghỉ ngẫu nhiên chống spam, và tự động đẩy từng ảnh hoàn thành thẳng về **StoryCanvas API → MinIO + PostgreSQL** mà **không cần tải tay từng ảnh, không cần gõ `next`, không dùng giao thức điều khiển CDP từ xa**.

---

## 1. Kiến Trúc Tổng Thể & Luồng Dữ Liệu

```mermaid
sequenceDiagram
    participant U as Người dùng
    participant W as StoryCanvas Web (:3000)
    participant A as StoryCanvas API (:4000)
    participant E as Chrome Extension (Tab Gemini thật)
    participant G as gemini.google.com/app

    U->>W: Bấm "🚀 Gửi sang Gemini Extension" tại /comics/[id]/artwork
    W->>A: GET /api/v1/comics/:id/versions/:versionId/extension-job
    A-->>W: Trả gói JSON (Master Prompt + danh sách N panels + panelId)
    W->>E: window.postMessage / Copy JSON 1-click
    U->>G: Chuyển sang tab Gemini Pro -> Bấm "▶ Bắt đầu chạy" trên bảng nổi
    loop Cho từng Panel i = 1 .. N
        E->>G: Điền prompt của Panel #i (nhắc lại mô tả cảnh #i) + chờ 0.8-1.5s -> Bấm Gửi
        G-->>E: Sinh xong ảnh mới trong DOM
        E->>E: Đọc blob ảnh gốc trong context trang (có sẵn cookie Google) -> Base64
        E->>A: POST /api/v1/panels/:panelId/upload-asset (lưu thẳng vào MinIO + DB)
        A-->>W: Auto-polling 2.5s cập nhật ảnh lên giao diện /artwork ngay lập tức
        E->>E: Đếm ngược Jitter Delay 6 – 10 giây trước khi sang Panel #(i+1)
    end
```

---

## 2. Vì Sao Chọn Kiến Trúc Chrome Extension Manifest V3 (Unpacked Local)?

| Tiêu chí | Đánh giá thực tế |
| :--- | :--- |
| **An toàn cho tài khoản Google Pro** | **Rất cao.** Chạy dưới dạng Content Script nhẹ ngay trên phiên Chrome thật hàng ngày của bạn — không khởi tạo trình duyệt phụ, không gắn cờ `navigator.webdriver` hay kết nối cổng debug CDP từ tiến trình ngoài. |
| **Độ nhẹ & Bảo trì** | Toàn bộ mã nguồn chỉ khoảng **250–350 dòng Vanilla TypeScript/JS**, không cài thêm dependency nặng vào `apps/api`, load vào `chrome://extensions` (Developer Mode) trong 15 giây. |
| **Lấy ảnh gốc không lỗi `403`** | Content Script / Background Service Worker chạy trong trình duyệt có sẵn phiên đăng nhập nên đọc được trực tiếp blob ảnh độ phân giải cao và gửi Base64 về `localhost:4000`. |
| **Kiểm soát trực tiếp (Human-in-the-loop)** | Có bảng điều khiển nhỏ cố định ở góc dưới bên phải tab Gemini: hiển thị tiến độ `Đang vẽ Khung 4/10`, đồng hồ đếm ngược nghỉ `7s...`, nút **⏸ Tạm dừng**, **↻ Thử lại khung này**, **⏭ Bỏ qua**. Nếu Google hiện xác minh bảo mật hoặc Gemini trả lời chữ thay vì ảnh, Extension **tự động tạm dừng** để bạn xử lý ngay trên tab đó. |

---

## 3. Cấu Trúc Thư Mục Đề Xuất

Đặt độc lập tại `tools/gemini-assistant-extension/` ở thư mục gốc dự án (vẫn giữ nguyên cấu trúc monorepo chỉ gồm `apps/api` và `apps/web`):

```text
story-canvas/
├── tools/
│   └── gemini-assistant-extension/        # Chrome Extension Manifest V3 thuần JS (không cần bundler)
│       ├── manifest.json                  # Quyền tối thiểu: storage, activeTab, host_permissions cho gemini & localhost
│       ├── background.js                  # Service Worker nhận gói job từ localhost:3000 & gọi POST upload-asset về localhost:4000
│       ├── content-storycanvas.js         # Lắng nghe sự kiện "STORYCANVAS_DISPATCH_JOB" trên localhost:3000 để nhận job 1-click
│       ├── content-gemini.js              # Bảng điều khiển nổi (Shadow DOM) + vòng lặp điền prompt, chờ ảnh, trích xuất ảnh
│       ├── gemini-dom.js                  # Toàn bộ selector & heuristic tìm ô nhập, nút gửi, trạng thái đang sinh, thẻ ảnh mới
│       └── README.md                      # Hướng dẫn bật Developer Mode -> Load unpacked trong 3 bước
├── apps/api/src/modules/images/
│   ├── panel-upload.service.ts            # Bổ sung getVersionExtensionJob(comicId, versionId)
│   └── images.controller.ts               # Bổ sung GET /comics/:id/versions/:versionId/extension-job
└── apps/web/src/features/comics/components/
    └── ExternalAiBridgePanel.tsx          # Thêm nút "🚀 Đẩy sang Gemini Extension"
```

---

## 4. Thiết Kế Gói Dữ Liệu Giao Tiếp (`ExtensionJobPayload`)

### 4.1. Endpoint mới phía Backend
`GET /api/v1/comics/:id/versions/:versionId/extension-job`

Trả về đầy đủ danh sách `panelId` và **prompt riêng cho từng lượt** (giải quyết triệt để lỗi Gemini quên mô tả cảnh khi chỉ gửi chữ `"next"` ở các khung cuối):

```json
{
  "jobVersion": "1.0",
  "apiBaseUrl": "http://localhost:4000/api/v1",
  "comicId": "e9d97aec-e918-4922-9dd0-89dca92f8ca9",
  "comicTitle": "Chồng ngưỡng mộ chị hàng xóm đơn thân...",
  "versionId": "e5df6496-a269-46f8-81d6-d3f2fa5d9636",
  "versionNumber": 1,
  "styleReferenceUrl": "http://localhost:4000/api/v1/art-styles/<styleId>/style-reference/content",
  "pacing": {
    "beforeSubmitDelayMs": [800, 1500],
    "betweenPanelsDelayMs": [6000, 10000],
    "generationTimeoutMs": 90000
  },
  "panels": [
    {
      "panelId": "uuid-panel-1",
      "panelNumber": 1,
      "turnPrompt": "<Master Prompt khóa ArtStyle + Nhân vật + Yêu cầu vẽ ngay Panel #1 chi tiết>"
    },
    {
      "panelId": "uuid-panel-2",
      "panelNumber": 2,
      "turnPrompt": "Now generate Panel #2 in the exact same ink art style and character design as Panel #1:\n- Camera: MEDIUM_SHOT\n- Scene: ...\n- Action & Expression: ...\n- Rules: Vertical 4:5 portrait, pure #FFFFFF white background, ~22% empty top space, STRICTLY NO TEXT or speech bubbles."
    }
  ]
}
```

### 4.2. Cơ chế truyền Job 1-Click (Không cần copy-paste thủ công)
1. Trên `localhost:3000/comics/[id]/artwork`, khi bấm **`🚀 Đẩy sang Gemini Extension`**:
   - Web gọi API lấy `ExtensionJobPayload`.
   - Phát `window.postMessage({ type: "STORYCANVAS_EXTENSION_JOB", payload }, "*")` (đồng thời copy JSON vào clipboard làm phương án dự phòng).
2. `content-storycanvas.js` bắt message này → lưu vào `chrome.storage.local` → bảo `background.js` chuyển focus sang tab `https://gemini.google.com/app` đang mở (hoặc mở tab mới nếu chưa có).
3. Bên tab `gemini.google.com/app`, bảng nổi của `content-gemini.js` tự động nhận job mới và hiển thị sẵn sàng!

---

## 5. Chi Tiết Vòng Lặp Điều Khiển DOM & Chống Spam (`content-gemini.js` & `gemini-dom.js`)

### 5.1. Bảng thông số Pacing & An toàn (Anti-Spam Safeguards)

| Giai đoạn | Khoảng thời gian | Lý do kỹ thuật |
| :--- | :--- | :--- |
| **Sau khi điền text vào ô chat → trước khi bấm Gửi** | Ngẫu nhiên **`800 – 1.500 ms`** | Để editor Rich-text (Quill / ProseMirror của Gemini) kịp cập nhật state nội bộ và giống thao tác người thật kiểm tra lại câu lệnh. |
| **Polling kiểm tra trạng thái đang sinh ảnh** | Mỗi **`1.000 ms`** (timeout **`90 giây`**) | Nhẹ CPU, đủ nhanh để nhận biết ngay khi ảnh xuất hiện và nút *Stop response* biến mất. |
| **Chờ ổn định sau khi thẻ `<img>` hiện ra** | **`1.800 ms`** | Tránh bắt nhầm ảnh mờ lúc đang progressive load; đảm bảo Gemini đã render xong ảnh nét cuối cùng. |
| **Nghỉ giữa Khung `#i` và Khung `#(i+1)`** | Ngẫu nhiên **`6.000 – 10.000 ms`** | Tránh bắn request dồn dập làm dính giới hạn tốc độ tạm thời (*"Something went wrong"*). |
| **Nghỉ khuyến nghị giữa 2 bộ truyện 10–12 khung** | **`90 – 120 giây`** | Giữ nhịp sử dụng tự nhiên của gói cá nhân. |

### 5.2. Định vị phần tử theo Ngữ cảnh (Resilient DOM Heuristics)
Không phụ thuộc vào tên class CSS nén (như `.ql-editor.xyz123`), `gemini-dom.js` tìm theo thuộc tính ngữ nghĩa:
1. **Ô nhập chat:** `div[contenteditable="true"][role="textbox"]` nằm trong vùng nhập liệu cuối màn hình. Điền nội dung bằng `document.execCommand("insertText", false, text)` kết hợp dispatch `input` event để framework của trang nhận diện chính xác.
2. **Nút Gửi (Send):** `button[aria-label*="Send" i], button[aria-label*="Gửi" i]` nằm cạnh ô nhập chat và đang không bị `disabled`.
3. **Đếm số ảnh kết quả đã sinh:** Đếm các thẻ `<img>` nằm trong các khối phản hồi của model có `naturalWidth >= 384` và `naturalHeight >= 384` (bỏ qua icon/avatar nhỏ). Trước khi bấm Gửi, ghi nhận `prevCount`; sau khi gửi, chờ tới khi `currentCount > prevCount` **VÀ** nút *Stop* không còn hiển thị.
4. **Trích xuất ảnh chất lượng cao & Đẩy về MinIO:**
   - Ưu tiên lấy URL gốc của thẻ `<img>` mới nhất, dùng `fetch(imgSrc, { credentials: "include" })` ngay trong `content-gemini.js` → chuyển `Blob` sang `dataURL (base64)`.
   - Gửi message sang `background.js` để thực hiện `POST http://localhost:4000/api/v1/panels/:panelId/upload-asset` *(nhờ chạy ở `background.js` với `host_permissions` cho `http://localhost:4000/*`, yêu cầu này không bao giờ bị vướng CORS hay Mixed-Content từ trang `https://gemini.google.com`)*.

### 5.3. Quy tắc Dừng An Toàn (Strict Safety Rules)
- **Không bao giờ tự động can thiệp màn hình đăng nhập hay CAPTCHA:** Nếu URL chuyển hướng sang `accounts.google.com` hoặc xuất hiện hộp thoại xác minh, hoặc quá 90 giây không có ảnh mới (VD: Gemini chỉ trả lời bằng chữ hoặc từ chối prompt):
  - Vòng lặp chuyển ngay sang trạng thái **`PAUSED`**.
  - Hiển thị thông báo rõ trên bảng nổi góc phải (*"Khung #5 chưa trả về ảnh — hãy kiểm tra phản hồi trên màn hình, chỉnh sửa nếu cần rồi bấm ▶ Chạy tiếp từ Khung #5"*).
  - Toàn bộ ảnh Khung #1 → #4 đã được lưu an toàn trên MinIO trước đó.

---

## 6. Giao Diện Bảng Nổi Trên Tab Gemini (Shadow DOM Widget)

Bảng nổi được bọc trong **Shadow DOM** để CSS của trang Gemini không ảnh hưởng tới widget và ngược lại:
- **Thu gọn / Mở rộng** bằng 1 nút tròn nhỏ góc dưới bên phải.
- Hiển thị:
  - Tên bộ Comic đang nạp + chọn **`Bắt đầu từ Khung #...`** (hỗ trợ Resume tức thì).
  - Trạng thái trực tiếp: `Đang chờ Gemini vẽ Khung #3/10 (14s)...` hoặc `Nghỉ chống spam: còn 6s...`.
  - Kèm tùy chọn đính kèm tự động (hoặc nhắc đính kèm) **Ảnh mẫu ArtStyle** ở lượt đầu tiên.
  - Các nút: **`▶ Chạy tự động`** | **`⏸ Tạm dừng`** | **`↻ Thử lại khung này`** | **`📋 Dán JSON thủ công`**.

---

## 7. Lộ Trình Triển Khai Từng Bước (Implementation Checklist)

1. **Bước 1 — Backend (`apps/api`):**
   - Thêm hàm `getVersionExtensionJob(comicId, versionId)` trong `PanelUploadService` và route `GET /api/v1/comics/:id/versions/:versionId/extension-job` trong `ImagesController`.
   - Kiểm tra CORS cho phép `chrome-extension://*` gọi `POST /api/v1/panels/:id/upload-asset` (hiện `origin: true` trong `main.ts` đã hỗ trợ sẵn).
2. **Bước 2 — Chrome Extension (`tools/gemini-assistant-extension/`):**
   - Tạo `manifest.json` (Manifest V3), `background.js`, `content-storycanvas.js`, `gemini-dom.js`, `content-gemini.js` và `README.md`.
3. **Bước 3 — Frontend (`apps/web`):**
   - Thêm hàm `getVersionExtensionJob` trong `images.api.ts`.
   - Thêm nút **`🚀 Đẩy sang Gemini Extension`** trên `ExternalAiBridgePanel.tsx` (tự bắn `window.postMessage` sang Extension + fallback copy JSON).
4. **Bước 4 — Kiểm thử thực tế:**
   - Load unpacked extension vào Chrome → bấm 1 click từ trang `/artwork` → kiểm tra vòng lặp vẽ thử 3 khung liên tiếp → xác nhận ảnh tự động bay vào MinIO và hiện trên trang `/artwork` → sang `/render` xuất PNG `1080×1350`.
