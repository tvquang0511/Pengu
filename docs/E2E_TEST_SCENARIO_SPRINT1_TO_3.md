# Kịch Bản Chạy Test Toàn Diện Luồng Hiện Tại (Sprint 1 → Sprint 3)

Tài liệu này hướng dẫn bạn kiểm thử trọn vẹn luồng nghiệp vụ hiện có của **StoryCanvas AI**:
`Nhập truyện → AI Chuyển thể kịch bản (Gemini) → Duyệt kịch bản → AI Chia Storyboard (10–20 Panels) → Chỉnh sửa & Versioning → Chốt Storyboard`.

---

## Phần A: Chạy Bộ Test Tự Động (Automated Integration Tests)

Mở PowerShell tại `D:\projects\StoryCanvas`:

```powershell
# 1. Build shared contracts & backend API
pnpm run build:api

# 2. Chạy toàn bộ unit + integration tests (Sprint 1, 2, 3)
pnpm --filter @storycanvas/api test

# 3. Build kiểm tra TypeScript Frontend Next.js
pnpm run build:web
```

**Kết quả kỳ vọng:** `Test Files 4 passed (4)`, `Tests 7 passed (7)` và `next build` thành công không lỗi.

---

## Phần B: Kịch Bản Test End-to-End Trên Trình Duyệt (Manual QA)

### 0. Chuẩn bị môi trường
1. Đảm bảo Docker Desktop đang chạy và bật hạ tầng:
   ```powershell
   pnpm infra:up
   ```
2. Chạy Backend (`port 4000`) và Frontend (`port 3000`) ở 2 terminal:
   ```powershell
   pnpm dev:api
   pnpm dev:web
   ```
3. Mở `http://localhost:3000`, kiểm tra góc trên bên phải hiện:
   * `LLM: Gemini API Ready`
   * `API: ok (DB: up)`

---

### Bước 1: Tạo Câu Chuyện Gốc (Sprint 1)
Tại mục **1. Nhập Câu Chuyện Mới**, nhập câu chuyện mẫu sau:

* **Tiêu đề:** `Chiếc báo thức phản chủ sáng thứ Hai`
* **Nội dung:**
  > Tối Chủ nhật, Minh đặt hẳn 5 cái báo thức từ 6h00 đến 6h30 với quyết tâm sáng mai dậy sớm chạy bộ rồi ăn sáng thư thả. 6h00 chuông reo, Minh tắt cái đầu tiên tự nhủ "chợp mắt 5 phút thôi". 6h15 chuông reo tiếp, Minh vơ tay tắt luôn cả 4 cái còn lại. Mở mắt ra thấy nắng rọi thẳng vào mặt, đồng hồ chỉ 8h45 trong khi 9h00 họp giao ban đầu tuần. Minh bật dậy như lò xo, vớ đại cái áo sơ mi mặc ngược cổ rồi lao ra cửa không kịp mang tất. Đến công ty lúc 9h02, cả phòng nhìn chằm chằm vào cái cổ áo ngược của Minh khiến cậu chỉ muốn độn thổ.
* Bấm **Lưu Câu Chuyện**.

✅ **Kỳ vọng:** Hiện thông báo lưu thành công, câu chuyện xuất hiện ở danh sách bên dưới với trạng thái `DRAFT`.

---

### Bước 2: AI Chuyển Thể Kịch Bản & Trích Xuất Nhân Vật (Sprint 2)
Tại mục **2. Story Adaptation Engine**:
1. Giữ dropdown ở `Auto (Ưu tiên Gemini)`, chỉnh **Số Panel gợi ý** thành `10`.
2. Bấm **AI Chuyển Thể Kịch Bản**.
3. Chờ 3–10 giây (tự cập nhật từ `QUEUED` → `RUNNING` → `COMPLETED`).

✅ **Kỳ vọng:**
* Dòng trạng thái hiện `Provider: gemini/gemini-2.5-flash`.
* Các trường **Opening Hook**, **Summary**, **Core Conflict**, **Ending** và **Emotional Beats** được điền bằng tiếng Việt mạch lạc.
* Cột **Nhân vật trích xuất** bên trái xuất hiện nhân vật (VD: *Minh*, *Đồng nghiệp*) kèm mô tả tóc & trang phục.

---

### Bước 3: Con Người Chỉnh Sửa & Duyệt Kịch Bản (Checkpoint #2)
1. Sửa nhẹ nội dung ô **Opening Hook** (VD thêm `"Deadline họp đầu tuần và 5 chiếc báo thức..."`).
2. Bấm **Lưu Chỉnh Sửa** → F5 lại trang → chọn lại truyện vừa sửa để xác nhận dữ liệu vẫn được giữ nguyên từ PostgreSQL.
3. Bấm **Duyệt Kịch Bản (READY)**.

✅ **Kỳ vọng:** Badge trạng thái câu chuyện chuyển từ `DRAFT` sang **`READY`** (màu xanh).

---

### Bước 4: Tạo Comic & AI Chia Storyboard 10 Panels (Sprint 3)
Tại mục **3. Tạo Comic & Sinh Storyboard AI**:
1. Chọn câu chuyện `Chiếc báo thức phản chủ sáng thứ Hai (READY)`.
2. Kéo thanh trượt **Target Panels** về **`10 panels`** (hoặc `12 panels`).
3. Bấm **Tạo Comic & Sinh Storyboard AI**.
4. Theo dõi hộp `Workflow Status` chuyển từ `PENDING` → `RUNNING` → **`COMPLETED`**.

✅ **Kỳ vọng:**
* Mục **4. Storyboard Editor** tự động mở ra với **10 thẻ Panel** (`Panel #1` → `Panel #10`).
* Mỗi panel có đủ: `Góc máy` (`WIDE_SHOT`, `CLOSE_UP`...), `Bối cảnh`, `Mô tả cảnh vẽ`, `Lời dẫn`, `Bong bóng thoại` tiếng Việt, và badge nhân vật (`Minh`) được gắn tự động.

---

### Bước 5: Chỉnh Sửa Storyboard, Tạo Version v2 & Chốt Duyệt (Checkpoint #3)
1. Ở **Panel #1**, thử bấm **+ Thêm thoại**, nhập câu thoại tiếng Việt ngắn (kiểm tra bộ đếm ký tự `.../120`), đổi góc máy sang `CLOSE_UP`.
2. Bấm **Lưu Storyboard** → xác nhận dữ liệu được lưu.
3. Bấm **+ Tạo Version Mới (AI)** ở góc trên Storyboard Editor:
   * Chờ workflow chạy xong → dropdown chuyển sang **`Version v2`** trong khi **`Version v1`** vẫn được giữ nguyên (chuyển qua lại giữa v1 và v2 để kiểm tra).
4. Bấm **Chốt Storyboard (Approve Panels)**.

✅ **Kỳ vọng:** Tất cả panel trong phiên bản đang chọn chuyển badge từ `PENDING` sang **`APPROVED`** (màu xanh).

---

### Bước 6: Kiểm tra dữ liệu thực tế trong Database (Tùy chọn)
Chạy `pnpm db:studio` và mở `http://localhost:5555` để kiểm tra dữ liệu thực tế đã lưu vào các bảng:
* `stories` (`status = READY`, `metadata.adaptation`)
* `characters` (nhân vật gắn với `storyId`)
* `comics` & `comic_versions` (`v1`, `v2`)
* `panels` & `panel_characters` (`status = APPROVED`)
