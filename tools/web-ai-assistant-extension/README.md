# StoryCanvas Web AI Assistant (Chrome Extension — MV3)

Trợ lý bán tự động vẽ từng khung truyện tranh trên **Google Gemini Pro** và **ChatGPT** ngay trong trình duyệt Chrome thật của bạn, rồi tự động đẩy ảnh thành phẩm về StoryCanvas / MinIO Storage.

## Provider đang hỗ trợ
- **Google Gemini** (`https://gemini.google.com/*`)
- **ChatGPT** (`https://chatgpt.com/*`)

## Cài đặt nhanh (1 lần duy nhất)
1. Mở Chrome và truy cập `chrome://extensions`.
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục:
   `tools/web-ai-assistant-extension`

## Cách sử dụng
1. Trong StoryCanvas (`http://localhost:3000`) → mở bước **02 Vẽ tranh** → chọn **Gemini Pro** hoặc **ChatGPT** rồi bấm **Đẩy sang Extension**.
2. Extension sẽ tự mở/chuyển sang tab AI tương ứng và hiển thị bảng điều khiển nổi ở góc dưới phải (giao diện Darkroom).
3. Mở một cuộc chat mới (có thể đính kèm 1 ảnh Style Reference nếu muốn) rồi bấm **Bắt đầu vẽ**.
4. Extension tự điền prompt từng khung (nghỉ tự nhiên 6–10 giây giữa các khung), tự bắt ảnh khi vẽ xong và lưu thẳng về StoryCanvas.
