# Pengu Agent — Vận hành, API & Xử lý Sự cố

---

## 1. Cấu hình Biến Môi trường Liên quan

| Biến `.env` | Mặc định | Ghi chú |
| :--- | :--- | :--- |
| `REDIS_URL` *(hoặc `REDIS_HOST`/`PORT`)* | — | Bắt buộc cho BullMQ Worker điều phối Agent |
| `AGENT_QUEUE_NAMESPACE` | tự động theo `NODE_ENV` + `hostname` | Tùy chọn đặt tên namespace riêng cho máy dev |
| `AI_DAILY_BUDGET_USD` | `5.0` | Trần chi phí AI tối đa mỗi ngày (bảo vệ quota) |
| `API_PUBLIC_URL` | `http://localhost:4000/api/v1` | URL gửi sang Chrome Extension để upload ảnh về Backend |

**Cấu hình định tuyến AI theo công đoạn (`06 Hệ thống → Định tuyến AI`):**
- Hỗ trợ 4 tầng mềm: `Ghi đè riêng của phiên chạy` → `Cài đặt theo công đoạn (AiTaskRoute)` → `Key cá nhân mặc định` → `Key hệ thống (.env)`.
- Khi provider chính gặp lỗi ở 1 chặng, có thể đổi ngay provider khác trên thẻ lỗi ở `07 Agent` để chạy tiếp đúng chặng đó.

---

## 2. Danh mục REST & SSE Endpoints (`/api/v1/agent`)

| Nhóm | Endpoint | Chức năng |
| :--- | :--- | :--- |
| **Khởi tạo & Theo dõi** | `POST /agent/runs` | Tạo phiên chạy Agent mới |
| | `GET /agent/runs` | Danh sách lịch sử các phiên chạy |
| | `GET /agent/runs/:id/workspace` | Dữ liệu đầy đủ cho giao diện 2 cột (steps, `activeTask`, `failedAtStage`, `extensionPresence`, panels, slides, captions) |
| **Điều khiển & Hội thoại** | `POST /agent/runs/:id/message` | Gửi chỉ đạo sửa tự do (kích hoạt `REVISION_LOOP` 5 công cụ) |
| | `PATCH /agent/runs/:id/panels/:panelId` | Sửa nhanh lời dẫn / mô tả cảnh trực tiếp trên cột phải |
| | `POST /agent/runs/:id/approve` | Duyệt hoặc từ chối Checkpoint (`STORYBOARD`, `ARTWORK_EXTENSION`, `PUBLISH`) |
| | `POST /agent/runs/:id/resume` | Chạy tiếp phiên (hỗ trợ truyền `routingOverrides` để đổi API Provider) |
| | `POST /agent/runs/:id/cancel` | Hủy phiên đang chạy |
| **Chrome Extension** | `GET /agent/extension/status` | Kiểm tra Extension `ONLINE` / `OFFLINE` |
| | `GET /agent/extension/stream` | Kênh SSE đẩy gói vẽ tức thì sang Extension |
| | `GET /agent/extension/pending-job` | Pull fallback (30s) cho MV3 Service Worker |
| | `POST /agent/runs/:id/dispatch-extension` | Bắn lại gói các khung còn thiếu ảnh sang Extension |
| **Lịch tự động** | `GET/POST/PATCH/DELETE /agent/schedules` | Quản lý lịch chạy Agent định kỳ theo Cron |

---

## 3. Quy trình Vận hành với Chrome Extension (`$0` Gemini Web)

1. Mở `chrome://extensions/` → đảm bảo **Pengu Web AI Assistant** đang bật (bản `1.3.2` trở lên).
2. Mở sẵn 1 tab `https://gemini.google.com/` đã đăng nhập tài khoản Google.
3. Trong **`07 Agent`**, chọn nguồn vẽ **`Đợi đẩy ảnh Gemini Web ($0)`** → kiểm tra đèn báo **`CHROME EXTENSION: ĐÃ KẾT NỐI`**.
4. Khi Agent tới chặng `05 Vẽ minh họa`:
   - Tab Gemini tự mở, nạp đúng các khung còn thiếu, đếm ngược 3 giây và tự vẽ + tải từng ảnh về Pengu.
   - Giao diện `07 Agent` tự cập nhật ảnh mới mỗi 3 giây (`1/8 → 8/8`).
   - Nếu Gemini bỏ sót 1 khung (VD: `7/8`), bấm nút **`Gửi vẽ nốt 1 khung thiếu sang Extension`** ngay trên thẻ chờ.
   - Khi đủ `N/N` ảnh, Backend tự đánh thức Agent sang chặng `06 Chế bản slide` → `07 Soạn lời dẫn`.

---

## 4. Bảng Xử lý Sự cố Thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý nhanh |
| :--- | :--- | :--- |
| Đèn Extension báo `OFFLINE` | Chrome chưa mở hoặc Service Worker ngủ sau khi reload | Vào `chrome://extensions/` bấm **Reload (↻)** cho Extension và F5 lại tab Gemini |
| Extension không tự chạy sau khi vừa cập nhật code | Tab Gemini mở trước lúc reload vẫn giữ script cũ | Bắt buộc **F5 tab Gemini** sau mỗi lần bấm Reload Extension |
| Chặng bị dừng do `Timeout` / `HTTP 429` | Provider AI chính quá tải hoặc hết hạn mức phút | Ngay trên thẻ báo lỗi của `07 Agent`, chọn Provider dự phòng (VD: `Google Gemini`) và bấm **`Đổi API & Chạy tiếp chặng này`** |
| Local không thấy log chạy Agent | Kiểm tra xem `REDIS_URL` có kết nối ổn định không | Mỗi máy Local dùng queue riêng `agent-orchestrator-local-<host>`, không bị Render cướp job; kiểm tra terminal API có log `Nest application successfully started` |
