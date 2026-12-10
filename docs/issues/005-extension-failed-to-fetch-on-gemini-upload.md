# Issue #005 — Chrome Extension báo `Failed to fetch` trên Gemini (không tự gửi prompt tiếp & không đẩy được ảnh chat)

- **Trạng thái:** Đã sửa (`Fixed` — commit `a22affd`)
- **Mức độ:** Cao (chặn luồng vẽ tự động nhiều khung và nút `Đẩy ảnh chat` từ Gemini lên Storage)
- **Phạm vi ảnh hưởng:** `apps/api` (`PanelUploadService`), `apps/web` (`ExternalAiBridgePanel`), `tools/web-ai-assistant-extension` (`manifest.json`, `background.js`)

---

## 1. Hiện tượng người dùng gặp phải

1. Trên tab **Gemini**, sau khi Gemini sinh xong ảnh cho khung hiện tại, Chrome Extension **không tự động upload ảnh về Pengu** và **không chuyển sang gửi prompt cho khung tiếp theo**.
2. Khi bấm nút **Đẩy ảnh chat** thủ công trên bảng nổi Pengu, khung trạng thái trả lỗi **`Failed to fetch`**.

---

## 2. Nguyên nhân gốc rễ (Root Cause)

```mermaid
flowchart TD
    A["Người dùng bấm Đẩy sang Gemini Extension trên pengu.io.vn"] --> B["Backend gọi getVersionExtensionJob()"]
    B --> C["PanelUploadService hardcode http://localhost:PORT/api/v1 (Render PORT=10000)"]
    C --> D["ExternalAiBridgePanel gửi nguyên apiBaseUrl sai sang Extension"]
    D --> E["Extension background.js fetch() tới http://localhost:10000/api/v1/..."]
    E --> F["Trình duyệt trả lỗi Failed to fetch -> dừng vòng lặp tự gửi prompt tiếp"]
```

Có **2 lỗi kết hợp**:

| # | Vị trí code | Logic cũ bị lỗi | Hậu quả |
|---|---|---|---|
| **1** | `apps/api/src/modules/images/panel-upload.service.ts` (`getVersionExtensionJob`) & `apps/web/src/features/comics/components/ExternalAiBridgePanel.tsx` | Backend hardcode `apiBaseUrl = http://localhost:${PORT}/api/v1` (trên Render là `http://localhost:10000/api/v1`), và Frontend không ghi đè bằng `API_BASE_URL` thực tế (`NEXT_PUBLIC_API_URL`). | Khi chạy từ `pengu.io.vn` (hoặc local chưa bật đúng cổng), `background.js` gọi `POST /panels/:id/upload-asset` vào địa chỉ không tồn tại → `Failed to fetch`. |
| **2** | `tools/web-ai-assistant-extension/manifest.json` & `background.js` | `host_permissions` chỉ cấp `*.googleusercontent.com`, thiếu `*.google.com` và `*.gstatic.com`; thông báo lỗi trong `background.js` chỉ in `Failed to fetch` mà không in kèm URL bị lỗi. | Nếu Gemini phục vụ ảnh từ `lh3.google.com` / `gstatic.com` sẽ bị chặn quyền tải ảnh, và người dùng/dev khó chẩn đoán là lỗi tải ảnh hay lỗi upload API. |

---

## 3. Giải pháp đã triển khai

1. **Dùng đúng `apiBaseUrl` ở cả Local và Production:**
   - `apps/api/src/modules/images/panel-upload.service.ts`: Ưu tiên `PUBLIC_API_URL` / `RENDER_EXTERNAL_URL` trước khi fallback sang `http://localhost:${apiPort}/api/v1`.
   - `apps/web/src/features/comics/components/ExternalAiBridgePanel.tsx`: Luôn ghi đè `apiBaseUrl` (và `styleReferenceUrl`) bằng `API_BASE_URL` thực tế của frontend trước khi gửi `STORYCANVAS_EXTENSION_JOB`.
2. **Bổ sung `host_permissions` & chi tiết lỗi URL trong Extension (v1.2.3):**
   - `tools/web-ai-assistant-extension/manifest.json`: Thêm `https://*.google.com/*` và `https://*.gstatic.com/*`.
   - `tools/web-ai-assistant-extension/background.js`: Kèm URL cụ thể vào thông báo lỗi (`Upload lỗi (...)` / `Tải ảnh lỗi (...)`).
   - Đóng gói lại `apps/web/public/downloads/pengu-web-ai-extension.zip`.

---

## 4. Cách xác minh sau khi sửa

1. Vào `chrome://extensions` → bấm **Reload (↻)** cho **Pengu Web AI Assistant** (phiên bản **1.2.3**).
2. `F5` lại cả tab **Pengu** và tab **Gemini**.
3. Bấm lại **Đẩy sang Gemini Extension** trên Pengu, sau đó bấm **Đẩy ảnh chat** hoặc **Bắt đầu vẽ** trên Gemini → xác nhận ảnh đẩy thành công lên Storage và Extension tự chạy tiếp khung sau.
