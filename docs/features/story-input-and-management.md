# Nhập Câu Chuyện Thủ Công & Quản Lý Story (User Input)

[← Features](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Tổng Quan Nghiệp Vụ

Bên cạnh nguồn bài viết tự động từ **Content Intelligence**, người dùng có thể **tự nhập hoặc dán trực tiếp câu chuyện** (tâm sự, truyện ngắn, kỷ niệm đời thường, kịch bản thô) ngay trên Studio Dashboard. Cả hai nguồn đều lưu về cùng bảng `Story` và đi chung một dây chuyền sản xuất Comic phía sau.

```mermaid
flowchart LR
    U["Người dùng nhập tay<br/>(Tiêu đề, Nội dung, URL)"] --> VAL["Validation<br/>(Zod + class-validator)"]
    CI["Content Intelligence<br/>(RSS / Batch URLs)"] --> VAL
    VAL --> DB[("Bảng Story<br/>(status = DRAFT)")]
    DB --> LIST["Danh sách Câu Chuyện<br/>(Chọn để Chuyển thể / Tạo Comic)"]
```

---

## 2. Chi Tiết Tính Năng Trên Giao Diện (`apps/web/src/app/page.tsx`)

### 2.1. Form "1. Nhập Câu Chuyện Mới (Story Input)"
* **Tiêu đề câu chuyện (`title` — Bắt buộc):** Chuỗi từ `1` đến `500` ký tự.
* **Nội dung câu chuyện (`originalText` — Bắt buộc):** Văn bản thô không giới hạn độ dài (hỗ trợ tiếng Việt có dấu, nhiều đoạn văn).
* **Nguồn URL (`sourceUrl` — Tùy chọn):** Đường dẫn tham chiếu bài gốc nếu người dùng copy từ mạng (kiểm tra định dạng URL hợp lệ nếu có nhập).
* **Nút "Lưu Câu Chuyện":** Gửi `POST /api/v1/stories`, tự động chọn câu chuyện vừa tạo làm `selectedStoryId` và mở ngay khu vực **2. Story Adaptation Engine** để người dùng có thể bấm **AI Chuyển Thể Kịch Bản** ngay lập tức.

### 2.2. Danh Sách Câu Chuyện ("Danh Sách Câu Chuyện")
* Hiển thị toàn bộ câu chuyện trong hệ thống sắp xếp mới nhất lên đầu (`createdAt DESC`).
* Mỗi thẻ hiển thị:
  * **Tiêu đề** và **Badge trạng thái** (`DRAFT` / `READY` / `ARCHIVED`).
  * **Đoạn trích 2 dòng** từ `originalText`.
* **Click chọn câu chuyện:** Tải đầy đủ chi tiết câu chuyện (`GET /api/v1/stories/:id`), đồng bộ toàn bộ dữ liệu kịch bản, nhịp cảm xúc và danh sách nhân vật sang mục **2 (Story Adaptation Editor)** và chọn sẵn ở mục **3 (Tạo Comic)**.

---

## 3. API & Validation Contract

| Method & Endpoint | Input Body | Output |
| :--- | :--- | :--- |
| `POST /api/v1/stories` | `{ title: string, originalText: string, sourceUrl?: string, sourceTitle?: string, language?: "vi" }` | `201 Created` (Bản ghi `Story` mới với `status = "DRAFT"`) |
| `GET /api/v1/stories` | — | Danh sách `Story` kèm `characters` và tóm tắt `comics` |
| `GET /api/v1/stories/:id` | `id` (UUID) | Chi tiết `Story`, `characters` (kèm `references`), `comics` (kèm `artStyle`, `workflows`) |
