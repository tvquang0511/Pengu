# Kế Hoạch Triển Khai Chuẩn Thực Chiến — Chế Độ Truyện Trừu Tượng / Biểu Tượng Tối Giản (`SYMBOLIC_ABSTRACT`)

> **Mục tiêu:** Xây dựng trọn vẹn luồng sáng tạo truyện tranh **Minimalist Symbolic Doodle** (mỗi khung là 1 ẩn dụ thị giác độc lập trên nền trắng tinh `#FFFFFF` + nét bút lông đen nguệch ngoạc + 1 màu điểm nhấn xuyên suốt + chữ viết tay không khung hộp), chạy song song 100% tương thích ngược với luồng khóa nhân vật (`CHARACTER_COMIC`) hiện tại.
> **Trạng thái:** Đã kiểm toán codebase thực tế · **Sẵn sàng giao triển khai (Execution-Ready)**

---

## 1. Kết quả kiểm toán Plan cũ & Phương án Tối ưu nhất (Hybrid Dual-Track)

Qua đối chiếu trực tiếp với source code hiện tại (`PrismaService`, `ComicRendererService`, `SketchySvgBuilder`, `Dockerfile` và cấu trúc `apps/web/src/features/*` mới refactor), bản kế hoạch này chốt **6 quyết định kiến trúc tối ưu nhất**:

1. **Hỗ trợ song song cả 2 luồng xuất chữ (Hybrid Dual-Track):**
   - **Luồng Chuẩn (Khuyên dùng mặc định — AI vẽ hình không chữ + Pengu Render chữ viết tay không viền):** Đảm bảo **100% không bao giờ lỗi dấu tiếng Việt**, font chữ đồng nhất xuyên suốt 10 slide, sửa lời dẫn (`Sửa lời`) và bấm Render lại trong 1 giây không tốn lượt vẽ lại trên Gemini.
   - **Luồng AI Vẽ Luôn Chữ (`includeTextInImage=true`):** Khi muốn chữ viết tay hòa quyện nghệ thuật với hạt mưa / nét vẽ → tick *"Để AI vẽ luôn chữ tiếng Việt vào ảnh"* rồi bấm *"Ảnh đã có chữ → Xuất bản luôn"*.
2. **Không cần Migration DB (`Zero-Migration`):**
   - Bảng `Panel` trong `schema.prisma` **không có cột `metadata`**, nhưng cột `cameraAngle` là `VARCHAR(100)` (không bị khóa cứng enum trong DB).
   - Ở chế độ `SYMBOLIC_ABSTRACT` (vốn không có góc máy điện ảnh), ta tái sử dụng chính `panel.cameraAngle` để lưu **Bố cục Chữ & Hình của từng slide**:
     - `"TEXT_TOP"` *(mặc định)*: Chữ viết tay phía trên · Hình doodle phía dưới *(như Slide 1, 3, 4 mẫu)*.
     - `"TEXT_CENTER"`: Chữ viết tay ở vùng trung tâm · Chi tiết nhỏ ở đáy/xung quanh *(như Slide 2 mẫu)*.
     - `"TEXT_BOTTOM"`: Hình doodle phía trên · Chữ viết tay chốt ở dưới *(như Slide 5 mẫu)*.
   - Lợi ích: **Không cần chạy `prisma migrate` trên Supabase Production**, tái sử dụng luôn ô dropdown có sẵn trên từng khung ở `StoryboardPage.tsx`!
3. **Màu điểm nhấn linh hoạt theo cốt truyện (*Dynamic Single-Accent Motif*):**
   - Không khóa cứng chữ `"red"` cho mọi bộ truyện. `ArtStyle` quy định *"chỉ dùng ĐÚNG 1 màu điểm nhấn duy nhất (mặc định Crimson Red nếu không chỉ định)"*, còn **Prompt Storyboard** sẽ tự chọn **1 vật kỷ niệm + 1 màu điểm nhấn hợp nhất với câu chuyện** (VD: khăn đỏ, mưa xanh lam, đèn vàng ấm) và khóa xuyên suốt từ khung 1 đến khung cuối.
4. **Bảo vệ khoảng trắng nghệ thuật trong Renderer (`preserveWhitespace: true`):**
   - Hiện tại `ComicRendererService` luôn gọi `trimOuterCanvasMargin()` — nếu áp dụng vào tranh Doodle có chiếc hộp nhỏ ở đáy và 70% nền trắng, nó sẽ cắt sạch khoảng trắng và phóng chiếc hộp to đùng vỡ bố cục!
   - Cần thêm cờ `preserveWhitespace: true` trong `ResolvedRenderStyle`: khi bật, **không chạy `trimOuterCanvasMargin`**, giữ tỷ lệ thoáng tự nhiên với lề đệm rộng (`padding >= 64px`).
5. **Nhúng cứng Font viết tay tiếng Việt `Patrick Hand` vào Repo & Docker:**
   - `apps/api/Dockerfile` hiện chỉ cài `fonts-noto-core` & `fonts-dejavu-core` (chưa có `Patrick Hand` dù `style-resolver.util.ts` đã khai báo tên font này!). Cần nhúng trực tiếp file `PatrickHand-Regular.ttf` (SIL Open Font License, hỗ trợ full tiếng Việt) vào `apps/api/assets/fonts/` và copy vào `/usr/local/share/fonts/` trong `Dockerfile` trước `fc-cache -f`.
6. **Phủ kín cả 4 nhánh gọi AI trong Backend** (không bỏ sót Worker hay nút *Vẽ lại*):
   - `ComicVersionsService.getStoryboardPrompt` (Copy Prompt Storyboard)
   - `ComicGenerationProcessor` (Worker gọi AI API chia Storyboard tự động)
   - `PanelUploadService` (`getVersionBatchPrompt` & `getVersionExtensionJob` cho Gemini/ChatGPT Web & Chrome Extension)
   - `PromptBuilderService.buildPanelPrompt` (Vẽ ảnh qua Image API / nút *Vẽ lại* từng khung)

---

## 2. Đặc tả Kỹ thuật Chi tiết theo từng File

### Bước 1 — Seed ArtStyle & Chuẩn hóa Schema/Style Resolver

#### 1.1. `apps/api/src/database/prisma.service.ts` (`ensureDefaultArtStyle`)
- Bổ sung preset thứ 4 vào mảng `defaultStyles` (vẫn dùng vòng lặp `for ... if (!exists) create` theo `slug` sẵn có trong `ensureDefaultArtStyle` để cả DB cũ trên Local & Supabase tự động được thêm mới khi khởi động):
  - `name`: `"Doodle Tối Giản · 1 Màu Điểm Nhấn"`
  - `slug`: `"symbolic-doodle-single-accent"`
  - `description`: `"Kể chuyện bằng hình ảnh ẩn dụ tối giản trên nền trắng tinh, nét bút lông đen nguệch ngoạc + duy nhất 1 màu điểm nhấn cảm xúc, chữ viết tay không khung viền."`
  - `basePrompt`:
    ```text
    Minimalist hand-drawn black ink marker doodle illustration on a pure solid white (#FFFFFF) background. Rough, expressive imperfect black pen lines with raw childlike charm. Minimalist round-headed stick figures with simple dot eyes when humans appear, or a single poetic symbolic object floating in generous negative white space (60-70% empty white background). STRICTLY ONE bold marker scribble accent color reserved ONLY for the key emotional motif object, everything else purely black ink on white. No panel borders, no frames, no background scenery, no gradients, no photorealism.
    ```
  - `negativePrompt`:
    ```text
    multiple colors, colorful background, complex scenery, detailed room, panel border, frame line, speech bubble, watermark, photorealistic, 3d render, anime shading, gradient
    ```
  - `colorPalette`:
    ```json
    {
      "canvasBg": "#FFFFFF",
      "borderColor": "none",
      "boxFill": "none",
      "boxStroke": "none",
      "textColor": "#111111",
      "accentColor": "#D92D20"
    }
    ```
  - `visualRules`:
    ```json
    {
      "visualMode": "SYMBOLIC_ABSTRACT",
      "borderStyle": "none",
      "boxStyle": "none",
      "narrationPosition": "top-center",
      "showFooter": false,
      "fontSize": 44,
      "fontFamily": "Patrick Hand, Mali, Segoe Print, Comic Sans MS, Noto Sans, sans-serif",
      "artworkFit": "contain",
      "topReserveRatio": 0.24,
      "preserveWhitespace": true,
      "accentColorName": "crimson red marker",
      "noTextInArtwork": true
    }
    ```

#### 1.2. `apps/api/src/schemas/comic/storyboard.dto.ts`
- Mở rộng `CameraAngleEnum` (hoặc giữ `StoryboardPanelDraftSchema.cameraAngle` là `z.string().max(100)`) để hỗ trợ chính thức cả 5 góc máy điện ảnh lẫn 3 bố cục Symbolic:
  - Điện ảnh (`CHARACTER_COMIC`): `WIDE_SHOT`, `MEDIUM_SHOT`, `CLOSE_UP`, `OVER_SHOULDER`, `TOP_DOWN`
  - Biểu tượng (`SYMBOLIC_ABSTRACT`): `TEXT_TOP`, `TEXT_CENTER`, `TEXT_BOTTOM`
- Trong `StoryboardPanelDraftSchema`: cho phép trường phụ `textPlacement?: z.enum(["top", "center", "bottom"]).optional()` — nếu ChatGPT/LLM trả về `textPlacement: "bottom"` mà quên đặt `cameraAngle`, tự động chuẩn hóa sang `cameraAngle = "TEXT_BOTTOM"` trong `ComicVersionsService` (`importStoryboardVersion` & `updateVersionPanels`).

#### 1.3. `apps/api/src/modules/renderer/style-resolver.util.ts`
- Mở rộng `ResolvedRenderStyle`:
  - `visualMode: "CHARACTER_COMIC" | "SYMBOLIC_ABSTRACT"` (mặc định `"CHARACTER_COMIC"`, đọc từ `rules.visualMode`)
  - `boxStyle: "sketchy-rect" | "clean-double" | "rounded-card" | "subtitle-bar" | "none"`
  - `preserveWhitespace: boolean` (đọc từ `rules.preserveWhitespace === true || rules.visualMode === "SYMBOLIC_ABSTRACT"`)
  - `accentColorName: string` (mặc định `rules.accentColorName ?? "crimson red marker"`)

---

### Bước 2 — Nâng cấp Prompt Storyboard & Prompt Vẽ Ảnh / Extension

#### 2.1. `apps/api/src/modules/ai/llm-provider.interface.ts` & `prompts/storyboard.prompt.ts`
- Thêm vào `StoryboardPromptInput`:
  ```ts
  visualMode?: "CHARACTER_COMIC" | "SYMBOLIC_ABSTRACT";
  accentColorName?: string;
  ```
- Trong `buildStoryboardPrompt(input)`:
  - Nếu `input.visualMode !== "SYMBOLIC_ABSTRACT"`: **Giữ nguyên 100% prompt hiện tại** để không ảnh hưởng luồng cũ.
  - Nếu `input.visualMode === "SYMBOLIC_ABSTRACT"`: Sinh `systemInstruction` chuyên biệt cho **Symbolic Doodle Storyteller**:
    1. **Tư duy ẩn dụ thị giác:** Không mô tả bối cảnh căn phòng/đường phố phức tạp. Mỗi panel chỉ vẽ **1 hình ảnh ẩn dụ tối giản duy nhất** trên nền trắng tinh `#FFFFFF` (60–70% khoảng trắng).
    2. **Nhịp điệu hình ảnh đa dạng:** Xen kẽ tự nhiên giữa:
       - Khung có người đầu tròn mắt chấm tối giản (`minimalist round-headed stick figure with dot eyes`) + vật thể.
       - Khung **không có người (`"characters": []`)**, chỉ có 1 vật thể biểu tượng nằm lẻ loi (VD: chiếc hộp rỗng dưới vài nét đứt của mưa/tuyết, mảng khăn tô màu nguệch ngoạc, hai chiếc bóng, bông hoa héo).
    3. **Khóa 1 màu điểm nhấn duy nhất (*Single Accent Motif*):** Chọn 1 vật kỷ niệm xuyên suốt câu chuyện và gắn đúng 1 màu điểm nhấn (mặc định `${input.accentColorName ?? "rough red marker scribble"}`, hoặc màu hợp nhất với vật đó), ghi rõ màu này trong `sceneDescription` của mọi khung có vật đó xuất hiện; tất cả chi tiết còn lại bắt buộc là `pure black marker ink on solid white background`.
    4. **Chọn bố cục chữ & hình vào trường `"cameraAngle"`:**
       - `"TEXT_TOP"`: Chữ ở trên, hình minh họa ở nửa dưới (dùng cho ~70% các khung).
       - `"TEXT_CENTER"`: Chữ ở giữa khoảng trắng, chi tiết nhỏ tối giản ở sát đáy hoặc nét mưa thưa xung quanh (dùng cho 1–2 khung cao trào/lặng).
       - `"TEXT_BOTTOM"`: Hình minh họa ở nửa trên, câu chốt đặt ở phía dưới (rất hợp cho khung kết hoặc khung twist cuối).
    5. **Lời dẫn `"narration"`:** Bắt buộc có ở mọi khung (`35–85` ký tự tiếng Việt, gãy gọn, giàu nhịp điệu cảm xúc như tản văn ngắn), `"dialogue": []`, `"background": "Pure solid white (#FFFFFF) empty background"`.

#### 2.2. Truyền `visualMode` ở cả 2 nơi gọi Storyboard
- `apps/api/src/modules/comics/comic-versions.service.ts` (`getStoryboardPrompt(comicId, targetPanelCount, modeOverride?)`):
  - Đọc `visualRules` từ `comic.artStyle.visualRules`, cho phép query `?visualMode=...` ở `ComicsController.getStoryboardPrompt` ghi đè nếu người dùng đổi nhanh trên UI.
- `apps/api/src/queue/comic-generation.processor.ts`:
  - Đọc `visualRules` từ `comic.artStyle.visualRules` và truyền `visualMode` + `accentColorName` vào `this.aiService.generateStoryboard(...)`.
- `apps/api/src/modules/ai/providers/fallback-llm.provider.ts`:
  - Nếu `input.visualMode === "SYMBOLIC_ABSTRACT"`, sinh `cameraAngle: "TEXT_TOP"` (khung cuối `"TEXT_BOTTOM"`) và `background: "Pure solid white (#FFFFFF) empty background"`.

#### 2.3. `apps/api/src/modules/images/panel-upload.service.ts` & `prompt-builder.service.ts`
- Trong `getVersionBatchPrompt` và `getVersionExtensionJob`:
  - Đọc `const isSymbolic = visualRules.visualMode === "SYMBOLIC_ABSTRACT";`
  - **Khi `isSymbolic === true`:**
    - **Không sinh khối `LOCKED CHARACTERS` dài dòng** (hoặc chỉ ghi 1 dòng quy ước chung: `If human figures appear, draw them ONLY as ultra-minimalist round-headed doodle figures with two tiny black dot eyes, thin stick limbs, and rough black marker lines — NO detailed hair/facial anatomy`).
    - **Bỏ hoàn toàn câu `"Fill the entire frame edge-to-edge"`**.
    - Thay bằng bộ luật Symbolic Doodle:
      - `Aspect ratio: Vertical 4:5 (portrait) on a PURE SOLID WHITE (#FFFFFF) canvas.`
      - `Generous negative white space (60-70% of the canvas must remain pure solid #FFFFFF white).`
      - `Draw ONLY the single minimalist symbolic doodle described — NO panel borders, NO rectangular frame lines, NO background room/street scenery.`
      - `Line & Color: Rough hand-drawn black marker/ink lines + STRICTLY ONE marker scribble accent color consistent with Panel #1 (everything else black & white).`
    - Gắn gợi ý vị trí hình theo `p.cameraAngle`:
      - `TEXT_TOP`: *(nếu không vẽ chữ)* đặt hình gọn ở 65% dưới, chừa thoáng khoảng trắng trên; *(nếu `includeTextInImage=true`)* viết câu tiếng Việt bằng nét chữ viết tay đen mềm mại không đóng khung ở phần trắng phía trên.
      - `TEXT_CENTER`: *(nếu `includeTextInImage=true`)* đặt chữ viết tay tiếng Việt ở chính giữa khoảng trắng, chi tiết doodle nhỏ ở đáy; *(nếu không vẽ chữ)* đặt chi tiết doodle nhỏ gọn ở 35% đáy khung trên nền trắng tinh.
      - `TEXT_BOTTOM`: đặt hình doodle ở 60% phía trên, chừa khoảng trắng bên dưới (hoặc viết chữ tay tiếng Việt ở bên dưới nếu `includeTextInImage=true`).
- Trong `PromptBuilderService.buildPanelPrompt`:
  - Thêm nhận diện `visualRules?: Record<string, unknown>` của `artStyle`; khi `visualMode === "SYMBOLIC_ABSTRACT"`, bỏ câu `Characters present (keep appearance identical...)` và dùng luật nền trắng tối giản.

---

### Bước 3 — Font Viết Tay Tiếng Việt & Borderless Renderer

#### 3.1. Nhúng Font `PatrickHand-Regular.ttf`
- Tải file chính thức `PatrickHand-Regular.ttf` từ Google Fonts repo (hỗ trợ đầy đủ bộ ký tự Latin Extended / Tiếng Việt) lưu vào `apps/api/assets/fonts/PatrickHand-Regular.ttf`.
- Cập nhật `apps/api/Dockerfile` (stage `runner`):
  ```dockerfile
  COPY --from=builder /app/apps/api/assets/fonts /usr/local/share/fonts/pengu
  ```
  *(Đặt ngay trước hoặc chạy `fc-cache -f` sau lệnh `COPY` để `librsvg` / `sharp` trên Render nhận diện chính xác font `"Patrick Hand"`).*
- Khi chạy ở Windows/macOS local: cấu hình `FONTCONFIG_PATH` hoặc dùng `sharp` SVG (trên Windows nếu chưa cài Patrick Hand hệ thống sẽ tự fallback mượt sang `Segoe Print` vốn có sẵn trên mọi bản Windows 10/11 và hỗ trợ tiếng Việt).

#### 3.2. `apps/api/src/modules/renderer/sketchy-svg.builder.ts`
- Nhận thêm tham số tùy chọn `placementOverride?: "TEXT_TOP" | "TEXT_CENTER" | "TEXT_BOTTOM"` trong `buildPanelOverlaySvg`.
- Khi `style.borderStyle === "none"` → đã không vẽ viền ngoài (có sẵn).
- Bổ sung nhánh `if (style.boxStyle === "none")`:
  - **Không vẽ bất kỳ `<rect>` hay `buildSketchyRectSvg` nào quanh chữ!**
  - Tăng độ rộng dòng cho thoáng (`maxBoxW = slotWidth - 140`), `lineHeight = Math.round(fontSize * 1.45)`, `fontWeight = "400"` (hoặc `"500"` để giữ nét bút viết tay tự nhiên không bị nhòe đậm).
  - Tính tọa độ `firstLineY` theo `placementOverride` (hoặc `style.narrationPosition`):
    - `TEXT_TOP` / `top-center`: `boxY = Math.round(slotHeight * 0.08)`
    - `TEXT_CENTER`: `boxY = Math.round(slotHeight * 0.34)`
    - `TEXT_BOTTOM` / `bottom-center`: `boxY = slotHeight - totalTextHeight - Math.round(slotHeight * 0.09)`

#### 3.3. `apps/api/src/modules/renderer/comic-renderer.service.ts`
- Trong `renderSinglePanelSlot`:
  - Xác định `panelPlacement`: kiểm tra `panel.cameraAngle` (`"TEXT_TOP"` | `"TEXT_CENTER"` | `"TEXT_BOTTOM"`).
  - **Khi `style.preserveWhitespace === true` (chế độ `SYMBOLIC_ABSTRACT`):**
    - **KHÔNG gọi `trimOuterCanvasMargin`** (để không phá bố cục khoảng trắng của tranh tối giản).
    - Tùy theo `panelPlacement` khi `isSingleSlide && effectiveNarration.length > 0`:
      - `TEXT_TOP` (mặc định): Dành `topReserve = Math.round(slotHeight * style.topReserveRatio)` ở trên cho chữ; resize ảnh với `fit: "contain"` vào vùng dưới (`slotWidth - 96`, `slotHeight - topReserve - 56`) và đặt căn giữa ở phần dưới.
      - `TEXT_BOTTOM`: Dành `bottomReserve = Math.round(slotHeight * style.topReserveRatio)` ở dưới cho chữ; resize ảnh với `fit: "contain"` vào vùng trên (`slotWidth - 96`, `slotHeight - bottomReserve - 56`) và đặt ở phần trên (`topOffset = 40`).
      - `TEXT_CENTER`: Resize ảnh `fit: "contain"` giữ nguyên toàn khung `slotWidth × slotHeight` làm nền trắng liền mạch, sau đó vẽ SVG chữ không viền đè trực tiếp lên vùng `y ≈ 34%`!

---

### Bước 4 — Giao diện Web (`apps/web/src/features/...`)

1. **`apps/web/src/features/stories/pages/StoryDetailPage.tsx` (Khởi tạo Comic):**
   - Khi người dùng chọn `ArtStyle` trong dropdown **Phong cách**, kiểm tra `(selectedStyle?.visualRules as any)?.visualMode === "SYMBOLIC_ABSTRACT"`.
   - Nếu đúng, hiện dòng ghi chú nhỏ gọn chuẩn phong cách Editorial ngay dưới ô chọn Phong cách:
     `Chế độ Trừu tượng / Biểu tượng: Mỗi khung sẽ là 1 hình ảnh ẩn dụ tối giản trên nền trắng + 1 màu điểm nhấn (không khóa cứng nhân vật).`
2. **`apps/web/src/features/comics/pages/workspace/StoryboardPage.tsx` (01 Kịch bản):**
   - Tự phát hiện `isSymbolicMode` từ `comic?.artStyle?.visualRules?.visualMode === "SYMBOLIC_ABSTRACT"`.
   - Hiển thị tag trạng thái nhỏ cạnh tiêu đề *Kịch bản khung*: `CHẾ ĐỘ: DOODLE BIỂU TƯỢNG` (hoặc `CHẾ ĐỘ: KHÓA NHÂN VẬT`).
   - Trên từng khung tranh (`drafts.map`):
     - Nếu `isSymbolicMode === true`, dropdown góc máy hiển thị **3 lựa chọn bố cục chữ & hình** cực dễ hiểu:
       - `TEXT_TOP` — `Chữ ở trên · Hình bên dưới`
       - `TEXT_CENTER` — `Chữ chính giữa · Hình tối giản ở đáy`
       - `TEXT_BOTTOM` — `Hình ở trên · Chữ chốt bên dưới`
     - *(Vẫn giữ tương thích nếu khung cũ đang lưu `MEDIUM_SHOT` → tự map hiển thị mặc định về `TEXT_TOP` khi ở chế độ Symbolic).*
3. **`apps/web/src/features/art-styles/components/ArtStyleFormModal.tsx` (05 Phong cách):**
   - Thêm 1 ô chọn **"Chế độ kể chuyện (`visualMode`)"**:
     - `CHARACTER_COMIC` (Truyện tranh thống nhất nhân vật)
     - `SYMBOLIC_ABSTRACT` (Trừu tượng / Biểu tượng tối giản không viền)
   - Khi người dùng tự tạo ArtStyle mới và chọn `SYMBOLIC_ABSTRACT`, tự điền cấu hình `visualRules` chuẩn (`borderStyle: "none"`, `boxStyle: "none"`, `preserveWhitespace: true`, `fontSize: 44`) để họ có thể tạo thêm nhiều biến thể trừu tượng khác (VD: *Màu nước tối giản*, *Nét phấn trắng trên bảng đen*...) sau này!

---

## 3. Kế hoạch Kiểm thử Bắt buộc (Verification Checklist cho Neon)

1. **Unit Tests (`apps/api/test/unit/symbolic-mode.spec.ts`):**
   - Test `buildStoryboardPrompt({ ..., visualMode: "SYMBOLIC_ABSTRACT" })`: đảm bảo prompt chứa hướng dẫn `TEXT_TOP | TEXT_CENTER | TEXT_BOTTOM`, single accent color, và cho phép `"characters": []`.
   - Test `PanelUploadService.getVersionExtensionJob` với ArtStyle `SYMBOLIC_ABSTRACT`: đảm bảo prompt **không chứa** `Fill the entire frame edge-to-edge` và **không ép** danh sách trang phục nhân vật chi tiết.
   - Test `buildPanelOverlaySvg` với `boxStyle: "none"`, `borderStyle: "none"`, và cả 3 vị trí `TEXT_TOP`, `TEXT_CENTER`, `TEXT_BOTTOM`: đảm bảo SVG sinh ra không có `<path` / `<rect` khung viền nhưng có đủ thẻ `<text>` tiếng Việt ở đúng vùng tọa độ Y.
2. **Typecheck toàn Monorepo:**
   - `pnpm typecheck:api` → Exit code `0`.
   - `pnpm typecheck:web` → Exit code `0`.
3. **E2E Smoke Test trên trình duyệt:**
   - Khởi động API → kiểm tra `GET /api/v1/art-styles` tự động xuất hiện thêm style **"Doodle Tối Giản · 1 Màu Điểm Nhấn"**.
   - Tạo 1 Comic với style này → bấm **Copy Prompt Storyboard** → dán JSON trả về → kiểm tra dropdown bố cục hiện `Chữ ở trên / Chữ chính giữa / Chữ ở dưới` → sang **02 Vẽ tranh** & **03 Render** kiểm tra slide `1080×1350` nền trắng liền mạch, không khung viền, chữ viết tay sắc nét.

---

## 4. Lộ trình chia 4 Commit chuẩn khi triển khai

1. **Commit 1:** `feat(art-styles): seed Symbolic Doodle single-accent ArtStyle and add visualMode style resolver rules`
2. **Commit 2:** `feat(ai): add SYMBOLIC_ABSTRACT storyboard, batch, extension, and panel image prompt builders`
3. **Commit 3:** `feat(renderer): bundle Patrick Hand Vietnamese font and support borderless TEXT_TOP/CENTER/BOTTOM doodle rendering`
4. **Commit 4:** `feat(web): support SYMBOLIC_ABSTRACT layout selector in Storyboard and ArtStyle form modal`
