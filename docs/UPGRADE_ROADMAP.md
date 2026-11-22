# Lộ Trình Nâng Cấp (Upgrade Roadmap) — StoryCanvas AI Phase 2 (Sprints 7–9)

> **Mục tiêu trọng tâm:** Nâng cấp **StoryCanvas AI** từ một hệ thống Studio bán tự động (Sprint 1–6) thành một **"Nhà máy sản xuất Comic tự động hóa đầu–cuối"** học hỏi từ mô hình thực chiến của [AI-Video-Factory](./AI_VIDEO_FACTORY_ANALYSIS_AND_UPGRADE_PLAN.md):
> 1. **Tích hợp `n8n` 2 chiều:** Nhận nội dung tự động từ n8n (RSS, Reddit, Google Sheets, Facebook, Hot Trends) và trả gói thành phẩm (`PublishPackage` + Webhook) về lại n8n để tự động đăng bài hoặc gửi Telegram duyệt.
> 2. **Vẽ ảnh `0đ API` bằng `Playwright` + Tài khoản `Google Pro`:** Tự động mở trình duyệt Chromium với Persistent Profile đã đăng nhập sẵn tài khoản Google Pro của bạn, đính kèm ảnh nhân vật mẫu (`CharacterReference`), nhập prompt từng panel và tải ảnh PNG chất lượng cao về ghép chữ tiếng Việt.
> 3. **Bảo vệ ngân sách & vận hành an toàn (`Cost Guard`, `DRYRUN`, `NEEDS_USER_ACTION`, `Upload Fallback`).**

---

## 1. Tổng Quan Lộ Trình Nâng Cấp (Milestone Overview)

```mermaid
flowchart LR
    subgraph Core["Đã hoàn thành (Sprints 1–6)"]
        DONE["Core Engine & Discovery<br/>(Monorepo, Gemini Text, Storyboard,<br/>Storage, SVG+Sharp 1080x1350)"]
    end

    subgraph Upgrade["Lộ trình Upgrade (Sprints 7–9)"]
        S7["Sprint 7 (~32h)<br/>n8n Automation Hub,<br/>Channel Presets & Publish Package"]
        S8["Sprint 8 (~36h)<br/>Playwright Google Pro Image<br/>Automation & Manual Upload"]
        S9["Sprint 9 (~26h)<br/>Cost Guard, Event Timeline,<br/>Dry-Run & Cloudflare Flux Free"]
    end

    DONE --> S7 --> S8 --> S9
```

| Sprint | Tên Giai Đoạn | Trọng Tâm Nghiệp Vụ | Ước Lượng | Đầu Ra Cốt Lõi (Deliverable) |
| :--- | :--- | :--- | :---: | :--- |
| **Sprint 7** | **n8n Automation Hub & Publish Package** | Cổng API cho n8n, Channel Presets, Webhook & gói xuất bản MXH | ~32h | `POST /api/v1/automation/comics`, `GET /publish-package`, `WebhookService` & file mẫu workflow n8n |
| **Sprint 8** | **Playwright Google Pro Image Engine** | Dùng Playwright điều khiển trình duyệt Google Pro vẽ ảnh 0đ API | ~36h | Persistent Browser Profile, `PlaywrightGoogleProImageProvider`, đính kèm ảnh nhân vật & Upload ảnh thủ công |
| **Sprint 9** | **Cost Guard, Recovery & Free Cloud AI** | Chặn trần ngân sách, `DRYRUN`, `NEEDS_USER_ACTION` & Cloudflare Flux | ~26h | `CostGuardService`, timeline sự kiện chi tiết, chống retry mất tiền 2 lần & `CloudflareImageProvider` |

---

## 2. Sprint 7: n8n Automation Hub, Channel Presets & Publish Package (~32 giờ)

**Mục tiêu Sprint 7:** Biến Backend StoryCanvas thành một "cỗ máy nhận đơn hàng tự động" để **n8n** (hoặc Make / Cron) đẩy câu chuyện vào chỉ bằng 1 HTTP request và nhận lại trọn gói ảnh Comic `1080x1350` + Caption + Hashtags qua Webhook khi hoàn tất.

### 2.1. Luồng Tích Hợp n8n ↔ StoryCanvas AI

```mermaid
sequenceDiagram
    participant Src as Nguồn tin (Reddit / RSS / Google Sheets)
    participant N8N as n8n Workflow
    participant API as StoryCanvas API (/api/v1/automation)
    participant Pipe as BullMQ Pipeline (Adapt -> Storyboard -> Image -> Render)
    participant Dest as Telegram Bot / Fanpage / Google Drive

    Src->>N8N: 1. Trigger lấy câu chuyện mới
    N8N->>API: 2. POST /api/v1/automation/comics (Header: x-api-key)
    API-->>N8N: 202 Accepted { storyId, comicId, workflowId, status: "STARTED" }
    API->>Pipe: 3. Tự động chạy nối tiếp 4 bước trong nền
    Pipe->>N8N: 4. POST Webhook (event: "comic.completed", comicId, publishPackageUrl)
    N8N->>API: 5. GET /api/v1/comics/:id/publish-package
    API-->>N8N: Trả về { pages[], title, caption, tags[], checks[], publishable }
    N8N->>Dest: 6. Gửi bộ ảnh Carousel 1080x1350 + Caption lên Telegram / Fanpage
```

### 2.2. Danh Sách Hạng Mục Công Việc (Sprint 7 Tasks)

| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-701** | **Channel Presets Management** | P0 | 5h | Tạo module quản lý cấu hình kênh (`data/channel-presets.json` & API `GET/POST /api/v1/presets`): lưu cố định `artStyleId`, `targetPanelCount` (10–20), `layoutMode` (`CAROUSEL` / `GRID`), `tone`, `imageProvider` và `defaultHashtags[]`. |
| **SC-702** | **Unattended End-to-End Automation API** | P0 | 8h | Xây dựng `POST /api/v1/automation/comics` và `GET /api/v1/automation/comics` (bảo vệ bằng `AUTOMATION_API_KEY` qua header `x-api-key`). Khi `autostart: true`, worker tự động kích hoạt dây chuyền liên hoàn: `Story Adaptation` → `Storyboard Generation` → `Panel Images Generation` → `Sharp PNG Rendering` mà không cần bấm tay từng chặng. |
| **SC-703** | **Publish Readiness & Publish Package** | P0 | 6h | Xây dựng `src/modules/publish/readiness.ts` và `GET /api/v1/comics/:id/publish-package`: kiểm tra tiêu chuẩn đăng bài cho `tiktok_photo_mode`, `facebook_carousel`, `instagram_carousel`, `threads` (kích thước `1080x1350`, số trang, dung lượng, định dạng) và đóng gói sẵn `title`, `caption` (ghép từ `openingHook` + `summary`), `hashtags[]`, danh sách link tải PNG. |
| **SC-704** | **Webhook Notification Service** | P1 | 4h | Xây dựng `WebhookService` (`AUTOMATION_WEBHOOK_URL`): tự động bắn HTTP POST JSON khi pipeline hoàn tất (`comic.completed`), khi cần người can thiệp (`comic.needs_user_action`) hoặc khi thất bại (`comic.failed`). |
| **SC-705** | **n8n Workflow Template & Guide** | P0 | 4h | Tạo file workflow mẫu `docs/n8n/storycanvas-n8n-workflow.json` (có thể Import trực tiếp vào n8n) + tài liệu hướng dẫn cài đặt n8n bằng Docker và cấu hình kết nối với StoryCanvas AI. |
| **SC-706** | **Dashboard Presets UI & Integration Tests** | P1 | 5h | Thêm khu vực quản lý Channel Presets & xem hộp `Publish Package` trên Next.js Dashboard; viết integration tests cho luồng `/api/v1/automation/comics`. |

### 2.3. Tiêu Chí Nghiệm Thu Sprint 7 (Definition of Done)
- [ ] Gửi 1 request `POST /api/v1/automation/comics` kèm `x-api-key` với nội dung câu chuyện → hệ thống tự chạy ngầm từ A–Z ra đủ bộ ảnh `COMIC_PAGE` `1080x1350` và bắn Webhook báo hoàn tất.
- [ ] Gọi `GET /api/v1/comics/:id/publish-package` trả về đầy đủ mảng trang PNG, caption tiếng Việt, hashtags và trạng thái `publishable: true`.
- [ ] File mẫu `storycanvas-n8n-workflow.json` import được ngay vào n8n.

---

## 3. Sprint 8: Playwright Google Pro Image Engine & Manual Upload Fallback (~36 giờ)

**Mục tiêu Sprint 8:** Tận dụng trực tiếp gói thuê bao **Google AI Pro** trên web của bạn để vẽ ảnh cho 10–20 panels hoàn toàn tự động bằng **Playwright Persistent Browser Context** (`0đ` phí API), kết hợp tính năng **Upload ảnh thủ công cho từng Panel** làm phương án dự phòng an toàn 100%.

### 3.1. Kiến Trúc Playwright Persistent Profile

```mermaid
flowchart TD
    UI["Dashboard: Quản lý Tài khoản Google Pro"] -->|"1. Bấm Kết nối (1 lần duy nhất)"| LOGIN["Playwright mở Chromium thật (Headed)<br/>Lưu cookie vào ./data/browser-profiles/account-a"]
    LOGIN --> READY["Trạng thái: CONNECTED & AVAILABLE"]

    JOB["Queue: image-generation<br/>(concurrency = 1)"] --> LOCK["Khóa tài khoản: lockStatus = IN_USE"]
    LOCK --> PW["PlaywrightGoogleProImageProvider<br/>Mở trang Google Gemini Pro / ImageFX / Flow"]
    PW --> ATTACH["Đính kèm ảnh CharacterReference (nếu có)<br/>+ Nhập Prompt của Panel + Bấm Generate"]
    ATTACH -->|"Thành công"| SAVE["Bắt file ảnh PNG gốc -> Lưu vào ./storage<br/>Tạo bản ghi Asset (isSelected = true)"]
    ATTACH -->|"Session hết hạn / Captcha"| NEEDS["Chuyển Panel -> NEEDS_USER_ACTION<br/>Mở khóa tài khoản & Bắn Webhook cảnh báo"]
    SAVE --> UNLOCK["Mở khóa tài khoản: lockStatus = AVAILABLE"]
```

### 3.2. Danh Sách Hạng Mục Công Việc (Sprint 8 Tasks)

| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-801** | **Browser Account & Profile Storage** | P0 | 5h | Thiết lập quản lý tài khoản trình duyệt (`GoogleAccount` / cấu hình profile `account-a`, `account-b` lưu tại `./data/browser-profiles/`, thêm vào `.gitignore`), quản lý trạng thái `NOT_CONNECTED`, `CONNECTED`, `EXPIRED` và khóa `AVAILABLE` / `IN_USE`. |
| **SC-802** | **Interactive Login & Session Health Check** | P0 | 6h | Cài đặt `playwright` trong `@storycanvas/api`. Xây dựng:<br/>• `POST /api/v1/browser-accounts/:id/connect`: Mở cửa sổ Chromium thật (`headless: false`) để bạn đăng nhập Google Pro và vượt qua 2FA/CAPTCHA lần đầu.<br/>• `POST /api/v1/browser-accounts/:id/health`: Kiểm tra nhanh session còn đăng nhập hợp lệ không (`0` credit/cost). |
| **SC-803** | **PlaywrightGoogleProImageProvider** | P0 | 10h | Triển khai `PlaywrightGoogleProImageProvider` thực thi interface `ImageGenerationProvider`:<br/>• Khởi chạy persistent context với cờ chống phát hiện automation (`--disable-blink-features=AutomationControlled`).<br/>• Tự động đính kèm file ảnh `CharacterReference` (để giữ đồng nhất nhân vật giữa các panel).<br/>• Điền prompt từ `PromptBuilderService`, kích hoạt tạo ảnh, chờ ảnh render xong trên DOM và trích xuất buffer PNG gốc lưu qua `StorageService`. |
| **SC-804** | **Sequential Browser Worker Isolation** | P0 | 4h | Đảm bảo các job dùng provider `playwright` chạy tuần tự (`concurrency: 1`) và tự động giải phóng `lockStatus = AVAILABLE` trong khối `finally` để không bao giờ bị kẹt khóa tài khoản. |
| **SC-805** | **Manual Panel Image Upload API** | P0 | 5h | Xây dựng `POST /api/v1/panels/:id/upload-asset` (nhận multipart file hoặc base64 PNG/JPG): cho phép người dùng kéo-thả/upload ảnh tự tải về từ trình duyệt vào thẳng một Panel bất kỳ, tự động lưu vào `./storage`, tạo `Asset` (`isSelected = true`) và sẵn sàng cho `ComicRendererService` ghép chữ tiếng Việt. |
| **SC-806** | **Browser Account & Upload UI (Next.js)** | P1 | 6h | Thêm mục **Kết nối Google Pro Browser (Playwright)** trên Dashboard, thêm tùy chọn `Google Pro Browser (Playwright - 0đ)` vào dropdown Image Provider, và thêm nút **Upload Ảnh** trên từng thẻ Panel. |

### 3.3. Tiêu Chí Nghiệm Thu Sprint 8 (Definition of Done)
- [ ] Bấm **Kết nối Google Pro** trên Dashboard mở cửa sổ Chromium, đăng nhập xong lưu lại session vào `./data/browser-profiles/account-a` (không lưu mật khẩu vào DB hay Git).
- [ ] Chọn provider **`Playwright (Google Pro)`** → Worker tự động mở trình duyệt, gửi prompt (kèm ảnh nhân vật mẫu nếu có), tải ảnh PNG về `./storage` và hiển thị lên thẻ Panel.
- [ ] Người dùng có thể bấm **Upload Ảnh** trên bất kỳ thẻ Panel nào để thay thế ảnh bằng file từ máy tính và bấm **Render Comic PNG (SVG + Sharp)** ra trang `1080x1350` hoàn chỉnh.

---

## 4. Sprint 9: Cost Guard, Event Timeline & Cloudflare Free AI (~26 giờ)

**Mục tiêu Sprint 9:** Hoàn thiện hệ thống phòng vệ tài chính (`CostGuardService`), chế độ chạy thử báo giá (`DRYRUN`), nhật ký sự kiện chi tiết (`WorkflowEvent`) chống retry mù quáng, và tích hợp thêm **Cloudflare Workers AI (`FLUX.1 [schnell]`)** làm nguồn vẽ ảnh API miễn phí dự phòng (15–20 ảnh free/ngày).

### 4.1. Danh Sách Hạng Mục Công Việc (Sprint 9 Tasks)

| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-901** | **CostGuardService & Daily Budget Cap** | P0 | 5h | Xây dựng `CostGuardService`:<br/>• `AI_MAX_COST_PER_COMIC` (mặc định `$1.00`): chặn nếu ước tính chi phí của bộ truyện vượt trần.<br/>• `AI_DAILY_COST_BUDGET` (mặc định `$5.00`): tính tổng `actualCost` từ `00:00` đầu ngày, chặn nếu vượt ngân sách ngày.<br/>• Với provider `playwright` và `fallback`, chi phí = `$0.00` nên luôn được phép chạy. |
| **SC-902** | **Dry-Run Mode (`dryRunOnly: true`)** | P1 | 4h | Khi gửi `dryRunOnly: true`, hệ thống chỉ chạy bước Text AI (Adaptation + Storyboard 10–20 panels), tính toán tổng số ảnh cần vẽ + chi phí ước tính theo từng provider rồi dừng lại chờ người dùng bấm xác nhận. |
| **SC-903** | **Granular Event Timeline & `NEEDS_USER_ACTION`** | P0 | 6h | Ghi log từng bước vào timeline (`STORY_ADAPTED`, `STORYBOARD_GENERATED`, `BROWSER_OPENED`, `PROMPT_SUBMITTED`, `IMAGE_SAVED`, `COMIC_RENDERED`). Nếu lỗi xảy ra *sau* khi đã gửi prompt tạo ảnh, chuyển trạng thái sang `NEEDS_USER_ACTION` và tạm dừng chuỗi để người dùng kiểm tra thay vì retry làm mất tiền/credit 2 lần. |
| **SC-904** | **Cloudflare Workers AI (`flux-1-schnell`) Provider** | P1 | 5h | Thêm `CloudflareImageProvider` kết nối `@cf/black-forest-labs/flux-1-schnell` (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) — tận dụng gói miễn phí **10.000 Neurons/ngày (~15–20 ảnh/ngày với giá 0đ)** làm backup siêu nhanh khi không muốn mở trình duyệt Playwright. |
| **SC-905** | **Cost & Timeline Dashboard UI + E2E Tests** | P1 | 6h | Hiển thị hộp thống kê chi phí trong ngày, danh sách timeline sự kiện theo thời gian thực trên Dashboard và bộ integration tests cho `CostGuardService` + `CloudflareImageProvider`. |

### 4.2. Tiêu Chí Nghiệm Thu Sprint 9 (Definition of Done)
- [ ] Cấu hình `AI_MAX_COST_PER_COMIC` và `AI_DAILY_COST_BUDGET` chặn chính xác các job gọi API trả phí vượt ngân sách, trong khi vẫn cho phép `playwright`, `cloudflare` (free tier) và `fallback` chạy bình thường.
- [ ] Timeline sự kiện hiển thị rõ từng mốc thời gian xử lý của Comic trên giao diện.
- [ ] Toàn bộ unit tests & integration tests của Sprints 1–9 pass 100%.

---

## 5. Thứ Tự Triển Khai Khuyến Nghị

1. **Bước 1 (Làm ngay Sprint 7):** Xây dựng cổng **n8n Automation API (`/api/v1/automation/comics`) + `PublishPackage` + `ChannelPreset` + file workflow n8n mẫu** để bạn học và thực hành ngay cách nối n8n lấy bài tự động đẩy vào StoryCanvas AI.
2. **Bước 2 (Làm tiếp Sprint 8):** Tích hợp **Playwright Persistent Profile (`PlaywrightGoogleProImageProvider`) + Nút Upload Ảnh Panel** để bạn dùng chính tài khoản Google Pro của mình tạo ảnh tự động `0đ API`.
3. **Bước 3 (Làm Sprint 9):** Bổ sung **Cost Guard + Event Timeline + Cloudflare Workers AI Free Tier**.
