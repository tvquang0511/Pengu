# Kế hoạch Nâng cấp Hệ thống Đăng bài Tự động Đa kênh Chuẩn SaaS (Multi-Tenant Social Publishing)

> **Mục tiêu:** Chuyển đổi tính năng đăng bài tự động hiện tại (đang lưu phẳng không phân quyền `ownerId`, cấu hình OAuth cứng trong `.env`, mới chỉ hỗ trợ đăng lẻ từng Page Facebook/Instagram) thành một **Hệ thống Quản lý & Xuất bản Đa kênh lưu hoàn toàn trong Database** — cho phép mỗi người dùng/khách hàng SaaS kết nối không giới hạn nhiều kênh (Facebook Page, Instagram, TikTok, Telegram Channel, Webhook n8n/Zalo), gom nhóm kênh, cấu hình khung giờ vàng & chữ ký riêng từng kênh, và tích hợp mượt với `07 Agent`.

---

## 1. Đánh giá Hiện trạng & 5 Khoảng trống Cần Giải quyết để Làm SaaS

| Thành phần | Hiện trạng trong code | Khoảng trống cần nâng cấp cho SaaS |
| :--- | :--- | :--- |
| **Phân tách người dùng (`Multi-Tenancy`)** | `SocialAccount` chưa có cột `ownerId`; ràng buộc `@@unique([platform, externalAccountId])` là toàn cục | Thêm `ownerId` trên `SocialAccount`, `SocialChannelGroup`, `PublishJob` để cô lập hoàn toàn dữ liệu giữa các khách hàng SaaS |
| **Cấu hình riêng từng kênh** | Chỉ lưu `displayName`, `externalAccountId`, `accessTokenEncrypted` | Lưu đầy đủ trong DB: `label`, `brandKitId`, `signatureFooter`, `defaultHashtags`, `preferredSlots` (khung giờ vàng), `maxPostsPerDay`, `healthStatus` |
| **Đa nền tảng & Mở rộng** | Mới có `FacebookPublisher` & `InstagramPublisher`; `TIKTOK` chưa có publisher | Chuẩn hóa `SocialPublisherRegistry` hỗ trợ thêm **`TELEGRAM`** (gửi album kênh miễn phí), **`WEBHOOK`** (bắn sang n8n/Make/Zapier/Zalo OA), và **`TIKTOK`** (Photo Mode API) |
| **Cấu hình App OAuth** | Đọc cứng `META_APP_ID` / `META_APP_SECRET` từ `.env` | Thêm bảng `SocialProviderApp` lưu cấu hình OAuth mã hóa trong DB (hỗ trợ cả **App dùng chung của nền tảng Pengu SaaS** lẫn **khách Enterprise tự gắn App riêng**) |
| **Vận hành nhiều kênh cùng lúc** | Đăng lẻ từng tài khoản, dùng chung 1 caption, xem log rời rạc từng truyện | Thêm **Nhóm kênh (`SocialChannelGroup`)**, **Caption riêng từng nền tảng**, **Đăng lệch giờ chống spam (`Staggered Scheduling`)**, **Test sức khỏe Token**, và **Bảng Lịch xuất bản tập trung** |

---

## 2. Thiết kế Database Schema (`apps/api/prisma/schema.prisma`)

### 2.1. Mở rộng Enum `SocialPlatform`
```prisma
enum SocialPlatform {
  FACEBOOK
  INSTAGRAM
  TIKTOK
  TELEGRAM
  WEBHOOK
}
```

### 2.2. Nâng cấp `SocialAccount` & Thêm 2 Bảng Mới (`SocialChannelGroup`, `SocialProviderApp`)

```prisma
model SocialChannelGroup {
  id               String   @id @default(uuid()) @db.Uuid
  ownerId          String   @default("default") @db.VarChar(100)
  name             String   @db.VarChar(120)       // VD: "Cụm Kênh Chữa Lành", "Khách hàng A"
  description      String?  @db.VarChar(300)
  brandKitId       String?  @db.Uuid               // Gắn mặc định với BrandKit
  staggerMinutes   Int      @default(0)            // Đăng lệch nhau X phút giữa các kênh trong nhóm
  isDefault        Boolean  @default(false)
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  accounts SocialAccount[]

  @@index([ownerId])
  @@map("social_channel_groups")
}

model SocialAccount {
  id                    String         @id @default(uuid()) @db.Uuid
  ownerId               String         @default("default") @db.VarChar(100)
  platform              SocialPlatform
  displayName           String         @db.VarChar(255)
  label                 String?        @db.VarChar(120)   // Tên gợi nhớ ngắn (VD: "Page Chính", "Page Phụ 2")
  externalAccountId     String         @db.VarChar(128)   // Page ID / IG ID / Telegram Chat ID / Webhook ID
  parentExternalId      String?        @db.VarChar(128)
  avatarUrl             String?        @db.Text
  accessTokenEncrypted  String         @db.Text           // AES-256-GCM (hoặc Bot Token / Webhook Secret)
  refreshTokenEncrypted String?        @db.Text
  tokenExpiresAt        DateTime?
  scopes                Json           @default("[]")

  // Cấu hình xuất bản riêng cho từng kênh lưu trong DB
  channelGroupId        String?        @db.Uuid
  brandKitId            String?        @db.Uuid
  signatureFooter       String?        @db.Text           // Chữ ký tự động nối cuối caption kênh này
  defaultHashtags       Json           @default("[]")     // Hashtag riêng của kênh
  preferredSlots        Json           @default("[]")     // VD: ["08:00", "12:00", "20:00"]
  timezone              String         @default("Asia/Ho_Chi_Minh") @db.VarChar(60)
  maxPostsPerDay        Int            @default(5)

  // Giám sát sức khỏe kết nối Token
  healthStatus          String         @default("HEALTHY") @db.VarChar(30) // HEALTHY | EXPIRING_SOON | EXPIRED | ERROR
  lastHealthCheckedAt   DateTime?
  lastHealthError       String?        @db.Text

  metadata              Json           @default("{}")     // Lưu webhookUrl, customHeaders, pageCategory...
  isActive              Boolean        @default(true)

  channelGroup       SocialChannelGroup? @relation(fields: [channelGroupId], references: [id], onDelete: SetNull)
  publishJobs        PublishJob[]
  facebookBrandKits  BrandKit[]          @relation("BrandKitFacebook")
  instagramBrandKits BrandKit[]          @relation("BrandKitInstagram")

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([ownerId, platform, externalAccountId])
  @@index([ownerId, platform, isActive])
  @@index([channelGroupId])
  @@map("social_accounts")
}

model SocialProviderApp {
  id                    String         @id @default(uuid()) @db.Uuid
  ownerId               String         @default("system") @db.VarChar(100) // "system" cho app SaaS chung, hoặc workspaceId cho Enterprise BYO-App
  platform              SocialPlatform
  appId                 String         @db.VarChar(150)
  appSecretEncrypted    String         @db.Text
  redirectUri           String?        @db.Text
  scopes                Json           @default("[]")
  isEnabled             Boolean        @default(true)
  createdAt             DateTime       @default(now())
  updatedAt             DateTime       @updatedAt

  @@unique([ownerId, platform])
  @@map("social_provider_apps")
}
```

### 2.3. Nâng cấp `PublishJob` (Hỗ trợ Multi-Tenant, DB Scheduler Bền vững & Hủy/Đổi lịch)
- Thêm `ownerId String @default("default") @db.VarChar(100)`
- Thêm `batchId String? @db.Uuid` (gom các job thuộc cùng 1 lần bấm đăng đa kênh)
- Thêm `retryCount Int @default(0)`
- Mở rộng `PublishJobStatus`: `SCHEDULED` (đang nằm chờ đến giờ trong DB Pengu) | `QUEUED` (đã đến giờ, vừa đẩy vào BullMQ) | `PUBLISHING` | `PUBLISHED` | `FAILED` | `CANCELLED`
- Thêm `@@index([ownerId, status, scheduledAt])` và `@@index([status, scheduledAt])` để Sweeper quét các bài đến giờ đăng chỉ mất `< 5ms`.

---

## 3. Kiến trúc Backend Mở rộng (`SocialPublisherRegistry`, Durable Scheduler & Multi-Tenant OAuth)

### 3.1. Chuẩn hóa Plugin Nhà xuất bản (`ISocialPublisher`) & Giới hạn Từng Nền tảng
Tách logic đăng bài thành bộ adapter đồng nhất, khai báo rõ **khả năng & giới hạn vật lý của từng nền tảng** để không bao giờ bị lỗi cắt cụt truyện hoặc sập API:

```typescript
export interface RenderedSlideMedia {
  pageNumber: number;
  storageKey: string;
  publicUrl: string | null; // Có thể null khi chạy localhost STORAGE_PROVIDER=local
}

export interface ISocialPublisher {
  readonly platform: SocialPlatform;
  readonly requiresPublicHttpsUrl: boolean; // true: FB/IG/TikTok | false: Telegram (upload buffer trực tiếp) & Webhook
  readonly maxImagesPerPost: number;        // IG: 10, Telegram: 10, FB: 30, TikTok: 35
  readonly maxCaptionLength: number;        // Telegram Media: 1024, IG: 2200, FB: 60000, TikTok: 4000

  publish(input: {
    externalAccountId: string;
    accessToken: string;
    caption: string;
    slides: RenderedSlideMedia[];
    scheduledAt?: Date | null;
    metadata?: Record<string, unknown>;
  }): Promise<{ remotePostId: string; remoteUrl?: string; nativeScheduled?: boolean }>;

  cancelRemoteSchedule?(input: {
    remotePostId: string;
    accessToken: string;
  }): Promise<void>;

  testConnection(input: {
    externalAccountId: string;
    accessToken: string;
    metadata?: Record<string, unknown>;
  }): Promise<{ ok: boolean; displayName?: string; expiresAt?: Date | null; error?: string }>;
}
```

**Xử lý 3 bẫy thực tế trên các Adapter:**
1. **`TelegramPublisher` chạy được ngay trên `localhost` không cần S3 công khai (`$0`):**
   - Không bị chặn bởi chốt kiểm tra `https://` của Facebook/IG! Nếu chưa có `S3_PUBLIC_BASE_URL`, `TelegramPublisher` đọc trực tiếp buffer ảnh qua `StorageService.readFileBuffer(storageKey)` và gửi `multipart/form-data` lên `sendMediaGroup`.
   - **Giới hạn Telegram:** Tối đa `10 ảnh/album` và caption đính kèm ảnh tối đa `1.024 ký tự`. Nếu bộ truyện có `> 10` slide → tự chia thành Phần 1 & Phần 2; nếu caption `> 1.024` ký tự → gửi album kèm câu Hook ngắn rồi tự gửi tin nhắn văn bản nối tiếp ngay bên dưới!
2. **`InstagramPublisher` chống cắt mất kết truyện & chống Timeout Worker:**
   - Instagram giới hạn cứng **10 ảnh/carousel**. Nếu bộ truyện có `11–16` khung, giao diện cảnh báo rõ trước khi đăng (cho phép chọn *Tự động tách Phần 1 & Phần 2* hoặc *Chỉ lấy 10 slide đầu*) thay vì âm thầm cắt cụt cái kết như hiện tại!
   - Upload các ảnh con (`is_carousel_item: true`) theo nhóm song song `3 ảnh/lượt` (thay vì tuần tự từng ảnh một) để giảm một nửa thời gian chờ, tránh đụng trần `lockDuration` của BullMQ.
3. **`FacebookPublisher` & `WebhookPublisher` & `TikTokPublisher`:**
   - `FacebookPublisher`: Bổ sung `testConnection` và `cancelRemoteSchedule` (`DELETE /{remotePostId}`).
   - `WebhookPublisher`: Ký HMAC-SHA256 vào header `X-Pengu-Signature` (`timestamp.payload`) để n8n / Make / Zapier / Zalo OA xác thực chống giả mạo.
   - `TikTokPublisher`: Chuẩn bị sẵn adapter TikTok Content Posting API (`PHOTO_MODE`).

### 3.2. Cơ chế Lập lịch Bền vững (`Pengu DB-First Scheduler`) — Sửa lỗi không hủy/đổi giờ được
- **Lỗ hổng ở code hiện tại:** Với Facebook hẹn giờ `>= 10 phút`, code hiện tại đẩy ảnh lên Meta ngay lập tức (`delayMs = 0`, `nativeScheduled: true`) rồi đánh dấu DB là `SCHEDULED`; còn với Instagram thì ngâm `delayMs` dài nhiều ngày trong Upstash Redis. Hệ quả là khi người dùng bấm **Đổi giờ đăng / Sửa caption / Hủy lịch**, bài trên Facebook vẫn tự đăng như cũ, còn bài trong Redis dễ mất nếu Redis bị flush!
- **Thiết kế chuẩn trong bản mới:**
  1. **Mặc định dùng `Pengu Unified DB Scheduler` cho mọi nền tảng:**
     - Nếu đăng ngay (`!scheduledAt` hoặc `<= 2 phút`): Chuyển thẳng `QUEUED` và đẩy vào BullMQ chạy luôn.
     - Nếu hẹn giờ tương lai (`> 2 phút`): Lưu bền vững trong PostgreSQL (`status = "SCHEDULED"`, `scheduledAt`) — **KHÔNG ngâm delayed job dài ngày trên Upstash Redis** (vừa tiết kiệm lệnh Redis, vừa không bao giờ mất lịch!).
     - Một tiến trình nhẹ **`PublishScheduleSweeper`** chạy mỗi `60 giây` quét `WHERE status = 'SCHEDULED' AND scheduledAt <= NOW()`, khóa nguyên tử sang `QUEUED` và đẩy vào BullMQ xuất bản đúng giờ!
     - Nhờ vậy, trước giờ đăng, khách hàng có thể **Đổi giờ, Sửa caption, hoặc Hủy lịch (`CANCELLED`) nhất quán 100%** trên cả Facebook, Instagram, Telegram, Webhook chỉ bằng 1 thao tác DB!
  2. *(Tùy chọn cho người dùng muốn xem bài trên Meta Business Suite: hỗ trợ cờ `useMetaNativeSchedule: true`; nếu hủy bài có `nativeScheduled === true && remotePostId`, hệ thống tự gọi `FacebookPublisher.cancelRemoteSchedule` xóa bài nháp trên Meta).*
  3. **Cô lập Queue theo môi trường & Tăng `lockDuration`:**
     - Đặt `lockDuration: 120_000` cho `SocialPublishProcessor` (đủ dư cho album 10 ảnh IG) và tách tên queue `social-publishing-prod` vs `social-publishing-local-<host>` để Render Production không bao giờ bốc mất job đăng thử ở máy Local.

### 3.3. Luồng OAuth Multi-Tenant An toàn & Chống Lộ Chéo Dữ liệu (IDOR Guard)
- **OAuth State có hạn sử dụng (`10 phút`):**
  - `state = base64url(json({ nonce, ownerId, exp: Date.now() + 600_000 })) + "." + hmacSha256` (ký bằng `SOCIAL_TOKEN_SECRET`, tách độc lập khỏi `META_APP_SECRET`). Từ chối mọi callback quá hạn `exp` để chống tấn công CSRF/Replay.
  - Chuỗi đọc cấu hình App: **`SocialProviderApp(ownerId)`** → **`SocialProviderApp("system")`** → **`.env` (`META_APP_ID`)**.
- **Chốt chặn chống truy cập chéo (`Multi-Tenant Ownership Check`):**
  - Mọi truy vấn `PATCH / DELETE / TEST` kênh, gán `channelGroupId`, `brandKitId`, hoặc truyền `accountIds[]` khi đăng bài đều bắt buộc lọc cứng `WHERE ownerId = currentOwnerId` — ngăn chặn tuyệt đối việc người dùng A truyền UUID kênh của người dùng B khi mở SaaS.
- **Giới hạn hạn mức bài/ngày (`Daily Channel Quota`):** Trước khi tạo `PublishJob`, kiểm tra số bài hôm nay của kênh so với `account.maxPostsPerDay` để bảo vệ kênh khỏi bị nền tảng đánh spam.

### 3.4. Đăng Đa Kênh Thông minh (`Multi-Channel Batch Publish`)
- Cho phép truyền vào `POST /api/v1/comics/:id/social-publish`:
  - `accountIds?: string[]` **hoặc** `channelGroupId?: string`
  - `captionsByPlatform?: Record<SocialPlatform, string>` (tự động dùng đúng Smart Caption của Facebook cho kênh FB, của Instagram cho kênh IG, của TikTok cho kênh TikTok!)
  - `staggerMinutes?: number` (VD: `30` phút → Kênh 1 đăng `19:00`, Kênh 2 đăng `19:30`, Kênh 3 đăng `20:00`)
  - `useNextPreferredSlot?: boolean` (tự động tính khung giờ vàng tiếp theo trong `account.preferredSlots` chưa có bài nào lên lịch!)

---

## 4. Danh mục REST API Endpoints

| Nhóm | Endpoint | Chức năng |
| :--- | :--- | :--- |
| **Kênh MXH** | `GET /api/v1/social/accounts` | Lấy danh sách kênh của `ownerId` (kèm nhóm kênh, trạng thái token, số bài hôm nay / `maxPostsPerDay`) |
| **Kênh MXH** | `POST /api/v1/social/accounts/manual` | Thêm kênh thủ công cho **Facebook, Instagram, Telegram Channel, hoặc Custom Webhook** |
| **Kênh MXH** | `PATCH /api/v1/social/accounts/:id` | Cập nhật cấu hình kênh (`label`, `channelGroupId`, `brandKitId`, `signatureFooter`, `defaultHashtags`, `preferredSlots`, `maxPostsPerDay`, `isActive`) |
| **Kênh MXH** | `POST /api/v1/social/accounts/:id/test` | Kiểm tra sống/chết của Token/Bot/Webhook ngay lập tức & cập nhật `healthStatus` |
| **Kênh MXH** | `DELETE /api/v1/social/accounts/:id` | Ngắt kết nối kênh |
| **Nhóm Kênh** | `GET / POST / PATCH / DELETE /api/v1/social/groups` | Quản lý cụm kênh (`SocialChannelGroup`) để đăng đồng loạt 1-click |
| **App OAuth** | `GET / PUT /api/v1/social/provider-apps` | Quản lý cấu hình Meta / TikTok OAuth App trong DB (mã hóa App Secret, bỏ phụ thuộc `.env`) |
| **Lịch Xuất bản** | `GET /api/v1/social/publish-jobs` | Bảng theo dõi tập trung mọi bài `SCHEDULED` / `PUBLISHED` / `FAILED` theo kênh & thời gian |
| **Lịch Xuất bản** | `PATCH /api/v1/social/publish-jobs/:jobId` | Đổi giờ hẹn đăng (`scheduledAt`), sửa caption, hoặc hủy lịch (`CANCELLED`) |
| **Xuất bản** | `POST /api/v1/comics/:id/social-publish` *(nâng cấp)* | Hỗ trợ `channelGroupId`, `captionsByPlatform`, `staggerMinutes`, `useNextPreferredSlot` |

---

## 5. Thiết kế Giao diện Frontend (Editorial Darkroom & Archival Print)

### 5.1. Nâng cấp `06 Hệ thống → Tab 04 Kênh Xuất bản` (`SocialAccountsPanel.tsx`)
Chia thành **3 khối rõ ràng, thuần chữ sắc nét**:
1. **Khối A — Danh sách Kênh đã lưu (Hỗ trợ nhiều kênh & Nhóm kênh):**
   - Lọc nhanh theo nền tảng (`Tất cả` | `FACEBOOK` | `INSTAGRAM` | `TELEGRAM` | `WEBHOOK` | `TIKTOK`) và theo **Nhóm kênh**.
   - Mỗi thẻ kênh hiển thị: Nền tảng, Tên hiển thị + Nhãn gợi nhớ, Trạng thái sức khỏe (`Sẵn sàng` / `Sắp hết hạn` / `Lỗi token`), Khung giờ vàng (`08:00 · 12:00 · 20:00`), Số bài hôm nay (`2/5`).
   - Thao tác trên từng kênh: Công tắc bật/tắt `sc-switch`, **`Kiểm tra kết nối`**, **`Cấu hình kênh`** (mở Drawer chỉnh `Brand Kit`, `Chữ ký cuối bài`, `Hashtag riêng`, `Khung giờ vàng`, `Giới hạn bài/ngày`), và **`Xóa`**.
   - Nút **`+ Thêm kênh mới`** (Drawer chọn 4 cách: *OAuth Meta 1-click*, *Token Facebook/IG thủ công*, *Telegram Channel*, *Custom Webhook n8n/Make*) + nút **`Quản lý Nhóm kênh`**.
2. **Khối B — Cấu hình App OAuth (Lưu trong DB):**
   - Khối thu gọn cho Admin/Enterprise nhập `META_APP_ID` + `META_APP_SECRET` (lưu mã hóa AES-256-GCM trong bảng `social_provider_apps`, không cần mở file `.env` sửa tay!).
3. **Khối C — Bảng Lịch & Nhật ký Xuất bản Tập trung (`PublishQueuePanel.tsx`):**
   - Xem toàn bộ bài đang `SCHEDULED`, `PUBLISHED`, `FAILED` trên tất cả các kênh, kèm nút **`Hủy hẹn giờ`** và **`Thử lại`** 1 click.

### 5.2. Nâng cấp Panel Đăng bài trong `04 Xưởng Truyện` & `07 Agent`
- Cho phép chọn nhanh **1 Nhóm kênh** (tự tick toàn bộ kênh trong nhóm) hoặc chọn từng kênh lẻ.
- Hỗ trợ chế độ **`Tự chọn khung giờ vàng tiếp theo`** hoặc **`Đăng lệch giờ (+15p / +30p giữa các kênh)`**.
- Tích hợp thẳng vào tool `schedule_social_publish` của **`07 Agent`**: Agent đọc `channelGroupId` hoặc `BrandKit` để tự phân bổ đúng caption cho từng nền tảng và tự hẹn vào khung giờ vàng!

---

## 6. Lộ trình Triển khai 4 Phase

| Phase | Phạm vi công việc | Kết quả đạt được | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Database Migration & Multi-Tenant Models** | Cập nhật `schema.prisma` (`SocialChannelGroup`, `SocialProviderApp`, mở rộng `SocialAccount`, `SocialPlatform`, `PublishJob`), chạy migration lên Supabase | Đầy đủ cấu trúc DB multi-tenant cho nhiều kênh & cấu hình riêng từng kênh | ~1 giờ |
| **Phase 2: Backend Publisher Registry, Telegram/Webhook & Channel CRUD** | Xây `SocialPublisherRegistry`, thêm `TelegramPublisher` + `WebhookPublisher`, nâng cấp `SocialAccountsService` (CRUD nhóm kênh, test token, DB OAuth App, `ownerId` trong OAuth state) & `SocialPublishService` (multi-caption, stagger, preferred slots, maxPostsPerDay, central queue API) | Đăng đồng loạt lên nhiều Page FB/IG + Telegram + Webhook; test token & chống spam theo từng kênh | ~2.5 giờ |
| **Phase 3: Frontend Quản trị Đa kênh & Lịch Xuất bản Tập trung** | Nâng cấp `SocialAccountsPanel.tsx` (thêm kênh đa nền tảng, Drawer cấu hình từng kênh, quản lý Nhóm kênh, cài OAuth App trong DB, `PublishQueuePanel.tsx`), nâng cấp `ComicAutoPublishPanel.tsx` & đồng bộ `07 Agent` | Giao diện quản lý nhiều kênh & lịch đăng chuyên nghiệp chuẩn SaaS | ~2.5 giờ |
| **Phase 4: Unit Tests & Nghiệm thu** | Viết unit test cho Multi-Tenant isolation, `TelegramPublisher`, `WebhookPublisher`, Staggered Scheduling, `maxPostsPerDay` guard & Token Health check; `typecheck:api`, `typecheck:web`, cập nhật `manual-test-guide.md` | 100% tests pass, 0 lỗi TypeScript, sẵn sàng mở rộng Auth Workspace cho SaaS | ~1 giờ |

---

## 7. Tiêu chí Nghiệm thu (Definition of Done)

- [ ] Lưu được **nhiều kênh thuộc nhiều nền tảng** (`FACEBOOK`, `INSTAGRAM`, `TELEGRAM`, `WEBHOOK`, `TIKTOK`) trong Database, cô lập theo `ownerId`.
- [ ] Mỗi kênh cấu hình riêng được **Nhóm kênh, Brand Kit, Chữ ký cuối bài, Hashtag riêng, Khung giờ vàng, Giới hạn bài/ngày** và có nút **Kiểm tra kết nối (Test Connection)**.
- [ ] Cấu hình Meta OAuth App có thể lưu mã hóa ngay trong Database (`SocialProviderApp`), không bắt buộc sửa `.env`.
- [ ] Đăng 1 bộ truyện lên nhiều kênh cùng lúc hỗ trợ **caption riêng từng nền tảng**, **đăng lệch giờ chống spam**, và quản lý/hủy/thử lại tại **Bảng Lịch Xuất bản Tập trung**.
- [ ] `07 Agent` tự động dùng được cấu hình đa kênh & khung giờ vàng mới.
