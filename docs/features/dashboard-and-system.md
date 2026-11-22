# Tính Năng Hệ Thống, Giám Sát & Giao Diện Studio Dashboard

[← Features](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Thanh Giám Sát Trạng Thái Thời Gian Thực (Dashboard Header)

Ngay khi mở Studio Dashboard (`http://localhost:3000`), hệ thống tự động kiểm tra và hiển thị 2 chỉ báo quan trọng:

1. **API & Database Health Badge (`GET /api/v1/health`):**
   * Thực thi truy vấn `SELECT 1` trên PostgreSQL.
   * Hiển thị `API: ok (DB: up)` (màu xanh) khi kết nối bình thường hoặc `degraded` (màu vàng) khi mất kết nối DB.
2. **LLM Provider Status Badge (`GET /api/v1/stories/ai-status`):**
   * Kiểm tra biến môi trường `GEMINI_API_KEY` và `OPENAI_API_KEY` trên Backend.
   * Hiển thị `Gemini API Ready`, `OpenAI API Ready`, hoặc `Fallback Mode (Chưa gắn API key)`.

---

## 2. Cơ Chế Tự Động Cập Nhật (Auto-Polling UI)

Người dùng không cần F5 trình duyệt khi AI đang chạy nền:
* **Polling Chuyển thể kịch bản (`Story Adaptation`):** Khi `adaptationStatus` là `QUEUED` hoặc `RUNNING`, giao diện tự gọi `GET /api/v1/stories/:id` mỗi `1.5 giây` cho đến khi `COMPLETED` hoặc `FAILED`.
* **Polling Workflow Tạo Comic (`Comic / Storyboard`):** Khi `activeWorkflow.status` chưa kết thúc, giao diện tự gọi `GET /api/v1/workflows/:id` mỗi `1.5 giây`; khi `COMPLETED`, tự tải danh sách panels mới vào **Storyboard Editor**.
* **Polling Sinh Ảnh Panels (`Image Generation`):** Khi đang vẽ ảnh hàng loạt hoặc `Regenerate`, giao diện tự gọi `GET /api/v1/comics/:id` mỗi `2 giây` để hiển thị dần từng ảnh panel vừa hoàn thành.

---

## 3. Quản Lý Phong Cách Vẽ (`ArtStyle`) & Khởi Tạo Mặc Định

* **`PrismaService.ensureDefaultArtStyle()`:** Khi Backend khởi động (hoặc khi gọi `GET /api/v1/art-styles`), hệ thống tự động seed phong cách mặc định **`Nét vẽ tay đời thường (Default)`** (`slug: hand-drawn-daily-comic`) nếu chưa tồn tại trong PostgreSQL.
* Phong cách này đã cấu hình sẵn `basePrompt` (*Simple hand-drawn 2D webcomic illustration, minimalist expressive characters, clean ink outlines, soft warm pastel colors, no text, no speech bubbles*) và `negativePrompt` phù hợp với định hướng comic đời thường.

---

## 4. Công Cụ Hỗ Trợ Phát Triển & Vận Hành

* **Swagger API Documentation:** Truy cập `http://localhost:4000/api/docs` để xem schema và test trực tiếp mọi REST endpoint.
* **Bảo mật & Validation toàn cục (`main.ts`):**
  * `Helmet` bảo vệ HTTP headers.
  * `CORS` cấu hình cho phép giao diện Next.js gọi API.
  * Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) chặn dữ liệu sai định dạng ngay từ cửa ngõ API.
* **Prisma Studio (`pnpm db:studio`):** Giao diện trực quan xem/sửa dữ liệu trực tiếp trên 10 bảng PostgreSQL tại `http://localhost:5555`.
