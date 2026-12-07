# Kế Hoạch Chi Tiết Đợt 1: Tự Động Đăng & Hẹn Giờ Lên Facebook Page + Instagram Carousel (Meta Graph API)

[← Quay lại Kế hoạch tổng thể Auto-Publish](./auto-publish-social-plan.md)

Tài liệu này mô tả chi tiết từng bước cấu hình Meta Developer App, thiết kế database, kiến trúc backend/queue và giao diện frontend cho **Đợt 1** của hệ thống đăng bài tự động trên **Pengu (`https://pengu.io.vn`)** — đồng thời mở sẵn interface cho **Đợt 2 (TikTok Photo Draft)**.

---

## Phần 0 — Hướng Dẫn Tạo Meta Developer App (~10 Phút)

Bạn chỉ cần làm 1 lần duy nhất để lấy `META_APP_ID` và `META_APP_SECRET`:

1. **Chuẩn bị tài khoản:**
   - Có sẵn 1 **Facebook Page** (VD: *Pengu Truyện Tranh*).
   - Có sẵn 1 tài khoản **Instagram** đã chuyển sang chế độ **Chuyên nghiệp (Creator hoặc Business)** và đã **liên kết với Facebook Page** ở trên *(trong Instagram App → Cài đặt → Trung tâm tài khoản / Chia sẻ sang Facebook)*.
2. **Tạo App trên Meta:**
   - Truy cập `https://developers.facebook.com/apps/` → bấm **Create App**.
   - **Use case:** chọn **Other** → loại App: **Business** → đặt tên `Pengu Studio`.
3. **Bật Facebook Login for Business:**
   - Trong trang quản trị App → thêm sản phẩm **Facebook Login for Business** (hoặc **Facebook Login**).
   - Vào **Settings** của Facebook Login → mục **Valid OAuth Redirect URIs**, dán cả 2 link:
     - `http://localhost:4000/api/v1/social/auth/meta/callback`
     - `https://<ten-app-render>.onrender.com/api/v1/social/auth/meta/callback`
4. **Các quyền (Scopes) hệ thống sẽ xin khi bấm Kết nối:**
   - `pages_show_list`, `pages_read_engagement`, `pages_manage_posts` *(đăng ảnh & hẹn giờ lên Facebook Page)*
   - `instagram_basic`, `instagram_content_publish` *(đăng Carousel lên Instagram)*
   - *(Với tài khoản Admin/Developer của App, bạn đăng ngay được lên Page & IG của chính mình mà không cần chờ Meta App Review).*
5. **Biến môi trường cần thêm vào `apps/api/.env` và Render:**
   ```env
   META_APP_ID=<app-id>
   META_APP_SECRET=<app-secret>
   META_OAUTH_REDIRECT_URI=https://<ten-app-render>.onrender.com/api/v1/social/auth/meta/callback
   FRONTEND_PUBLIC_URL=https://pengu.io.vn
   SOCIAL_TOKEN_SECRET=<chuoi-ngau-nhien-toi-thieu-32-ky-tu-de-ma-hoa-token>
   ```

---

## Phần 1 — Database Schema (`apps/api/prisma/schema.prisma`)

Thêm 2 enum (`SocialPlatform`, `PublishJobStatus`) và 2 bảng (`social_accounts`, `publish_jobs`):

- **`SocialAccount`**: lưu `platform` (`FACEBOOK | INSTAGRAM | TIKTOK`), `displayName`, `externalAccountId`, `parentExternalId`, `avatarUrl`, `accessTokenEncrypted` (AES-256-GCM), `refreshTokenEncrypted`, `tokenExpiresAt`, `scopes`, `isActive`.
- **`PublishJob`**: lưu `comicId`, `comicVersionId`, `socialAccountId`, `platform`, `caption`, `imageUrls`, `scheduledAt`, `status` (`SCHEDULED | PUBLISHING | PUBLISHED | FAILED | CANCELLED`), `remotePostId`, `remoteUrl`, `error`, `publishedAt`.

---

## Phần 2 — Backend Architecture (`apps/api/src/modules/publish/` & `queue/`)

```mermaid
flowchart LR
    UI["04 Xuất bản (/comics/[id]/publish)"] -->|"POST /comics/:id/social-publish"| SVC["SocialPublishService"]
    SVC --> DB[("PublishJob (DB)")]
    SVC --> Q["BullMQ: social-publishing<br/>(hỗ trợ delay hẹn giờ)"]
    Q --> W["SocialPublishProcessor"]
    W --> FB["FacebookPublisher<br/>(Native schedule + Multi-photo)"]
    W --> IG["InstagramPublisher<br/>(Carousel <= 10 slides)"]
    FB & IG -->|"remotePostId + remoteUrl"| DB
```

- `token-crypto.util.ts`: mã hóa / giải mã token bằng `aes-256-gcm`.
- `social-accounts.service.ts` + `social-auth.controller.ts`:
  - `GET /api/v1/social/auth/meta/url` & `GET /api/v1/social/auth/meta/callback`: đổi `code` → Long-Lived User Token → lấy Page Token & Instagram Business Account tự động.
  - `POST /api/v1/social/accounts/manual`: hỗ trợ dán Page Access Token thủ công để test nhanh.
  - `GET /api/v1/social/accounts` & `DELETE /api/v1/social/accounts/:id`.
- `providers/social-publisher.interface.ts`: interface chung mở rộng sẵn cho TikTok Đợt 2.
- `providers/facebook.publisher.ts`: upload từng ảnh `published=false` → tạo bài `/feed` kèm `attached_media`, hỗ trợ native `scheduled_publish_time` (Facebook tự đăng đúng giờ kể cả khi Render Free ngủ).
- `providers/instagram.publisher.ts`: tạo từng `carousel_item` (tối đa 10 slide) → tạo `CAROUSEL` container → poll `FINISHED` → `media_publish` → lấy `permalink`.
- `social-publish.service.ts` + `queue/social-publish.processor.ts` (queue `social-publishing` dùng `BULLMQ_WORKER_OPTIONS`):
  - `POST /api/v1/comics/:id/social-publish`
  - `GET /api/v1/comics/:id/social-publish/jobs`
  - `POST /api/v1/social/publish-jobs/:jobId/retry`

---

## Phần 3 — Frontend UI (`apps/web`)

1. **Tab `04 Kênh mạng xã hội` trong `06 Hệ thống` (`/settings`):**
   - Nút **Kết nối Facebook & Instagram (OAuth)** + khung phụ **Dán Token thủ công**.
   - Danh sách Page Facebook & Instagram đã kết nối + nút **Ngắt kết nối**.
2. **Panel `ĐĂNG TỰ ĐỘNG ĐA KÊNH` trong `04 Xuất bản & ZIP` (`/comics/[id]/publish`):**
   - Chọn tick các kênh đã kết nối, chỉnh nhanh Caption, chọn **Đăng ngay** hoặc **Hẹn giờ**.
   - Bảng trạng thái lệnh đăng kèm link **Xem bài đã đăng ↗** và nút **Thử lại**.
