# Kế Hoạch Tự Động Đăng Bài Đa Kênh (TikTok, Instagram, Facebook) — StoryCanvas AI

Tài liệu này vạch rõ lộ trình kỹ thuật thực tế để **StoryCanvas AI** tự động đăng bộ slide truyện tranh `1080×1350` (kèm Caption & Hashtags) lên **Facebook Page**, **Instagram Carousel**, và **TikTok Photo Mode**.

---

## 1. So sánh thực tế 3 nền tảng (Quan trọng trước khi code)

| Nền tảng | API chính thức | Đăng công khai ngay? | Điều kiện bắt buộc | Mức độ dễ |
|---|---|---|---|---|
| **Facebook Page** | Meta Graph API (`/{page-id}/photos` + `/feed`) | **Có** (Admin App đăng được ngay lên Page của mình, không cần App Review) | 1 Facebook Page + 1 Meta Developer App | **Dễ nhất (1/5)** |
| **Instagram Carousel** | Instagram Graph API (chung Meta App ở trên) | **Có** (Admin App đăng được ngay lên IG của mình, tối đa 10 ảnh/bài) | Tài khoản IG **Creator/Business** liên kết với Facebook Page + **Public HTTPS Image URL** | **Dễ (2/5)** |
| **TikTok Photo Mode** | TikTok Content Posting API (`/v2/post/publish/content/init/`, `media_type: PHOTO`) | **2 chế độ:**<br>• **Inbox Draft (`MEDIA_UPLOAD`):** Chạy sớm, đẩy sẵn ảnh+caption vào app TikTok để bạn chọn **nhạc trending** rồi bấm Đăng.<br>• **Direct Post công khai:** Cần nộp TikTok App Audit. | Domain HTTPS đã verify trên TikTok Developer Portal (để TikTok kéo ảnh về) | **Trung bình–Khó (4/5)** |

> **Mẹo thực chiến cho TikTok:** Nhiều kênh truyện tranh lớn **cố tình chọn đẩy vào TikTok Draft** thay vì Direct Post công khai, vì API đăng thẳng **không cho chọn nhạc trending trên TikTok** — còn vào Draft trên điện thoại chỉ mất 5 giây chọn bài nhạc đang hot rồi bấm Đăng, view cao hơn hẳn!

---

## 2. Điều kiện tiên quyết (Giai đoạn 0 — Bắt buộc trước khi nối API)

Cả **Instagram** và **TikTok** đều hoạt động theo cơ chế **Pull from URL** (máy chủ của Meta/TikTok sẽ tự truy cập link ảnh HTTPS công khai để tải ảnh về, không nhận `http://localhost:9000`).

- **Giải pháp rẻ & gọn nhất (0đ):** Chuyển `STORAGE_DRIVER=s3` sang **Cloudflare R2** (Free tier 10 GB lưu trữ, **miễn phí 100% băng thông đọc**).
- Gắn 1 subdomain (ví dụ `https://assets.tenmiencuaban.com`) vào R2 bucket → mỗi ảnh PNG render xong sẽ tự có Public HTTPS URL chuẩn để gửi thẳng cho Facebook, Instagram và TikTok.

---

## 3. Kiến trúc tích hợp vào StoryCanvas AI

```mermaid
flowchart LR
    A["04 Xuất bản (/comics/[id]/publish)"] --> B["Chọn kênh: FB / IG / TikTok + Hẹn giờ"]
    B --> C["NestJS PublishService -> tạo PublishJob (DB)"]
    C --> D["BullMQ Queue: social-publishing (hỗ trợ delay)"]
    D --> E1["FacebookPublisher (Meta Graph API)"]
    D --> E2["InstagramPublisher (IG Carousel API)"]
    D --> E3["TikTokPublisher (Photo Mode API)"]
    E1 & E2 & E3 --> F["Lưu remotePostId / remoteUrl & cập nhật trạng thái"]
```

### 3.1. Database (`apps/api/prisma/schema.prisma`)
Thêm 2 model mới:
- **`SocialAccount`**: `id`, `platform` (`FACEBOOK | INSTAGRAM | TIKTOK`), `displayName`, `externalAccountId` (`pageId` / `igUserId` / `openId`), `accessTokenEncrypted` (mã hóa AES-256-GCM bằng `SOCIAL_TOKEN_SECRET`), `refreshTokenEncrypted`, `tokenExpiresAt`, `isActive`.
- **`PublishJob`**: `id`, `comicId`, `comicVersionId`, `socialAccountId`, `platform`, `caption`, `scheduledAt`, `status` (`SCHEDULED | PUBLISHING | PUBLISHED | FAILED`), `remotePostId`, `remoteUrl`, `error`, `publishedAt`.

### 3.2. Backend Modules (`apps/api/src/modules/social-publish/`)
Tách gọn theo pattern Provider giống `modules/images/`:
- `social-auth.controller.ts`: OAuth callback cho Meta (Facebook + Instagram dùng chung 1 nút kết nối) và TikTok.
- `providers/facebook.publisher.ts`: Upload từng ảnh (`published=false`) → tạo bài multi-photo `/feed`.
- `providers/instagram.publisher.ts`: Tạo từng `carousel_item` (tối đa 10 ảnh) → tạo `CAROUSEL` container → chờ `FINISHED` → `media_publish`.
- `providers/tiktok.publisher.ts`: Gọi `POST /v2/post/publish/content/init/` với `media_type: "PHOTO"`, hỗ trợ 2 mode `MEDIA_UPLOAD` (Draft) và `DIRECT_POST` (Public).
- `social-publish.processor.ts`: BullMQ worker xử lý đăng ngay hoặc hẹn giờ, retry 3 lần (exponential backoff), có cron tự refresh token TikTok/Meta trước khi hết hạn.

### 3.3. Giao diện Frontend (`apps/web`, giữ đúng phong cách Darkroom & Archival Print)
1. **Tab `04 Kênh mạng xã hội` trong `06 Hệ thống` (`/settings`):**
   - Nút kết nối OAuth: `Kết nối Facebook & Instagram`, `Kết nối TikTok`.
   - Danh sách kênh đã liên kết, trạng thái token (`Còn 58 ngày`), nút `Làm mới token` / `Ngắt kết nối`.
2. **Nâng cấp bước `04 Xuất bản & ZIP` (`/comics/[id]/publish`):**
   - Giữ nguyên nút tải `.zip` + Copy Caption.
   - Thêm panel **`ĐĂNG TỰ ĐỘNG ĐA KÊNH`**: chọn tick các kênh muốn đăng (`Facebook Page`, `Instagram`, `TikTok Draft / Public`), tùy chọn **Đăng ngay** hoặc **Hẹn giờ đăng**, và bảng theo dõi trạng thái từng lệnh đăng (kèm link mở bài đã đăng).

---

## 4. Lộ trình triển khai đề xuất (3 Đợt)

| Đợt | Nội dung | Thời gian dự kiến | Kết quả nhận được |
|---|---|---|---|
| **Đợt 1** | Chuyển Storage sang **Cloudflare R2** (Public HTTPS URL) + dựng bảng `SocialAccount`, `PublishJob` + BullMQ `social-publishing` | 1–2 ngày | Hạ tầng sẵn sàng cho cả 3 mạng xã hội |
| **Đợt 2** | Tích hợp **Meta Graph API** (Facebook Page + Instagram Carousel) + UI kết nối ở `/settings` & đăng/hẹn giờ ở `/publish` | 2 ngày | **Đăng tự động & hẹn giờ 100% lên Facebook + Instagram** bằng 1 cú bấm |
| **Đợt 3** | Tích hợp **TikTok Content Posting API** (Photo Mode — chế độ đẩy Draft trước, sau đó nộp Audit để mở Direct Post nếu cần) | 2 ngày | Đẩy trọn bộ 10 slide + caption sang TikTok chỉ bằng 1 nút bấm |

---

## 5. Phương án thay thế nếu muốn chạy cực nhanh (không tự code OAuth)
Nếu bạn chưa muốn tự đăng ký Meta Developer App & TikTok Developer App:
- Có thể dùng **Postiz** (mã nguồn mở, tự host bằng Docker kèm API) hoặc **Upload-Post / Late.dev** (dịch vụ trả phí rẻ) làm cầu nối đăng bài: StoryCanvas chỉ cần gọi **1 REST API duy nhất** gửi danh sách URL ảnh + caption sang đó là xong cả 3 kênh.
- Tuy nhiên về lâu dài (0đ phí hàng tháng, chủ động 100% và dễ thương mại hóa cho khách hàng dùng SaaS), **tự tích hợp Official API theo Đợt 1 → 2 → 3** là lựa chọn bền vững nhất.
