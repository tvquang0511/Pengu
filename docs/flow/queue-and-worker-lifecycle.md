# Queue & Background Worker Lifecycle (BullMQ + Redis)

[← Flow](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Danh Sách 4 Hàng Đợi (`QueueModule`)

| Tên Queue | Producer Service | Worker Processor | Mục đích |
| :--- | :--- | :--- | :--- |
| **`story-scoring`** | `StoryScoringQueueService` | `StoryScoringProcessor` | Chấm điểm AI (0–100) cho các bài viết thu thập từ RSS/URL |
| **`story-adaptation`** | `StoryAdaptationQueueService` | `StoryAdaptationProcessor` | Phân tích câu chuyện gốc → Kịch bản + Trích xuất Nhân vật |
| **`comic-generation`** | `ComicQueueService` | `ComicGenerationProcessor` | Chia kịch bản thành 4–24 panels + Tạo `ComicVersion` + Gán `PanelCharacter` |
| **`image-generation`** | `ImageQueueService` | `ImageGenerationProcessor` | Tạo `CharacterReference` Sheet và sinh ảnh độc lập từng `Panel` |

---

## 2. Cấu Hình Kết Nối & Độ Tin Cậy

* **Native ESM Compatibility (`ioredis`):** `QueueModule` khởi tạo trực tiếp `new Redis({ host, port, maxRetriesPerRequest: null })` truyền cho `BullModule.forRoot(...)` để tương thích với **BullMQ v6** trong môi trường `"type": "module"`.
* **Retry Policy:** Mọi job được cấu hình `attempts: 3` với `backoff: { type: "exponential", delay: 2000 }` (2s → 4s → 8s).
* **Database as Source of Truth:** Trạng thái nghiệp vụ luôn được đồng bộ vào PostgreSQL (`WorkflowRun`, `GenerationJob`, `Story.metadata`), không phụ thuộc duy nhất vào trạng thái tạm trong Redis.
* **Rollback khi Enqueue lỗi:** Nếu bước đẩy job vào Redis thất bại sau khi commit DB, `ComicsService` / `StoriesService` chủ động cập nhật trạng thái bản ghi sang `FAILED` kèm thông báo lỗi cụ thể.
