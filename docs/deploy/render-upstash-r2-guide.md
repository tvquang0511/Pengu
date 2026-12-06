# Hướng Dẫn Deploy Miễn Phí (Vercel + Render Free + Upstash + Supabase + Cloudflare R2)

Tài liệu này ghi chú chi tiết **cách tối ưu số lệnh Redis (Upstash Free)** và **checklist deploy** cho toàn bộ hệ thống StoryCanvas AI.

---

## 1. Ghi chú điều chỉnh tối ưu số lệnh Redis (Upstash Free — 500.000 lệnh/tháng)

Backend có **4 BullMQ Worker** (`comic-generation`, `story-adaptation`, `story-scoring`, `image-generation`). Với cấu hình mặc định của BullMQ, khi chạy 24/7 ở trạng thái rảnh, 4 worker sẽ ping Redis liên tục và dễ đốt hết 500k lệnh/tháng chỉ sau ~10 ngày.

Toàn bộ cấu hình tiết kiệm lệnh đã được gom về **1 file duy nhất**:
`apps/api/src/queue/bullmq.config.ts`

### Các tham số đã điều chỉnh & cách thay đổi sau này

| Biến môi trường | Mặc định BullMQ | Mặc định mới của StoryCanvas | Tác dụng & ghi chú |
|---|---|---|---|
| `REDIS_URL` | *(chưa hỗ trợ)* | Đọc tự động (`rediss://...` tự bật `tls: {}`, `enableReadyCheck: false`, `maxRetriesPerRequest: null`) | Bắt buộc cho **Upstash**. Nếu bỏ trống, backend tự fallback về `REDIS_HOST` + `REDIS_PORT` (Docker local). |
| `BULLMQ_DRAIN_DELAY_SEC` | `5` giây | **`30` giây** | Thời gian worker nghỉ giữa các lần kiểm tra khi hàng đợi rỗng → **giảm ~6× số lệnh polling**. Job mới đẩy vào vẫn được nhận ngay lập tức qua blocking `BZPOPMIN`. |
| `BULLMQ_STALLED_INTERVAL_MS` | `30000` (30 giây) | **`300000` (5 phút)** | Tần suất quét job bị treo (stalled) → **giảm 10× số lệnh quét nền**. |
| `lockDuration` | `30000` (30 giây) | **`60000` (60 giây)** | Giảm số lần gia hạn lock khi job AI/vẽ ảnh chạy lâu. |
| `BULLMQ_CONCURRENCY` | `1` | **`1`** | Chạy tuần tự từng job/queue để không tràn **512MB RAM** của Render Free khi Sharp render ảnh. |

> **Khi nào cần chỉnh lại?**
> - Nếu vẫn thấy biểu đồ Upstash tăng nhanh: tăng `BULLMQ_DRAIN_DELAY_SEC=60` và `BULLMQ_STALLED_INTERVAL_MS=600000` trực tiếp trong mục Environment của Render (không cần sửa code).
> - Nếu sau này chuyển sang **VPS tự cài Redis** (không giới hạn lệnh): có thể hạ lại `BULLMQ_DRAIN_DELAY_SEC=5`, `BULLMQ_STALLED_INTERVAL_MS=30000`, `BULLMQ_CONCURRENCY=2`.

---

## 2. Cấu hình Render Free + Cronjob giữ sống 24/7

### 2.1. Tạo Web Service trên Render
- **Runtime:** Docker
- **Dockerfile Path:** `apps/api/Dockerfile`
- **Docker Build Context Directory:** `.` *(thư mục gốc repo)*
- **Instance Type:** Free (512MB RAM, 750 giờ/tháng — chạy 1 service duy nhất 24/7 tốn 744 giờ/tháng)
- **Playwright / Chromium:** Đã chuyển `playwright` sang `devDependencies` và đặt `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` trong Dockerfile → image gọn nhẹ, không tải Chromium.

### 2.2. Cài Cronjob giữ Render không bị ngủ (15 phút idle)
Dùng **cron-job.org** (miễn phí) hoặc **UptimeRobot**:
- **URL bắt buộc (có `/api/v1`):**
  `https://<ten-app-render>.onrender.com/api/v1/health`
- **Tần suất:** Mỗi **10 phút** (hoặc 14 phút).
- **Lý do dùng `/api/v1/health` (KHÔNG dùng `/api/v1/health/details`):**
  - `/api/v1/health` chỉ chạy `SELECT 1` vào Supabase PostgreSQL (giữ cả Render lẫn Supabase Free không bị ngủ), **tốn 0 lệnh Redis Upstash**.
  - `/api/v1/health/details` có gọi Redis, nên chỉ dùng khi mở trang `06 Hệ thống`.

---

## 3. Checklist biến môi trường Production

### Backend (`apps/api` trên Render)
```env
NODE_ENV=production
PORT=4000

# 1. Supabase PostgreSQL (dùng Transaction/Session Pooler URL)
DATABASE_URL=postgresql://postgres.<ref>:<pass>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres

# 2. Upstash Redis (nhớ giữ rediss:// để tự bật TLS)
REDIS_URL=rediss://default:<password>@<endpoint>.upstash.io:6379
BULLMQ_DRAIN_DELAY_SEC=30
BULLMQ_STALLED_INTERVAL_MS=300000
BULLMQ_CONCURRENCY=1

# 3. Cloudflare R2 (Public HTTPS URL cho Instagram/TikTok)
STORAGE_PROVIDER=s3
S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=storycanvas-assets
S3_ACCESS_KEY_ID=<r2-access-key>
S3_SECRET_ACCESS_KEY=<r2-secret-key>
S3_PUBLIC_BASE_URL=https://assets.tenmiencuaban.com
S3_FORCE_PATH_STYLE=true

# 4. AI Providers
GEMINI_API_KEY=<key>
CLOUDFLARE_ACCOUNT_ID=<id>
CLOUDFLARE_API_TOKEN=<token>
```

### Frontend (`apps/web` trên Vercel)
- **Root Directory:** `apps/web`
- **Environment Variable:**
  ```env
  NEXT_PUBLIC_API_URL=https://<ten-app-render>.onrender.com/api/v1
  ```

### Lưu ý khi chạy Database Migration lần đầu lên Supabase
Chạy từ máy local (trỏ tạm `DATABASE_URL` sang Supabase) hoặc trong Render Shell:
```bash
pnpm --filter @storycanvas/api exec prisma migrate deploy
```
