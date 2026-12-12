# Kế Hoạch Chi Tiết — Chế Độ Kể Chuyện Trừu Tượng / Biểu Tượng Tối Giản (`SYMBOLIC_ABSTRACT`)

> Mục tiêu: Bổ sung luồng sáng tạo truyện tranh **Minimalist Symbolic Doodle** (mỗi khung là 1 ẩn dụ thị giác độc lập trên nền trắng tinh + nét bút lông đen nguệch ngoạc + 1 màu điểm nhấn xuyên suốt + chữ viết tay không viền), chạy song song với luồng khóa nhân vật (`CHARACTER_COMIC`) hiện tại mà không phá vỡ dữ liệu cũ.
> Trạng thái: **Chờ triển khai**

---

## 1. So sánh 2 chế độ kể chuyện (`VisualMode`)

| Tiêu chí | `CHARACTER_COMIC` (Hiện tại) | `SYMBOLIC_ABSTRACT` (Mới) |
|---|---|---|
| **Tư duy chia khung** | Điện ảnh: góc máy, bối cảnh, nhân vật đối thoại | Ẩn dụ thị giác (*Visual Metaphor*): mỗi câu = 1 vật thể / biểu tượng đắt giá |
| **Nhân vật** | Khóa chi tiết (tóc, mặt, quần áo) qua `LOCKED CHARACTERS` | Tối giản (người đầu tròn mắt chấm) hoặc **không có nhân vật** |
| **Bố cục nền** | Vẽ kín khung (`edge-to-edge`) có bối cảnh nền | Nền **trắng tinh `#FFFFFF`** (~60–70% khoảng trắng), **không viền khung** |
| **Màu sắc** | Đầy đủ màu theo ArtStyle | Nét mực đen nguệch ngoạc + **1 màu điểm nhấn duy nhất** (`accentColor`, VD: Đỏ) |
| **Chữ trên slide** | Hộp chữ vuông ở trên cùng | Chữ viết tay mềm mại hòa nền trắng, linh hoạt `top` / `center` / `bottom` |

---

## 2. Kiến trúc dữ liệu (Không cần migration DB phức tạp)

Tận dụng trường `visualRules` (JSON) sẵn có trong `ArtStyle` và `layoutType` / `metadata` của `Comic` / `Panel`:

1. **`ArtStyle.visualRules`:**
   ```json
   {
     "visualMode": "SYMBOLIC_ABSTRACT",
     "accentColor": "#D92D20",
     "accentColorName": "red",
     "canvasBg": "#FFFFFF",
     "borderless": true,
     "fontFamily": "Patrick Hand, Mali, sans-serif",
     "artworkFit": "contain"
   }
   ```
   - Nhờ gắn `visualMode: "SYMBOLIC_ABSTRACT"` ngay vào `ArtStyle.visualRules`, chỉ cần người dùng chọn Phong cách **"Doodle Tối Giản · 1 Màu Điểm Nhấn"** (hoặc bất kỳ ArtStyle nào bật cờ này), toàn bộ bước **Storyboard Prompt → Image/Extension Prompt → Renderer** sẽ tự động chuyển sang chế độ trừu tượng!
   - *(Ngoài ra có thể cho phép override nhanh `visualMode` qua query param ở màn hình Storyboard khi cần.)*

2. **Mở rộng schema Storyboard (tương thích ngược 100%):**
   - Trong `StoryboardPanelDraftSchema` (`apps/api/src/schemas/comic/storyboard.dto.ts`):
     - `characters` giữ optional (rỗng `[]` là hợp lệ).
     - `background` có thể là `"Pure white empty canvas"`.
     - Thêm tùy chọn `textPlacement?: "top" | "center" | "bottom"` (lưu vào `panel.metadata` hoặc tự suy ra khi render).

---

## 3. Giai đoạn 1 — Prompt Storyboard, Prompt Vẽ Ảnh & ArtStyle Mẫu (~1.5 giờ)

### 3.1. ArtStyle Preset mới ("Doodle Tối Giản · 1 Màu Điểm Nhấn")
- File: `apps/api/src/modules/comics/art-styles.service.ts` (hoặc trang `05 Phong cách` trên Web).
- `slug`: `symbolic-doodle-single-accent`
- `name`: `Doodle Tối Giản · 1 Màu Điểm Nhấn`
- `basePrompt`:
  > `Minimalist hand-drawn black ink marker doodle illustration on a pure solid white (#FFFFFF) background. Rough, expressive imperfect black pen lines with raw childlike charm. Minimalist round-headed stick figures with simple dot eyes when humans appear, or a single poetic symbolic object floating in generous negative white space (60-70% empty white background). STRICTLY ONE bold accent color (rough red marker scribble) reserved only for the emotional motif object. No borders, no frames, no detailed scenery, no gradients, no photorealism.`
- `visualRules`: `{ visualMode: "SYMBOLIC_ABSTRACT", borderless: true, canvasBg: "#FFFFFF", accentColorName: "red marker" }`

### 3.2. Prompt Storyboard chuyên biệt cho `SYMBOLIC_ABSTRACT`
- File: `apps/api/src/modules/ai/prompts/storyboard.prompt.ts`
- Thêm tham số `visualMode?: "CHARACTER_COMIC" | "SYMBOLIC_ABSTRACT"` và `accentColorName?: string`.
- Khi `visualMode === "SYMBOLIC_ABSTRACT"`:
  - Hướng dẫn LLM đóng vai **Giám đốc Nghệ thuật Kể chuyện Biểu tượng (Symbolic Visual Storyteller)**:
    1. Không mô tả góc máy điện ảnh phức tạp hay bối cảnh phòng ốc rườm rà.
    2. Với mỗi câu dẫn ngắn (40–85 ký tự, giàu sức gợi, cắt nhịp như thơ/tản văn), thiết kế **DUY NHẤT 1 hình ảnh biểu tượng / ẩn dụ tối giản** (`sceneDescription`).
    3. Xen kẽ tự nhiên giữa: khung có nhân vật người đầu tròn tối giản, khung chỉ có **vật thể ẩn dụ** (chiếc hộp dưới tuyết, mảng khăn đỏ, đôi giày, cánh cửa khép), và khung cận cảnh chi tiết đắt giá.
    4. Chọn 1 vật kỷ niệm mang **màu điểm nhấn duy nhất** xuyên suốt câu chuyện (VD: khăn quàng đỏ, sợi chỉ đỏ, vệt màu xanh).
    5. Để `background: "Pure white empty background"` và `characters: []` ở những khung không có người.
- Cập nhật `ComicVersionsService.getStoryboardPrompt` và `AiService.generateStoryboard` tự đọc `comic.artStyle.visualRules.visualMode` (hoặc query `?mode=SYMBOLIC_ABSTRACT`).

### 3.3. Nhánh Prompt Vẽ Ảnh & Chrome Extension cho `SYMBOLIC_ABSTRACT`
- File: `apps/api/src/modules/images/panel-upload.service.ts` (`getVersionBatchPrompt` & `getVersionExtensionJob`):
  - Kiểm tra `const isSymbolic = visualRules.visualMode === "SYMBOLIC_ABSTRACT";`
  - Khi `isSymbolic === true`:
    - **Bỏ hoàn toàn khối `LOCKED CHARACTERS`** (không nhồi mô tả tóc/mắt/quần áo ép AI vẽ người).
    - **Bỏ luật `Fill the entire frame edge-to-edge`**.
    - Thay bằng luật:
      - `Aspect ratio: Vertical 4:5 (portrait) on a PURE SOLID WHITE (#FFFFFF) canvas.`
      - `Leave generous empty white space (60-70% of the canvas). Draw ONLY the single minimalist symbolic doodle described — NO borders, NO panel frame lines, NO background scenery.`
      - `Use rough black marker/ink lines + STRICTLY ONE accent color (rough red marker scribble) consistent with Panel #1.`
    - Nếu bật kèm **`includeTextInImage=true`**: hướng dẫn Gemini đặt câu tiếng Việt bằng **nét chữ viết tay đen mềm mại (handwritten marker font)** ngay trên khoảng trắng (phía trên / giữa / dưới hình vẽ), không đóng khung hộp, đúng dấu tiếng Việt 100%.

### 3.4. Giao diện Web (Tối giản, dễ dùng)
- Tại trang **Chi tiết truyện → Tạo Comic** (`apps/web/src/app/stories/[id]/page.tsx`) và **01 Kịch bản** (`apps/web/src/app/comics/[id]/storyboard/page.tsx`):
  - Hiển thị badge nhỏ khi ArtStyle đang chọn thuộc chế độ **`Trừu tượng / Biểu tượng`** để người dùng biết prompt Storyboard & prompt vẽ ảnh sẽ tự chuyển sang kiểu ẩn dụ tối giản.
  - Cho phép chuyển nhanh chế độ `Khóa nhân vật` / `Trừu tượng biểu tượng` ngay cạnh nút **Copy Prompt** ở trang Storyboard.

---

## 4. Giai đoạn 2 — Font Viết Tay Tiếng Việt & Chế Độ Render Không Viền (`borderless`) (~1 giờ, tùy chọn)

*(Dùng khi bạn muốn Gemini chỉ vẽ hình tối giản trên nền trắng, còn **Pengu tự render chữ viết tay tiếng Việt** để đảm bảo 100% không bao giờ lỗi dấu)*

1. **Nhúng font viết tay tiếng Việt vào API & Docker:**
   - Tải font Google Fonts mã nguồn mở hỗ trợ tiếng Việt cực đẹp: **`Patrick Hand`** hoặc **`Mali`** (Regular + SemiBold `.ttf`) vào `apps/api/assets/fonts/` (hoặc cài qua `fonts-google` / copy vào `/usr/share/fonts/truetype/pengu/` rồi chạy `fc-cache -f` trong `apps/api/Dockerfile`).
2. **Nâng cấp Renderer (`apps/api/src/modules/renderer/sketchy-svg.builder.ts` & `comic-renderer.service.ts`):**
   - Khi `style.borderless === true`:
     - **Không vẽ đường viền đen quanh ảnh** và **không vẽ khung hộp quanh chữ**.
     - Đặt chữ viết tay (`font-family: "Patrick Hand", "Mali", ...`, cỡ lớn `46–54px`, canh giữa, `line-height: 1.35`) hòa trực tiếp trên nền trắng `#FFFFFF`.
     - Hỗ trợ `textPlacement`: `top` (chữ trên, hình dưới), `center` (chữ giữa, chi tiết nhỏ bao quanh), `bottom` (hình trên, chữ dưới — như Slide 5 mẫu).

---

## 5. Kế hoạch kiểm thử (Verification)

1. Tạo 1 Comic mới từ câu chuyện ngắn, chọn ArtStyle **Doodle Tối Giản · 1 Màu Điểm Nhấn**.
2. Bấm **Copy Prompt Storyboard** → kiểm tra prompt yêu cầu chia khung ẩn dụ tối giản + 1 màu điểm nhấn, không bắt buộc nhân vật ở mọi khung.
3. Nhập JSON Storyboard → sang **02 Vẽ tranh** → tick **Để AI vẽ luôn chữ tiếng Việt vào ảnh** → bấm **Đẩy sang Gemini Extension** → kiểm tra prompt không chứa `LOCKED CHARACTERS` và không chứa `edge-to-edge`.
4. Kiểm tra `pnpm typecheck:api` & `pnpm typecheck:web` đạt 0 lỗi.

---

## 6. Lộ trình chia commit khi triển khai

1. `feat(comic): add SYMBOLIC_ABSTRACT visual mode for storyboard & image prompts plus minimalist doodle ArtStyle` (Giai đoạn 1)
2. `feat(renderer): add Vietnamese handwritten font and borderless doodle layout support` (Giai đoạn 2)
