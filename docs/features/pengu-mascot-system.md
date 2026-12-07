# Hệ Thống Linh Vật & Animation — Pengu Mascot

Tài liệu ghi chú toàn bộ bộ sprite linh vật **Pengu**, cách tích hợp trên web/extension, kế hoạch nâng cấp **Event-Driven Mascot Director** (tự phản ứng theo từng công đoạn E2E), và **prompt mẫu sinh thêm 6 dáng đạo cụ chuyên biệt** khi cần.

---

## 1. Tài Nguyên Linh Vật Hiện Có (22 Sprite HD + Icons)

Toàn bộ sprite đã được cắt tách nền trong suốt từ 2 bản gốc HD `1536×1024` và lưu tại `apps/web/public/mascot/`:

| Nhóm | File PNG trong `apps/web/public/mascot/` | Công dụng chính |
| :--- | :--- | :--- |
| **Dáng chính & Chào** | `hero.png`, `wave.png`, `idle.png`, `wink.png`, `nod.png` | Chào mừng, trạng thái nghỉ, xác nhận nhẹ |
| **Cảm xúc tích cực** | `happy.png`, `excited.png`, `love.png`, `draw.png` | Render xong, tải ZIP, duyệt truyện, chúc mừng |
| **Suy nghĩ & Lưu ý** | `think.png`, `alert.png`, `sad.png`, `sleep.png` | Đang tìm kiếm, cảnh báo, lỗi API, trạng thái ngủ |
| **Chuyển động** | `walk-1.png` → `walk-4.png`, `spin.png`, `run.png` | Animation đi bộ 4 frame (`180ms/frame`) khi AI xử lý nền |
| **Khung & Icon** | `peek.png`, `peek-alert.png`, `head.png` | Empty state (ló đầu qua bảng), Logo TopNav, Favicon |

- **Favicon & Tab Chrome:** `apps/web/src/app/icon.png` (`128×128`), `apps/web/src/app/apple-icon.png` (`180×180`), khai báo trong `apps/web/src/app/layout.tsx`.
- **Chrome Extension Icons:** `tools/web-ai-assistant-extension/icons/icon16.png`, `icon48.png`, `icon128.png` (đã đóng gói trong `pengu-web-ai-extension.zip` v1.2.2).
- **Component UI hiện có:**
  - `apps/web/src/components/brand/PenguMascot.tsx`: hiển thị bất kỳ `variant` nào + animation đi bộ 4 frame + micro-animation CSS (`globals.css`).
  - `apps/web/src/components/brand/PenguFloatingBuddy.tsx`: linh vật nổi `112px` kéo thả tự do (nhớ vị trí `localStorage`), bấm vào đổi ngẫu nhiên 14 biểu cảm kèm câu thoại, có nút `×` thu gọn.

---

## 2. Kế Hoạch Nâng Cấp: Event-Driven Mascot Director (Phản Ứng Theo Công Đoạn E2E)

Thiết kế tách biệt **3 lớp độc lập** để cực kỳ dễ bảo trì và nâng cấp:

1. **`apps/web/src/components/brand/pengu-script.ts` (Kịch bản tập trung — 1 file duy nhất):**
   - Khai báo toàn bộ `PENGU_EVENT_SCRIPTS` theo từng `PenguEventKey`, mỗi sự kiện gồm `{ variant, durationMs, lines: string[] }` (tự chọn ngẫu nhiên 1 câu và hỗ trợ biến `{{count}}`, `{{mb}}`).
   - Sau này muốn sửa câu thoại hay thay sprite mới chỉ sửa đúng 1 file này.
2. **`apps/web/src/components/brand/pengu-bus.ts` (Event Bus gọn nhẹ):**
   - Cung cấp 1 hàm `penguReact(eventKey, vars?)` dùng `CustomEvent` / pub-sub, gọi được ở mọi trang mà không gây re-render cây React.
3. **`PenguFloatingBuddy.tsx`:**
   - Lắng nghe `pengu-bus` để tự đổi biểu cảm + nói câu thoại đúng ngữ cảnh mỗi khi hoàn thành công đoạn, sau `3.5–4.5s` dịu về trạng thái nghỉ.
   - Vẫn giữ nguyên tính năng bấm vào → hiện biểu cảm & lời thoại ngẫu nhiên.

### Bảng Ánh Xạ 12 Sự Kiện E2E

| Sự kiện (`PenguEventKey`) | Thời điểm kích hoạt | Sprite hiện tại | Sprite nâng cấp (sau khi sinh) | Ví dụ lời thoại |
| :--- | :--- | :---: | :---: | :--- |
| `COLLECT_RUNNING` | Bấm quét RSS / Reddit | `walk` | `search` | *"Đang lạch bạch đi săn truyện hay cho bạn..."* |
| `COLLECT_DONE` | Quét xong có bài mới | `happy` | `happy` | *"Săn được {{count}} truyện mới rồi! Lọc bài đỉnh thôi."* |
| `SEED_GENERATED` | Seed Studio sinh truyện xong | `draw` | `sketch` | *"Vừa nặn xong {{count}} cốt truyện đẫm nước mắt!"* |
| `STORY_APPROVED` | Duyệt bài sang Kho truyện | `love` | `love` | *"Chốt đơn truyện này! Cảm xúc quá trời luôn."* |
| `STORY_ADAPTED` | Chuyển thể / Dán JSON xong | `nod` | `nod` | *"Kịch bản và dàn nhân vật đã vào khuôn!"* |
| `STORYBOARD_READY` | Tạo Comic / Storyboard xong | `excited` | `sketch` | *"Chia khung xong rồi, sẵn sàng lên nét vẽ!"* |
| `ARTWORK_DONE` | Sinh ảnh / Upload ảnh xong | `wink` | `sketch` | *"Tranh lên màu đẹp quá, soi thử đi bạn!"* |
| `RENDER_DONE` | Render Comic PNG hoàn tất | `excited` | `render` | *"Hoàn tất {{count}} slide 1080×1350 nét căng!"* |
| `ZIP_EXPORTED` | Tải gói ZIP thành công | `happy` | `export` | *"Đóng gói ZIP xong xuôi, mang lên TikTok thôi!"* |
| `SOCIAL_PUBLISHED` | Đăng tự động FB/IG xong | `hero` | `publish` | *"Đã lên sóng tự động! Chờ tương tác nổ nha!"* |
| `STORAGE_CLEANED` | Dọn ảnh rác Storage xong | `spin` | `spin` | *"Dọn sạch {{mb}} MB ảnh cũ, nhẹ tênh luôn!"* |
| `ACTION_ERROR` | Có lỗi API / kết nối | `sad` | `fix` | *"Ui da, có trục trặc nhỏ rồi. Thử lại phát nhé!"* |

---

## 3. 6 Dáng Đạo Cụ Chuyên Biệt Cần Sinh Thêm (`pengu3.png`)

Khi có lại lượt tạo ảnh trên ChatGPT, đính kèm ảnh gốc **`pengu2.png`** làm mẫu và dán nguyên văn prompt bên dưới để sinh tấm lưới **2 hàng × 3 cột (`1536×1024`)**:

1. **`search`** — Cầm kính lúp soi nghiêng sang phải tìm truyện (`02 Săn truyện`).
2. **`sketch`** — Cầm bút chì vẽ lên bảng giấy trước mặt (`01 Kịch bản` & `02 Vẽ tranh`).
3. **`render`** — Cầm máy ảnh mini có tia sáng lóe lên (`03 Render PNG`).
4. **`export`** — Hai cánh ôm hộp quà / gói ZIP có ruy-băng (`Tải ZIP`).
5. **`publish`** — Cầm chiếc loa nhỏ hô vang ăn mừng lên sóng (`Đăng tự động MXH`).
6. **`fix`** — Đổ giọt mồ hôi nhỏ, cầm cờ-lê gãi đầu ngại ngùng (`Lỗi / Bảo trì`).

### Prompt copy-paste cho ChatGPT (đính kèm `pengu2.png`)

```text
Using the exact same cute chubby penguin character design, thick dark-navy outlines, pink-to-cyan gradient triangular neck bandana, yellow beak/feet, and flat kawaii vector style from the attached reference image, create a clean 2 rows × 3 columns sprite sheet (6 poses total) on a PURE SOLID WHITE (#FFFFFF) background with generous spacing between poses and NO text or labels:

Row 1:
(1) Penguin holding a magnifying glass looking curiously to the right;
(2) Penguin happily drawing on a small sketchpad with a pencil;
(3) Penguin holding a cute mini camera with a little yellow flash sparkle.

Row 2:
(4) Penguin hugging a wrapped gift box / parcel cheerfully;
(5) Penguin holding a small megaphone announcing excitedly with sound lines;
(6) Penguin looking sheepish with a small sweat drop holding a tiny wrench.

Keep proportions, line weight, and colors 100% consistent with the reference sheet. High resolution 1536×1024.
```

*(Sau khi sinh xong, chỉ cần lưu vào `apps/web/public/mascot/pengu3.png` rồi bảo mình cắt tách nền trong suốt và gắn vào `pengu-script.ts` là xong!)*
