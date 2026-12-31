# Kế hoạch Dọn dẹp Hàng loạt, Bộ lọc Thông minh & Đổi tên `04 Xưởng Truyện`

> **Mục tiêu:** Ngăn chặn tình trạng phình to dữ liệu (PostgreSQL + ảnh PNG trên Supabase Storage/S3) khi hệ thống săn truyện tự động & Pengu Agent vận hành liên tục hàng ngày. Bổ sung hệ thống **Bộ lọc chuyên dụng cho dọn dẹp**, **Xóa/Lưu trữ hàng loạt an toàn có Dry-Run Preview**, và đổi tên đồng bộ **`04 Xưởng Comic` → `04 Xưởng Truyện`** trên toàn giao diện.

---

## 1. Đổi tên Đồng bộ: `04 Xưởng Comic` → `04 Xưởng Truyện`

Cập nhật nhất quán thuật ngữ tiếng Việt tự nhiên trên toàn ứng dụng:
- **`TopNav.tsx`:** `04 Xưởng Comic` → **`04 Xưởng Truyện`** (giữ nguyên URL `/comics` để không gãy bookmark/link cũ).
- **Trang `/comics` & `/comics/[id]`:** Tiêu đề chính, Eyebrow label, breadcrumb (`← Thư viện Truyện`), và các nút liên kết nhanh tại `02 Săn truyện`, `03 Kho truyện`, `07 Agent` (`Mở Xưởng Comic →` đổi thành **`Mở Xưởng Truyện →`**).

---

## 2. Nguyên tắc An toàn Khi Dọn dẹp Hàng loạt (4 Chốt chặn Chống Xóa Nhầm)

1. **Dry-Run Preview Bắt buộc:** Trước khi xóa theo bộ lọc hoặc xóa nhiều mục, API trả về bản xem trước chính xác:
   - *Số mục sẽ xóa* · *Số mục được tự động giữ lại (bảo vệ)* · *Ước tính số file ảnh & MB dung lượng Storage sẽ giải phóng*.
2. **Tự động Bảo vệ Dữ liệu Quan trọng (Mặc định luôn bật):**
   - Không xóa các ứng viên đang được gắn cờ **Đã lưu (`isBookmarked = true`)**.
   - Không xóa các `Story` đang có `Comic` liên kết *(trừ khi người dùng chủ động tích chọn `Xóa luôn cả bộ truyện & ảnh trong Xưởng`)*.
   - Không xóa các bộ truyện đang có lệnh **`PublishJob` ở trạng thái `SCHEDULED` / `PUBLISHING`** (đang chờ hẹn giờ đăng Facebook/Instagram).
3. **Giải phóng Ảnh thật trên Storage (Không để ảnh mồ côi):**
   - Khi xóa bất kỳ `Comic` hoặc `ComicVersion` nào, backend gom toàn bộ `storageKey` của `PANEL_IMAGE`, `COMIC_PAGE`, `COMIC_EXPORT` và gọi `StorageService.deleteObject(...)` dọn sạch trên Supabase S3 / MinIO, trả về `freedAssetsCount` và `freedBytes`.
4. **Hành động 2 Cấp (`Lưu trữ` vs `Xóa vĩnh viễn`):**
   - Với `03 Kho truyện`, hỗ trợ cả **Lưu trữ (`ARCHIVED`)** để ẩn khỏi màn hình làm việc nhưng vẫn giữ lịch sử, và **Xóa vĩnh viễn** để giải phóng DB.

---

## 3. Thiết kế Bộ lọc & Dọn dẹp Chi tiết cho 3 Khu vực

### 3.1. Khu vực 1: `02 Săn truyện` (`/collector` — Hộp duyệt & Trend Radar)

Đây là nơi phình to nhanh nhất (hàng trăm bài RSS/Reddit/YouTube/Apify mỗi tuần).

#### Bộ lọc hỗ trợ Dọn dẹp (thêm vào thanh `Lọc thêm` & Preset nhanh)
- **Preset Dọn dẹp nhanh (1-click lọc ngay đối tượng rác):**
  - `Điểm thấp (< 50đ)` — gom toàn bộ bài tin tức/PR không hợp làm truyện (VD: điểm 15–35đ).
  - `Đã loại (REJECTED)` — gom các bài đã bấm `X` để dọn sạch khỏi DB.
  - `Quá hạn > 14 ngày` — các bài `PENDING` đã cũ quá 2 tuần không duyệt.
  - `Bài quá ngắn (< 300 chữ)` — các bài chỉ có tiêu đề/sapo cụt không đủ dựng truyện.
  - `Chưa chấm điểm` — để chọn chấm điểm hàng loạt hoặc xóa bớt.
- **Bộ lọc chi tiết:**
  - `Nguồn thu thập` (dropdown theo tên nguồn RSS/Reddit/YouTube/Apify — cực tiện khi muốn xóa sạch toàn bộ bài đến từ 1 nguồn bị rác).
  - `Khoảng điểm` (`maxScore`, `minScore`), `Ngôn ngữ` (`VI` / `EN`), `Trạng thái Comic` (`Chưa tạo truyện` / `Đã có truyện`).

#### Công cụ Dọn dẹp Hàng loạt
1. **Thanh Bulk Action (khi tích checkbox):**
   - `Chọn tất cả trang này (25 bài)` + nút **`Chọn tất cả N bài khớp bộ lọc hiện tại`**!
   - Nút: `Duyệt`, `Loại`, `Chấm lại AI`, **`Xóa vĩnh viễn (N)`**.
2. **Nút `Dọn rác nhanh` (Mở Drawer Dry-Run):**
   - Cho phép tích chọn 1 hoặc nhiều quy tắc dọn nhanh:
     - `[x] Toàn bộ bài Đã loại (REJECTED)`
     - `[x] Bài Chờ duyệt điểm < 50đ (trừ bài đã Lưu)`
     - `[ ] Bài Chờ duyệt cũ hơn 14 ngày`
     - `[ ] Bài ngắn dưới 300 ký tự`
   - Hiện ngay số lượng thực tế sẽ bị xóa → bấm **`Xác nhận dọn sạch`** xử lý xong trong 1 giây.
3. **Trend Radar (`ViralTrendBrief`):**
   - Thêm bộ lọc `Trạng thái` (`NEW` / `USED` / `ARCHIVED`), `Cũ > 14 ngày`, và nút **`Dọn Trend đã dùng / lưu trữ`** hàng loạt.

---

### 3.2. Khu vực 2: `03 Kho truyện` (`/stories`)

#### Bộ lọc mới (Thanh Filter gọn kiểu Editorial)
- **Tìm kiếm:** Theo tiêu đề / tóm tắt.
- **Trạng thái:** `Tất cả` | `Bản nháp (DRAFT)` | `Sẵn sàng (READY)` | `Đã lưu trữ (ARCHIVED)`.
- **Liên kết Xưởng Truyện:** `Tất cả` | `Chưa đưa vào Xưởng (0 bộ)` | `Đã có trong Xưởng`.
- **Ngôn ngữ & Thời gian:** `VI` / `EN` · `Cũ > 14 ngày` / `Cũ > 30 ngày`.

#### Công cụ Dọn dẹp Hàng loạt
- Thêm cột checkbox ở từng thẻ/dòng truyện + nút `Chọn tất cả đang hiển thị`.
- Thanh hành động nổi khi có mục được chọn:
  - **`Lưu trữ (Archive)`** (chuyển sang `ARCHIVED` để giữ sạch danh sách chính).
  - **`Khôi phục`** (khi đang xem tab `Đã lưu trữ`).
  - **`Xóa vĩnh viễn`**:
    - Tự động kiểm tra truyện nào đang gắn với bộ truyện trong `04 Xưởng Truyện`:
    - Mặc định bỏ qua các truyện đang có Xưởng và báo rõ *"Đã xóa 12 truyện · Giữ lại 2 truyện đang có bộ vẽ trong Xưởng"*.
    - Có checkbox phụ **`Xóa kèm bộ truyện & ảnh liên quan trong Xưởng`** (kèm xác nhận) nếu muốn dọn triệt để.

---

### 3.3. Khu vực 3: `04 Xưởng Truyện` (`/comics`)

Đây là nơi chiếm dung lượng **Storage (PNG `1080×1350` & `PANEL_IMAGE`)** lớn nhất!

#### Bộ lọc mới (Mở rộng API `GET /api/v1/comics/library`)
- **Trạng thái:** `Tất cả` | `Nháp (DRAFT)` | `Lỗi (FAILED)` | `Cần duyệt (NEEDS_REVIEW)` | `Đã duyệt (APPROVED)`.
- **Tiến độ sản xuất (Cực hữu ích để tìm truyện bỏ dở / test):**
  - `Chưa có ảnh nào` (các bộ sinh thử Storyboard rồi bỏ đó)
  - `Đang vẽ dở (thiếu ảnh)`
  - `Chưa Render Slide`
  - `Đã Render (sẵn sàng đăng)`
  - `Đã đăng MXH`
- **Hướng kể chuyện (`Direction`)** & **Phong cách (`ArtStyle`)**.
- **Độ tuổi:** `Mọi thời điểm` | `Cũ > 7 ngày` | `Cũ > 30 ngày`.

#### Công cụ Dọn dẹp Hàng loạt
- Thêm chế độ **Chọn nhiều (`Chọn để dọn`)** hoặc checkbox tinh gọn ở góc thẻ truyện trong thư viện `/comics`.
- Nút **`Dọn nhanh bản nháp / test`** (mở Drawer Dry-Run):
  - `[x] Các bộ ở trạng thái Lỗi (FAILED)`
  - `[x] Bản nháp (DRAFT) chưa có ảnh nào & cũ > 3 ngày`
  - `[ ] Bản nháp (DRAFT) cũ > 14 ngày chưa duyệt`
- Khi xóa hàng loạt `Comics`:
  - Tự động **bỏ qua các bộ đang có lịch hẹn đăng (`SCHEDULED`)**.
  - Xóa DB (`Comic` → cascade `ComicVersion` → `Panel` → `Asset` → `WorkflowRun`) **đồng thời xóa toàn bộ file ảnh tương ứng trên Storage**.
  - Hiển thị thông báo rõ: **`Đã xóa 9 bộ truyện · Giải phóng 64 file ảnh (28.4 MB trên Storage)`**.

---

## 4. Thiết kế REST API Backend Cần Bổ sung

| Module | Endpoint Mới / Nâng cấp | Chức năng |
| :--- | :--- | :--- |
| **Discovery** | `GET /api/v1/discovery/candidates` *(nâng cấp query)* | Thêm `maxScore`, `olderThanDays`, `maxChars`, `hasComic`, `unscoredOnly` |
| **Discovery** | `POST /api/v1/discovery/candidates/purge` | Dọn hàng loạt theo bộ lọc (`dryRun: true/false`, tự bảo vệ `isBookmarked` & truyện đã có Comic) |
| **Discovery (Apify)** | `POST /api/v1/discovery/trends/bulk-delete` | Xóa hàng loạt `ViralTrendBrief` theo `ids[]` hoặc theo trạng thái (`USED`/`ARCHIVED`/`olderThanDays`) |
| **Stories** | `GET /api/v1/stories` *(nâng cấp query)* | Hỗ trợ lọc `status`, `search`, `language`, `hasComic`, `olderThanDays` |
| **Stories** | `POST /api/v1/stories/bulk` | Hành động hàng loạt: `ARCHIVE` \| `UNARCHIVE` \| `DELETE` (kèm `cascadeComics?: boolean`, `dryRun?: boolean`) |
| **Comics** | `GET /api/v1/comics/library` *(nâng cấp query)* | Thêm lọc `progress` (`NO_IMAGES` \| `PARTIAL_IMAGES` \| `UNRENDERED` \| `RENDERED` \| `PUBLISHED`), `direction`, `olderThanDays` |
| **Comics** | `DELETE /api/v1/comics/:id` | Xóa 1 bộ truyện kèm dọn sạch ảnh Storage |
| **Comics** | `POST /api/v1/comics/bulk-delete` | Xóa hàng loạt theo `ids[]` hoặc theo bộ lọc (`dryRun: true/false`, tự bảo vệ `SCHEDULED`, dọn sạch Storage & trả `freedBytes`) |

---

## 5. Lộ trình Triển khai 3 Phase Gọn nhẹ

| Phase | Phạm vi công việc | Kết quả đạt được | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Backend Bulk Cleanup & Smart Filter APIs** | Nâng cấp query lọc cho Discovery / Stories / Comics; xây `purge` (Dry-Run + bảo vệ Bookmark/Scheduled) & `bulk-delete` kèm dọn ảnh Storage + thống kê MB giải phóng | Toàn bộ API dọn dẹp an toàn có Unit Test kiểm chứng bảo vệ dữ liệu | ~2 giờ |
| **Phase 2: Đổi tên `04 Xưởng Truyện` & UI Bộ lọc + Dọn hàng loạt ở `02 Săn truyện`** | Đổi tên `04 Xưởng Comic` → `04 Xưởng Truyện` toàn hệ thống; thêm bộ lọc rác (`< 50đ`, `Cũ > 14 ngày`, `Theo nguồn`), nút `Dọn rác nhanh` (Dry-Run Drawer) cho Hộp duyệt & Trend Radar | Dọn sạch hàng trăm bài RSS/tin tức rác trong 2 click | ~1.5 giờ |
| **Phase 3: UI Bộ lọc + Chọn nhiều & Dọn hàng loạt ở `03 Kho truyện` & `04 Xưởng Truyện`** | Thêm thanh lọc & checkbox bulk action (`Lưu trữ`, `Xóa vĩnh viễn` kèm cảnh báo/tùy chọn cascade) ở `/stories`; thêm bộ lọc tiến độ + `Dọn nhanh bản nháp` + báo dung lượng ảnh giải phóng ở `/comics` | Giữ Kho truyện & Xưởng Truyện luôn gọn nhẹ, tiết kiệm dung lượng Storage | ~1.5 giờ |

---

## 6. Tiêu chí Nghiệm thu (Definition of Done)

- [ ] Đổi tên đồng bộ **`04 Xưởng Truyện`** trên thanh điều hướng và toàn bộ các nút/tiêu đề liên quan.
- [ ] Mọi thao tác xóa theo bộ lọc đều có **Dry-Run Preview** hiển thị chính xác số bản ghi sẽ xóa và số bản ghi được bảo vệ.
- [ ] Xóa bộ truyện ở `04 Xưởng Truyện` **dọn sạch cả file ảnh PNG trên Storage** và báo rõ số file/dung lượng giải phóng.
- [ ] Không bao giờ xóa nhầm bài đã đánh dấu (`Đã lưu`) hoặc bộ truyện đang có lệnh hẹn giờ đăng (`SCHEDULED`).
- [ ] `pnpm typecheck:api`, `pnpm typecheck:web`, và toàn bộ unit test pass `0` lỗi.
