# Issue #004 — Render lại bộ truyện nhưng Thư viện Comic vẫn hiện ảnh bìa cũ bị lỗi

- **Trạng thái:** Đã sửa (`Fixed`)
- **Mức độ:** Cao (ảnh bìa ngoài Kho truyện bị kẹt ở bản render đầu tiên dù đã sửa và render lại)
- **Phạm vi ảnh hưởng:** `apps/api` (`ComicsService.findAll`, `ComicRendererService.renderComicVersion`)

---

## 1. Hiện tượng người dùng gặp phải

1. Người dùng render bộ truyện lần 1 → ra ảnh bị lỗi (ví dụ bị thừa khoảng trắng kép ở Issue #002).
2. Sau khi sửa và bấm **Render Comic PNG** lần 2 → trong trang **`03 Render & Soi slide`** đã hiện ảnh mới đẹp.
3. Tuy nhiên khi quay ra **Thư viện Comic (`/comics`)**, ảnh bìa của bộ truyện vẫn hiển thị **ảnh cũ bị lỗi của lần render đầu tiên**.

---

## 2. Nguyên nhân gốc rễ (Root Cause)

```mermaid
flowchart TD
    A["Render lần 1"] --> B["Tạo COMIC_PAGE #1 (isSelected: true)"]
    B --> C["Render lần 2"]
    C --> D["Tạo COMIC_PAGE #2 (isSelected: true) — KHÔNG tắt isSelected ở #1"]
    D --> E["ComicsService.findAll() query assets KHÔNG có orderBy createdAt desc"]
    E --> F["PostgreSQL trả bản ghi #1 (cũ nhất) đứng đầu mảng"]
    F --> G["Kho truyện dùng assets.find() -> luôn dính ảnh lỗi #1"]
```

Có **2 lỗi kết hợp**:

| # | Vị trí code | Logic cũ bị lỗi | Hậu quả |
|---|---|---|---|
| **1** | `apps/api/src/modules/renderer/comic-renderer.service.ts` (`renderComicVersion`) | Mỗi lần render chỉ `prisma.asset.create({ isSelected: true })` mà **không tắt `isSelected: false`** cho các `COMIC_PAGE` cũ của version đó. | Sau nhiều lần render, cùng một panel có nhiều `COMIC_PAGE` cùng mang cờ `isSelected: true`. |
| **2** | `apps/api/src/modules/comics/comics.service.ts` (`findAll`) | Query `assets: { where: { isSelected: true } }` nhưng **thiếu `orderBy: { createdAt: "desc" }`** (trong khi `findOne()` thì có). | PostgreSQL trả về bản ghi cũ nhất trước → `assets.find((a) => a.type === "COMIC_PAGE")` ở Thư viện Comic luôn lấy trúng ảnh bìa của lần render đầu tiên. |

---

## 3. Giải pháp đã triển khai

1. **Sắp xếp `assets` mới nhất lên đầu trong `ComicsService.findAll()`** (`apps/api/src/modules/comics/comics.service.ts`):
   - Bổ sung `orderBy: { createdAt: "desc" }` cho `assets` trong `findAll()`.
   - **Tác dụng ngay lập tức:** Các bộ truyện **đã lỡ render lại trước đó** sẽ tự động hiện đúng ảnh bìa mới nhất ngay khi load lại Kho truyện mà không cần render lại thêm lần nữa.
2. **Tự động tắt `isSelected` của các trang `COMIC_PAGE` cũ trước khi render mới** (`apps/api/src/modules/renderer/comic-renderer.service.ts`):
   - Trước vòng lặp tạo trang mới trong `renderComicVersion()`, chạy `prisma.asset.updateMany({ where: { panelId: { in: versionPanelIds }, type: "COMIC_PAGE", isSelected: true }, data: { isSelected: false } })`.
   - Đảm bảo mỗi lần render mới chỉ có đúng bộ trang mới nhất mang cờ `isSelected: true`.
