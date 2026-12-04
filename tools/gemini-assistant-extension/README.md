# StoryCanvas Gemini Assistant — Chrome Extension (Manifest V3)

Trợ lý chạy ngay trên **trình duyệt Chrome thật hàng ngày của bạn** (nơi bạn đã đăng nhập sẵn **Gemini Pro**), giúp:
- Nhận trọn bộ kịch bản từng khung từ StoryCanvas trong 1 click.
- Tự điền prompt từng khung (kèm mô tả chi tiết từng khung, nghỉ tự nhiên `6–10 giây` chống spam).
- Tự lấy ảnh vừa vẽ đẩy thẳng về `POST http://localhost:4000/api/v1/panels/:id/upload-asset` → **lưu thẳng vào MinIO** mà không cần tải tay từng ảnh!

## Cách cài đặt vào Chrome (30 giây)

1. Mở Chrome thật của bạn, gõ vào thanh địa chỉ: **`chrome://extensions`**
2. Bật công tắc **`Developer mode`** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm **`Load unpacked`** (Tải tiện ích đã giải nén) → chọn thư mục:
   `d:\projects\story-canvas\tools\gemini-assistant-extension`

## Cách sử dụng

1. Vào StoryCanvas (`http://localhost:3000/comics/[id]/artwork`) → bấm **`🚀 Đẩy sang Gemini Extension`**.
2. Chrome tự chuyển sang tab `https://gemini.google.com/app` và mở bảng nổi **StoryCanvas Gemini Assistant** ở góc dưới bên phải.
3. *(Tuỳ chọn)* Đính kèm thêm 1 ảnh mẫu nét vẽ vào ô chat mới trên Gemini nếu muốn khóa chặt style.
4. Bấm **`▶ Bắt đầu vẽ`** → Extension tự chạy lần lượt Panel #1 → #N và tự lưu từng ảnh vào MinIO. Có thể bấm **`⏸ Tạm dừng`** hoặc **`↻ 1 khung`** bất kỳ lúc nào!
