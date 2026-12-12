# Issue #003 — Kho truyện hiển thị nhầm phiên bản nháp chưa vẽ đè lên phiên bản đã Render & thiếu chức năng xóa Version

- **Trạng thái:** Đã sửa (`Fixed`, commit `18d5868`)
- **Mức độ:** Trung bình — Cao (gây nhầm lẫn quản lý tiến độ trong Thư viện Comic & không tải được ZIP nhanh)
- **Phạm vi ảnh hưởng:** `apps/api` (`ComicsService`, `ComicVersionsService`, `ComicsController`) và `apps/web` (`comics/page.tsx`, `ComicWorkspaceContext.tsx`)

---

## 1. Hiện tượng người dùng gặp phải

1. Ví dụ bộ truyện đã hoàn thiện và render xong ở **`v1`**, sau đó người dùng tạo thêm **`v2`** (mới có kịch bản, chưa vẽ ảnh / chưa render).
2. Khi quay ra **Thư viện Comic (`/comics`)**, thẻ bộ truyện lại hiện **`Chưa có ảnh xem trước`**, nút **Tải nhanh gói ZIP** bị khóa mờ — nhìn lướt qua tưởng bộ truyện này chưa từng render.
3. Trong trang chi tiết Comic, người dùng cũng **không có cách nào xóa** các phiên bản thử nghiệm/dư thừa (`v2`, `v3`...) và dropdown phiên bản không phân biệt rõ bản nào đã render, bản nào chưa vẽ.

---

## 2. Nguyên nhân gốc rễ (Root Cause)

```mermaid
flowchart TD
    A["ComicsService.findAll()"] --> B["versions: { orderBy: versionNumber desc, take: 1 }"]
    B --> C["API chỉ trả về DUY NHẤT v2 (bản mới nhất chưa vẽ)"]
    C --> D["Thư viện Comic đọc versions[0] -> 0 ảnh, 0 render"]
    D --> E["Ẩn mất v1 đã render xong & khóa nút Tải nhanh ZIP"]
```

| # | Vị trí code | Logic cũ bị lỗi | Hậu quả |
|---|---|---|---|
| **1** | `apps/api/src/modules/comics/comics.service.ts` | `findAll()` đặt `take: 1` khi query `versions` theo `versionNumber: "desc"`. | Frontend không hề biết các version trước (`v1`) đã có ảnh hay đã render. |
| **2** | `apps/web/src/app/comics/page.tsx` | `summarizeComic()` chỉ lấy `comic.versions[0]` làm nguồn ảnh đại diện, đếm tiến độ và gắn vào nút tải ZIP. | Chỉ cần tạo thêm bản nháp mới là ngoài thư viện mất ảnh preview và mất nút tải ZIP. |
| **3** | `apps/web/src/features/comics/context/ComicWorkspaceContext.tsx` & `comics.controller.ts` | Chưa có endpoint `DELETE /comics/:id/versions/:versionId`; mở Comic luôn chọn cứng `versions[0]`. | Không thể dọn dẹp version dư thừa; mở truyện lên phải tự chuyển tay về `v1`. |

---

## 3. Giải pháp đã triển khai (Smart Rendered-Version + Xóa Version)

1. **Trả về đủ danh sách Version gọn nhẹ trong `findAll()`** (`apps/api/src/modules/comics/comics.service.ts`):
   - Bỏ `take: 1` trong `versions` của `findAll()` (chỉ select các trường nhẹ `id`, `versionNumber`, `totalPanels`, `panels.assets` đã chọn).
2. **Hiển thị thông minh ngoài Thư viện Comic — Smart Rendered-Version** (`apps/web/src/app/comics/page.tsx`):
   - `summarizeComic()` quét tất cả các version (từ mới nhất → cũ nhất) và tự chọn bản hiển thị theo **thứ tự ưu tiên**:
     1. **Ưu tiên 1:** Phiên bản mới nhất **đã render** (`COMIC_PAGE > 0`).
     2. **Ưu tiên 2:** Phiên bản mới nhất **đã có ảnh vẽ** (`PANEL_IMAGE > 0`).
     3. **Ưu tiên 3:** Phiên bản mới nhất dạng nháp (`versions[0]`).
   - Hiển thị rõ trên khung ảnh (`v1 · 10/10 RENDERED`), gắn tag **`Hiển thị v1 · 2 bản`** khi truyện có nhiều phiên bản, và gắn nút **Tải nhanh gói ZIP ↓** trỏ đúng vào `displayVersionId` đã render.
3. **Quản lý & Xóa Version trong Xưởng Comic** (`comic-versions.service.ts`, `comics.controller.ts`, `ComicWorkspaceContext.tsx`):
   - Thêm API `DELETE /api/v1/comics/:id/versions/:versionId` (chặn xóa nếu bộ truyện chỉ còn 1 version duy nhất).
   - Dropdown phiên bản tự hiện rõ trạng thái từng bản: `v1 (10 khung · đã render)`, `v2 (10 khung · chưa vẽ)`.
   - Mặc định tự chọn phiên bản ưu tiên (`pickPreferredVersionId`) khi mở Comic, kèm nút **`Xóa vX`** có hộp thoại xác nhận ngay cạnh dropdown.

---

## 4. Cách kiểm chứng lại
- Tạo thử `v2` nháp trên một bộ truyện đã render `v1`:
  - Ngoài **Thư viện Comic (`/comics`)** vẫn hiển thị ảnh bìa `v1`, nhãn `Hiển thị v1 · 2 bản` và vẫn bấm **Tải nhanh gói ZIP ↓** được ngay.
  - Vào trong bộ truyện: dropdown hiện `v1 (... · đã render)` và `v2 (... · chưa vẽ)`; có thể chuyển sang `v2` và bấm **`Xóa v2`** để dọn gọn.
