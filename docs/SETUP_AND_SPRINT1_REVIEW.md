# StoryCanvas AI — Hướng Dẫn Chạy Local & Nghiệm Thu Sprint 1 (SC-012)

Tài liệu này tổng hợp hướng dẫn khởi chạy dự án trên Windows 11 / PowerShell và danh sách kiểm tra nghiệm thu (**Definition of Done**) của **Sprint 1**.

---

## 1. Hướng dẫn khởi chạy nhanh (Quick Start)

### Bước 1: Khởi động PostgreSQL 17 & Redis 7.4 (Docker)
Đảm bảo **Docker Desktop** đang chạy, sau đó mở PowerShell tại thư mục gốc `D:\projects\StoryCanvas`:

```powershell
pnpm infra:up
docker compose ps
```

### Bước 2: Chạy Migration & Sinh Prisma Client
```powershell
pnpm db:generate
pnpm db:migrate
```
*(Nếu database đã được khởi tạo hoặc muốn áp dụng migration sẵn có trong `apps/api/prisma/migrations/20261121000000_init`, lệnh sẽ đồng bộ toàn bộ 10 bảng vào PostgreSQL).*

### Bước 3: Chạy Backend API (Port `4000`) & Frontend Web (Port `3000`)
Mở 2 cửa sổ terminal PowerShell:

**Terminal 1 — NestJS Backend & BullMQ Worker:**
```powershell
pnpm dev:api
```
* REST API Prefix: `http://localhost:4000/api/v1`
* Health Check: `http://localhost:4000/api/v1/health`
* Swagger UI Docs: `http://localhost:4000/api/docs`

**Terminal 2 — Next.js Studio Dashboard:**
```powershell
pnpm dev:web
```
* Dashboard UI: `http://localhost:3000`

---

## 2. Danh sách API Endpoints (Sprint 1 Contract)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Kiểm tra trạng thái API và kết nối PostgreSQL |
| `GET` | `/api/v1/art-styles` | Lấy danh sách phong cách vẽ (tự động seed `hand-drawn-daily-comic` mặc định) |
| `POST` | `/api/v1/stories` | Tạo câu chuyện mới (`StoryStatus = DRAFT`) |
| `GET` | `/api/v1/stories` | Lấy danh sách câu chuyện |
| `GET` | `/api/v1/stories/:id` | Xem chi tiết câu chuyện kèm danh sách Comic |
| `POST` | `/api/v1/comics` | Khởi tạo Comic + `WorkflowRun`, đẩy job vào Redis BullMQ, trả về **HTTP 202 Accepted** |
| `GET` | `/api/v1/comics` | Lấy danh sách Comic kèm trạng thái Workflow mới nhất |
| `GET` | `/api/v1/comics/:id` | Xem chi tiết Comic, `ComicVersion` và danh sách `Panel` |
| `GET` | `/api/v1/workflows/:id` | Truy vấn trạng thái xử lý của `WorkflowRun` (`PENDING` → `RUNNING` → `COMPLETED` / `FAILED`) |

---

## 3. Nghiệm thu Sprint 1 (Definition of Done Checklist)

### SC-001 đến SC-003 — Infrastructure & Monorepo
- [x] Node.js (`v26.13.1`) và pnpm (`10.34.9`) hoạt động ổn định.
- [x] Monorepo workspaces (`apps/web`, `apps/api`, `packages/contracts`) cài đặt và liên kết thành công.
- [x] `docker-compose.yml` cấu hình PostgreSQL 17 (`storycanvas-postgres`) và Redis 7.4 (`storycanvas-redis`) với healthcheck và persistent volumes.

### SC-004 đến SC-006 — Database, Shared Contracts & Backend Foundation
- [x] Prisma 7 (`apps/api/prisma/schema.prisma` & `prisma.config.ts`) định nghĩa đầy đủ 10 bảng: `Story`, `ArtStyle`, `Character`, `CharacterReference`, `Comic`, `ComicVersion`, `Panel`, `PanelCharacter`, `Asset`, `WorkflowRun`, `GenerationJob`.
- [x] `prisma validate` và `prisma generate` sinh Prisma Client tại `apps/api/src/generated/prisma`.
- [x] Migration khởi tạo `20261121000000_init` đã được tạo và lưu trong Git.
- [x] Shared contracts (`@storycanvas/contracts`) chia sẻ Enums, Zod schemas và DTOs cho cả Web và API.
- [x] NestJS cấu hình Global `ValidationPipe`, `Helmet`, `CORS`, Swagger (`/api/docs`) và `/api/v1/health`.

### SC-007 đến SC-008 — Queue, Workflow & Core CRUD API
- [x] `QueueModule` và `ComicQueueService` kết nối BullMQ (`comic-generation` queue) với retry 3 lần + exponential backoff.
- [x] `ComicGenerationProcessor` nhận job nền, cập nhật `WorkflowRun` (`RUNNING` → `COMPLETED`), khởi tạo `ComicVersion` v1 cùng các khung `Panel` mẫu, và xử lý lỗi idempotent.
- [x] `POST /api/v1/comics` thực thi transaction tạo `Comic` + `WorkflowRun`, đẩy job vào queue và đánh dấu `FAILED` nếu enqueue gặp sự cố.

### SC-009 đến SC-012 — Frontend Dashboard & Integration Testing
- [x] Giao diện Studio Dashboard (`apps/web/src/app/page.tsx`) cho phép nhập Story, chọn ArtStyle & số lượng Panel, kích hoạt tạo Comic và tự động polling trạng thái `WorkflowRun`.
- [x] Hiển thị danh sách Story, danh sách Comic và xem trước các khung Storyboard (`Panel`) vừa được Worker khởi tạo.
- [x] Integration tests (`apps/api/src/modules/comics/comics.integration.spec.ts`) kiểm thử trọn vẹn luồng tạo Story → tạo Comic (`202 Accepted`) → Worker xử lý → kiểm tra trạng thái Workflow và kịch bản lỗi Redis.
