# Storyboard Engine — Phân Cảnh & Quản Lý Phiên Bản

[← Features](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Mục Tiêu Nghiệp Vụ

Chuyển kịch bản đã duyệt (`StoryStatus = READY`) thành bảng phân cảnh chi tiết từ **4 đến 24 panels** (hỗ trợ tối đa 30 panels), gắn nhân vật vào từng khung, quản lý nhiều phiên bản (`ComicVersion`) và cho phép con người tinh chỉnh lời thoại tiếng Việt trước khi vẽ tranh.

---

## 2. Dữ Liệu Chi Tiết Của Một Panel

| Trường dữ liệu | Kiểu | Mô tả & Quy tắc |
| :--- | :--- | :--- |
| `panelNumber` | `Int` | Số thứ tự khung tranh (`1..N`), unique trong cùng `ComicVersion`. |
| `sceneDescription` | `Text` | Mô tả bối cảnh & bố cục hình ảnh (tuyệt đối không chứa chữ viết). |
| `actionDescription` | `Text` | Hành động cụ thể của nhân vật trong khung. |
| `expressionDescription` | `Text` | Biểu cảm khuôn mặt (ngạc nhiên, thở dài, mỉm cười...). |
| `cameraAngle` | `String` | `WIDE_SHOT`, `MEDIUM_SHOT`, `CLOSE_UP`, `OVER_SHOULDER`, `TOP_DOWN`. |
| `background` | `Text` | Bối cảnh nền tối giản (phòng ngủ, quán cà phê...). |
| `narration` | `Text?` | Lời dẫn trong hộp chữ nhật (tối đa 260 ký tự). |
| `dialogue` | `Json` | Mảng tối đa 4 bong bóng thoại: `{ speaker, text (<= 120-220 ký tự), position }`. |
| `characters` | `PanelCharacter[]` | Danh sách nhân vật tham gia khung tranh (tự động khớp tên với bảng `Character`). |

---

## 3. Quản Lý Phiên Bản (`ComicVersion`) & Editor

* **Non-destructive Versioning:** Gọi `POST /api/v1/comics/:id/versions` luôn tạo một `ComicVersion` mới (`versionNumber = max + 1`) mà **không ghi đè** các phiên bản trước đó.
* **Chỉnh sửa trực tiếp (`PUT /api/v1/comics/:id/versions/:versionId/panels`):** Thêm/xóa panel, đổi góc máy, thêm/xóa bong bóng thoại, chọn vị trí bong bóng (`top-left`, `top-right`, `bottom-left`, `bottom-right`), có bộ đếm ký tự tránh tràn khung.
* **Chốt duyệt (`POST /api/v1/comics/:id/versions/:versionId/approve`):** Đánh dấu toàn bộ panel trong version là `PanelStatus = APPROVED` (**Human Checkpoint #3**).
