# Kế Hoạch Kiến Trúc: Hệ Thống Đa Hướng Đi Kể Chuyện (`Story Directions`) & Cơ Chế AI Đề Xuất Hướng Đi

> **Trạng thái:** ✅ Đã hoàn tất triển khai  
> **Mục tiêu cốt lõi:**  
> 1. Tách hẳn **`Hướng đi kể chuyện (Story Direction)`** ra khỏi **`Phong cách vẽ (Art Style)`** thành 2 tầng độc lập (`Hướng đi × Phong cách`).  
> 2. Xây dựng **Direction Registry (kiến trúc Plugin)** hỗ trợ sẵn **6 hướng đi sáng tạo** và cho phép cắm thêm hướng đi mới trong tương lai chỉ bằng 1 file cấu hình.  
> 3. Bổ sung **Cơ chế Đề xuất Hướng đi (`Direction Recommendation`)** ngay khi bản thảo được thu thập / chấm điểm / chuyển thể — hiển thị điểm độ hợp (`fitScore: 0–100`) kèm lý do ngắn gọn **chỉ mang tính tham khảo như chấm điểm**, quyền lựa chọn cuối cùng 100% thuộc về người sáng tạo.

---

## 1. Kiến Trúc Tổng Thể: Tách Bạch 2 Tầng `Story Direction × Art Style`

### Vấn đề của thiết kế cũ
Trước đây `visualMode` (`CHARACTER_COMIC | SYMBOLIC_ABSTRACT`) nằm bên trong `ArtStyle.visualRules`. Điều này khiến "Trừu tượng tối giản" bị biến thành 1 phong cách vẽ đơn lẻ, trong khi bản chất nó là **một hướng đi kể chuyện** (quyết định cách viết kịch bản, cách chia khung, có khóa nhân vật hay không, và bố cục chữ) và hoàn toàn có thể vẽ bằng nhiều chất liệu khác nhau (bút mực 1 màu nhấn, màu nước loang, phấn bảng đen, cắt dán giấy...).

### Kiến trúc 2 tầng mới

```mermaid
flowchart TB
  RAW["1. Bản thảo về kho (RSS / Reddit / YouTube / Seed / Apify / Nhập tay)"]
  SCORE["2. AI Chấm điểm + Đề xuất Top 2 Hướng đi (fitScore 0-100 + lý do)\n(Chỉ gợi ý tham khảo — không ép buộc)"]
  PICK_DIR["3. Người dùng chốt HƯỚNG ĐI (Story Direction)\n(Mặc định highlight gợi ý cao nhất, tự do đổi bằng 1 click)"]
  ADAPT["4. Chuyển thể Bản thảo & Sinh Storyboard THEO HƯỚNG ĐI đã chọn\n(Khóa nhân vật / Chuỗi biểu tượng / Vật thể mỏ neo / Góc nhìn POV / Chat / Cẩm nang)"]
  PICK_STYLE["5. Chọn PHONG CÁCH VẼ (Art Style) tương thích với Hướng đi\n(Lọc tự động theo supportedDirections + nút 'Hiện mọi phong cách')"]
  RENDER["6. Sinh Prompt Ảnh + Render Chữ kết hợp (Luật Hướng đi + Chất liệu ArtStyle)"]

  RAW --> SCORE --> PICK_DIR --> ADAPT --> PICK_STYLE --> RENDER
```

| Tầng | Thực thể | Vai trò | Ai quyết định? |
| :--- | :--- | :--- | :--- |
| **Tầng 1: Hướng đi (`StoryDirection`)** | Thuộc về **Adaptation & Comic** (`Comic.direction`, `Story.metadata.adaptation.direction`) | Quyết định **cấu trúc nội dung**: cách chuyển thể bản thảo, có sinh/khóa nhân vật không, luật chia khung Storyboard, chế độ ô chọn trên từng khung (`cameraAngle` vs `textPlacement` vs `objectStage`), và cấu trúc prompt ảnh. | AI chấm `fitScore` gợi ý Top 2 → **Người dùng tự chọn**. |
| **Tầng 2: Phong cách vẽ (`ArtStyle`)** | Bảng `art_styles` (`visualRules.supportedDirections`) | Quyết định **thẩm mỹ thị giác**: chất liệu nét vẽ (`basePrompt`, `negativePrompt`), bảng màu, font chữ, kiểu viền/hộp chữ. Một Hướng đi có nhiều Phong cách vẽ. | Hệ thống lọc các style hợp Hướng đi → **Người dùng tự chọn**. |

---

## 2. Danh Mục 6 Hướng Đi Sáng Tạo (`StoryDirectionId`)

Toàn bộ 6 hướng đi được định nghĩa tập trung trong **Direction Registry** (`apps/api/src/modules/comics/directions/`):

| Mã Hướng đi (`StoryDirectionId`) | Tên hiển thị | Cần khóa nhân vật? | Chế độ khung (`panelSlotMode`) | Đặc trưng sinh nội dung & Khi nào AI đề xuất cao? |
| :--- | :--- | :---: | :--- | :--- |
| **`CHARACTER_COMIC`** | **Bám sát nhân vật** | Có (`true`) | `CAMERA_ANGLE` (`WIDE_SHOT`, `MEDIUM_SHOT`, `CLOSE_UP`...) | Khóa ngoại hình/trang phục 1–3 nhân vật xuyên suốt. Đề xuất cao khi truyện có **nhiều hành động, đối thoại trực tiếp, xung đột giữa các nhân vật rõ nét**. |
| **`SYMBOLIC_ABSTRACT`** | **Ẩn dụ & Trừu tượng** | Không (`false`) | `TEXT_PLACEMENT` (`TEXT_TOP`, `TEXT_CENTER`, `TEXT_BOTTOM`) | Mỗi khung là 1 ẩn dụ thị giác độc lập + 60–70% khoảng trắng + 1 màu điểm nhấn + chữ không khung. Đề xuất cao khi bài thiên về **độc thoại nội tâm, tản văn buồn, chiêm nghiệm, triết lý**. |
| **`POV_FIRST_PERSON`** | **Góc nhìn thứ nhất (POV)** | Không (`false`) *(chỉ khóa chi tiết đôi tay/đạo cụ)* | `POV_FRAMING` (`POV_HANDS`, `POV_ACROSS_TABLE`, `POV_WINDOW`, `POV_WALKING`, `POV_CLOSE_OBJECT`) | Toàn bộ khung nhìn qua đôi mắt người kể ("Tôi"). Không bao giờ lộ mặt người kể → **triệt tiêu 100% lỗi AI vẽ lệch mặt** mà cực kỳ điện ảnh. Đề xuất cao cho **tự sự ngôi thứ nhất, hồi ức hẹn hò/chia ly**. |
| **`SINGLE_OBJECT_TIMELINE`** | **Một vật thể qua thời gian** | Không (`false`) *(khóa 1 `anchorObject`)* | `TEXT_PLACEMENT` (`TEXT_TOP`, `TEXT_CENTER`, `TEXT_BOTTOM`) | Toàn bộ 8–12 khung xoay quanh **đúng 1 vật kỷ niệm / 1 góc không gian cố định** biến đổi theo thời gian & cảm xúc (VD: 2 đôi giày → 1 đôi; chiếc ghế đá qua 4 mùa). Đề xuất cao khi truyện có **vật kỷ niệm đắt giá & bước nhảy thời gian**. |
| **`TEXT_MESSAGE_DIARY`** | **Tin nhắn & Nhật ký màn hình** | Không (`false`) | `DIARY_SLIDE_TYPE` (`CHAT_SCREEN`, `UNSENT_NOTE`, `MOOD_ARTWORK`) | Kể chuyện qua dòng tin nhắn chưa gửi, cuộc hội thoại ngắn, màn hình ghi chú đêm khuya xen kẽ khung tranh tâm trạng. Đề xuất cao cho **thư chưa gửi (`unsentletters`), đoạn chat chia tay, tâm sự ngắn nửa đêm**. |
| **`LISTICLE_HEALING`** | **Lát cắt & Bài học chữa lành** | Không (`false`) | `TEXT_PLACEMENT` (`TEXT_TOP`, `TEXT_CENTER`, `TEXT_BOTTOM`) | Chuyển hóa câu chuyện/chủ đề thành chuỗi slide đúc kết độc lập (*"6 điều tôi học được sau lần buông tay ấy"*), mỗi khung 1 thông điệp sắc bén + 1 minh họa nhỏ. Đề xuất cao cho **bài tâm lý, tự chữa lành, đúc kết kinh nghiệm (kéo Save/Bookmark mạnh)**. |

---

## 3. Cơ Chế Đề Xuất Hướng Đi (`Direction Recommendation Engine`)

Thiết kế đúng tinh thần **"Chỉ đề xuất tham khảo giống chấm điểm — Lựa chọn là của người dùng"**:

### 3.1. Cấu trúc dữ liệu đề xuất (`DirectionRecommendationDto`)
Mỗi bản thảo sau khi chấm điểm sẽ có mảng **Top 2–3 hướng đi phù hợp nhất** (lưu trong `Story.metadata.discovery.score.directionRecommendations`):

```ts
export const StoryDirectionEnum = z.enum([
  "CHARACTER_COMIC",
  "SYMBOLIC_ABSTRACT",
  "POV_FIRST_PERSON",
  "SINGLE_OBJECT_TIMELINE",
  "TEXT_MESSAGE_DIARY",
  "LISTICLE_HEALING",
]);

export type StoryDirectionId = z.infer<typeof StoryDirectionEnum>;

export const DirectionRecommendationItemSchema = z.object({
  direction: StoryDirectionEnum,
  fitScore: z.number().int().min(0).max(100), // Điểm độ hợp (0 - 100)
  reason: z.string().min(1).max(240),         // Lý do ngắn gọn 1 câu tiếng Việt
});
```

### 3.2. Hai lớp chấm độ hợp (AI Scoring + Heuristic Fallback tức thì)
1. **Lớp 1 — AI Scoring (`story-scoring.prompt.ts` v2.0 & `viral-trend-synthesis.prompt.ts`):**
   - Trong cùng 1 lần gọi AI chấm điểm bản thảo sẵn có (**không tốn thêm bất kỳ request AI mới nào**), prompt yêu cầu AI trả thêm `directionRecommendations` (Top 2 hướng đi có `fitScore` cao nhất + 1 câu giải thích vì sao hợp với bản thảo này).
   - Với `ViralTrendBrief` (Apify Trend Radar): mở rộng `recommendedVisualMode` để nhận cả 6 mã `StoryDirectionId` (tương thích ngược với dữ liệu cũ).
2. **Lớp 2 — Heuristic Fallback (`direction-recommender.util.ts` — 0ms, 0đ):**
   - Dành cho các truyện cũ đã chấm điểm từ trước (chưa có `directionRecommendations`) hoặc truyện vừa dán tay chưa kịp chạy worker AI:
   - Phân tích nhanh văn bản (tỷ lệ hội thoại `"..."` / gạch đầu dòng `-`, mật độ đại từ ngôi thứ nhất *"tôi / mình / em"*, từ khóa vật kỷ niệm/thời gian *"năm ấy / chiếc / hộp / nhẫn / lá thư / tin nhắn"*, độ dài văn bản, cấu trúc liệt kê):
     - Nhiều lời thoại + >= 2 nhân vật → gợi ý `CHARACTER_COMIC` & `POV_FIRST_PERSON`.
     - Ngôi thứ nhất độc thoại + ngắn/trung bình + ít thoại → gợi ý `SYMBOLIC_ABSTRACT` & `POV_FIRST_PERSON`.
     - Nhắc nhiều tới tin nhắn / cuộc gọi / lá thư chưa gửi → gợi ý `TEXT_MESSAGE_DIARY` & `SYMBOLIC_ABSTRACT`.
     - Có vật thể lặp lại + mốc thời gian → gợi ý `SINGLE_OBJECT_TIMELINE`.
     - Dạng chiêm nghiệm / bài học rút ra → gợi ý `LISTICLE_HEALING` & `SYMBOLIC_ABSTRACT`.
   - Nhờ lớp fallback này, **100% truyện trong kho (kể cả truyện cũ) đều có ngay huy hiệu gợi ý hướng đi** mà không bắt người dùng bấm chấm điểm lại toàn bộ DB.

### 3.3. Cách hiển thị gợi ý trên UI (Tinh tế, không áp đặt)
- **Trong `02 Săn truyện → Hộp duyệt` (`CandidateDetailPane.tsx` & danh sách bên trái):**
  - Ngay dưới 4 ô điểm AI (`TỔNG · HOOK · HÌNH ẢNH · CẢM XÚC`), hiển thị dải **`ĐỀ XUẤT HƯỚNG ĐI`** gồm 2 thẻ nhỏ:
    - Ví dụ: `[Ẩn dụ trừu tượng · 92]` `[Góc nhìn POV · 84]` kèm dòng giải thích 1 câu bên dưới.
- **Trong `03 Kho truyện → Chi tiết bản thảo` (`StoryDetailPage.tsx`):**
  - Hiển thị lưới **6 thẻ Hướng đi**. Thẻ nào nằm trong Top đề xuất của AI sẽ có nhãn nhỏ góc trên **`GỢI Ý · 92%`** (màu vermilion) và hover/dòng phụ hiện lý do của AI.
  - Khi mở trang lần đầu, hệ thống có thể chọn sẵn hướng đi có `fitScore` cao nhất (hoặc giữ hướng đi người dùng đã lưu ở `metadata.adaptation.targetDirection`), nhưng **người dùng click chọn bất kỳ thẻ nào trong 6 thẻ đều được ngay lập tức**.

---

## 4. Thiết Kế Database & Migration Nhẹ Nhàng (100% Tương Thích Ngược)

### 4.1. Thay đổi trong `apps/api/prisma/schema.prisma`
Chỉ thêm **1 cột duy nhất có giá trị mặc định** vào bảng `Comic` để lọc/quản lý dễ dàng trong Xưởng Comic:

```prisma
model Comic {
  id         String      @id @default(uuid()) @db.Uuid
  storyId    String      @db.Uuid
  artStyleId String      @db.Uuid
  direction  String      @default("CHARACTER_COMIC") @db.VarChar(40)
  title      String      @db.VarChar(500)
  status     ComicStatus @default(DRAFT)
  ...
  @@index([direction, createdAt])
}
```
- **Migration SQL:** `ALTER TABLE "comics" ADD COLUMN "direction" VARCHAR(40) NOT NULL DEFAULT 'CHARACTER_COMIC'; CREATE INDEX "comics_direction_createdAt_idx" ON "comics"("direction", "createdAt");`
- **Tự động chuẩn hóa dữ liệu cũ trong `PrismaService.onModuleInit()`:**
  - Mọi Comic cũ đang gắn với ArtStyle có `visualRules.visualMode === "SYMBOLIC_ABSTRACT"` sẽ được tự động cập nhật `direction = "SYMBOLIC_ABSTRACT"`.
  - Cập nhật `visualRules.supportedDirections` cho các ArtStyle mặc định và seed thêm **2 phong cách vẽ tối giản mới** để hướng `SYMBOLIC_ABSTRACT` / `SINGLE_OBJECT_TIMELINE` / `LISTICLE_HEALING` có nhiều lựa chọn nét vẽ ngay lập tức:
    1. `hand-drawn-slice-of-life` (*Nét Vẽ Tay Đời Thường*) → `supportedDirections: ["CHARACTER_COMIC", "POV_FIRST_PERSON", "SINGLE_OBJECT_TIMELINE"]`
    2. `editorial-black-ink` (*Mực Đen Báo Chí*) → `supportedDirections: ["CHARACTER_COMIC", "POV_FIRST_PERSON", "SYMBOLIC_ABSTRACT", "SINGLE_OBJECT_TIMELINE"]`
    3. `warm-watercolor-memory` (*Màu Nước Ký Ức*) → `supportedDirections: ["CHARACTER_COMIC", "POV_FIRST_PERSON", "SINGLE_OBJECT_TIMELINE", "LISTICLE_HEALING"]`
    4. `symbolic-doodle-single-accent` (*Doodle Mực Đen · 1 Màu Điểm Nhấn*) → `supportedDirections: ["SYMBOLIC_ABSTRACT", "SINGLE_OBJECT_TIMELINE", "TEXT_MESSAGE_DIARY", "LISTICLE_HEALING"]`
    5. *(Seed mới)* `chalkboard-minimal-sketch` (*Phác Thảo Chì Than Giấy Nhám*) → `supportedDirections: ["SYMBOLIC_ABSTRACT", "POV_FIRST_PERSON", "SINGLE_OBJECT_TIMELINE", "LISTICLE_HEALING"]`
    6. *(Seed mới)* `pastel-wash-minimal` (*Màu Nước Loang Tối Giản*) → `supportedDirections: ["SYMBOLIC_ABSTRACT", "TEXT_MESSAGE_DIARY", "LISTICLE_HEALING", "SINGLE_OBJECT_TIMELINE"]`

---

## 5. Thiết Kế Chi Tiết Backend (`apps/api`)

### 5.1. Module `DirectionRegistry` (`apps/api/src/modules/comics/directions/`)
Tạo cấu trúc thư mục chuẩn plugin:
- `apps/api/src/modules/comics/directions/story-direction.types.ts`:
  ```ts
  export interface StoryDirectionDefinition {
    id: StoryDirectionId;
    name: string;
    tagline: string;
    description: string;
    bestFor: string;
    requiresCharacters: boolean;
    panelSlotMode: "CAMERA_ANGLE" | "TEXT_PLACEMENT" | "POV_FRAMING" | "DIARY_SLIDE_TYPE";
    slotOptions: Array<{ value: string; label: string }>;
    defaultSlotValue: string;
    defaultRenderRules: {
      borderStyle?: "sketchy-ink" | "clean-solid" | "none";
      boxStyle?: "sketchy-rect" | "clean-double" | "rounded-card" | "subtitle-bar" | "none";
      preserveWhitespace?: boolean;
      fontSize?: number;
    };
    buildAdaptationInstruction(): string;
    buildStoryboardSystemPrompt(params: { targetPanelCount: number; language: string; accentColorName: string }): string;
    buildPanelImageGuidance(panel: { panelNumber: number; cameraAngle?: string | null; sceneDescription?: string | null; actionDescription?: string | null; expressionDescription?: string | null; background?: string | null }): string;
  }
  ```
- `apps/api/src/modules/comics/directions/direction-registry.ts`:
  - Chứa đủ 6 definition cho 6 hướng đi + hàm `getStoryDirection(id?)` (luôn fallback an toàn về `CHARACTER_COMIC` nếu id lạ) + `listStoryDirections()`.
- `apps/api/src/modules/comics/directions/direction-recommender.util.ts`:
  - Hàm thuần TypeScript `computeHeuristicDirectionRecommendations(story)` trả về Top 2 `{ direction, fitScore, reason }` khi bài chưa có kết quả gợi ý từ LLM.

### 5.2. Sinh nội dung Bản thảo (Adaptation) theo Hướng đi đã chọn
- Mở rộng `AdaptStoryRequestSchema` & `GET /api/v1/stories/:id/adaptation-prompt` nhận thêm `direction?: StoryDirectionId` (lưu `targetDirection` vào `Story.metadata.adaptation.targetDirection`):
  - Nếu chọn **`CHARACTER_COMIC`**: sinh `characters` đầy đủ ngoại hình & quần áo cố định.
  - Nếu chọn **`SYMBOLIC_ABSTRACT`**: `characters: []`, phần `emotionalBeats` tập trung vào **chuỗi hình ảnh ẩn dụ + gợi ý 1 màu điểm nhấn cảm xúc**.
  - Nếu chọn **`POV_FIRST_PERSON`**: chỉ tạo nhân vật phụ (nếu xuất hiện trước mắt người kể), mô tả bối cảnh dưới góc nhìn đôi mắt & đôi bàn tay người kể.
  - Nếu chọn **`SINGLE_OBJECT_TIMELINE`**: xác định **1 vật thể/không gian mỏ neo (`anchorObject`)** đặt trong `coreConflict`/`emotionalBeats` và mô tả sự biến đổi của vật đó qua từng giai đoạn.
  - Nếu chọn **`TEXT_MESSAGE_DIARY`**: chia nhịp giữa các khung tin nhắn/ghi chú chưa gửi và khung tranh tâm trạng.
  - Nếu chọn **`LISTICLE_HEALING`**: chuyển câu chuyện thành mở đầu đồng cảm + chuỗi bài học/lát cắt độc lập + lời kết chữa lành.

### 5.3. Sinh Storyboard, Prompt Vẽ Tranh & Render theo `(Comic.direction + Comic.artStyle)`
- **`CreateComicSchema` & `ComicsService.create()` + `PATCH /api/v1/comics/:id/direction`:**
  - Lưu `direction` vào `Comic.direction` (cho phép đổi hướng đi của Comic khi chưa duyệt/hoặc khi muốn tạo Version Storyboard mới theo hướng đi khác!).
- **Tất cả 4 luồng sinh nội dung đọc `comic.direction` làm nguồn sự thật chính (`Single Source of Truth`)** (chỉ fallback sang `artStyle.visualRules.visualMode` cho dữ liệu legacy):
  1. `ComicVersionsService.getStoryboardPrompt` & `ComicGenerationProcessor` → lấy `getStoryDirection(comic.direction).buildStoryboardSystemPrompt(...)`.
  2. `PromptBuilderService.buildPanelPrompt` → kết hợp `artStyle.basePrompt` (chất liệu nét vẽ) + `directionDef.buildPanelImageGuidance(panel)` (bố cục & luật hướng đi).
  3. `PanelUploadService.getVersionBatchPrompt` & `getVersionExtensionJob` → áp dụng luật của `comic.direction` (VD: `CHARACTER_COMIC` khóa nhân vật; `POV_FIRST_PERSON` cấm lộ mặt người kể, luôn vẽ góc nhìn thứ nhất; `SINGLE_OBJECT_TIMELINE` khóa chặt 1 vật thể mỏ neo qua các khung; `SYMBOLIC_ABSTRACT` & `LISTICLE_HEALING` giữ khoảng trắng + bố cục chữ `TEXT_TOP/CENTER/BOTTOM`; `TEXT_MESSAGE_DIARY` hỗ trợ khung màn hình tin nhắn/ghi chú tối giản).
  4. `resolveStyleFromArtStyle(artStyle, comicDirection)` trong `style-resolver.util.ts` → merge `directionDef.defaultRenderRules` với `artStyle.visualRules` (ưu tiên tùy chỉnh rõ ràng của ArtStyle, đồng thời đảm bảo các hướng `TEXT_PLACEMENT` luôn hỗ trợ đặt vị trí chữ linh hoạt trên/giữa/dưới).
- **Mở rộng `CameraAngleEnum` trong `storyboard.dto.ts`:**
  - Hỗ trợ tập giá trị hợp lệ của tất cả `panelSlotMode`:
    - Góc máy chuẩn: `WIDE_SHOT`, `MEDIUM_SHOT`, `CLOSE_UP`, `OVER_SHOULDER`, `TOP_DOWN`
    - Bố cục chữ: `TEXT_TOP`, `TEXT_CENTER`, `TEXT_BOTTOM`
    - Góc nhìn POV: `POV_HANDS`, `POV_ACROSS_TABLE`, `POV_WINDOW`, `POV_WALKING`, `POV_CLOSE_OBJECT`
    - Khung nhật ký/tin nhắn: `CHAT_SCREEN`, `UNSENT_NOTE`, `MOOD_ARTWORK`

---

## 6. Thiết Kế Giao Diện Frontend (`apps/web` — Chuẩn Darkroom & Archival Print)

### 6.1. `02 Săn truyện → Hộp duyệt` (`CandidateDetailPane.tsx`)
- Ngay dưới lưới 4 điểm AI (`TỔNG · HOOK · HÌNH ẢNH · CẢM XÚC`), thêm khối gọn gàng **`GỢI Ý HƯỚNG ĐI KỂ CHUYỆN`**:
  - Hiện 2 huy hiệu vuông góc (`0px` radius): ví dụ **`ẨN DỤ TRỪU TƯỢNG · 92`** và **`GÓC NHÌN POV · 84`**, kèm 1 dòng lý do ngắn của AI.
  - Có dòng chú thích nhỏ `Gợi ý tự động · Bạn sẽ chọn hướng đi chính thức ở bước Biên tập / Tạo Comic`.

### 6.2. `03 Kho truyện → Hồ sơ bản thảo` (`StoryDetailPage.tsx`)
- **Ở thẻ `01 CHUYỂN THỂ`:**
  - Thêm dải chọn **`Hướng chuyển thể kịch bản`** (6 nút/thẻ gọn gàng, thẻ nào được AI đề xuất sẽ đính kèm điểm `GỢI Ý 92%`).
  - Khi người dùng chọn hướng đi không cần khóa nhân vật (như `SYMBOLIC_ABSTRACT`, `SINGLE_OBJECT_TIMELINE`, `LISTICLE_HEALING`), khu vực `Nhân vật (Cast)` tự thu gọn kèm ghi chú *"Hướng đi này không bắt buộc khóa nhân vật cố định (vẫn có thể mở rộng nếu muốn)"* giúp màn hình cực thoáng.
- **Ở thẻ `02 KHỞI TẠO COMIC` (Luồng 2 bước đúng yêu cầu):**
  1. **Bước 1 — Chọn Hướng đi (`Story Direction`):** Lưới thẻ chọn 1 trong 6 hướng đi (tự đồng bộ từ hướng vừa chọn ở thẻ `01 Chuyển thể`, kèm huy hiệu `GỢI Ý XX%` để dễ tham khảo).
  2. **Bước 2 — Chọn Phong cách vẽ (`Art Style`) cho hướng đi đó:**
     - Tự động lọc danh sách `ArtStyle` tương thích với Hướng đi đang chọn (`supportedDirections`).
     - Có nút tick nhỏ **`Hiện tất cả phong cách (kể cả khác nhóm)`** phòng khi bạn muốn thử nghiệm phá cách.

### 6.3. `04 Xưởng Comic` (`ComicsLibraryPage.tsx`, `ComicWorkspaceLayout`, `StoryboardPage.tsx`, `ArtworkPage.tsx`)
- **Thư viện Comic (`ComicsLibraryPage.tsx`):** Thêm dropdown lọc theo **Hướng đi** + gắn tag Hướng đi trên từng thẻ Comic.
- **Header Xưởng Comic & `StoryboardPage.tsx`:**
  - Hiển thị rõ cả 2 thông tin độc lập: **`Hướng đi: [Dropdown đổi hướng đi]`** và **`Phong cách vẽ: [Dropdown đổi ArtStyle tương thích]`**.
  - Dropdown trên từng khung tranh (`panelSlotMode`) tự động đổi danh sách lựa chọn khớp với Hướng đi của Comic (`CAMERA_ANGLE` vs `TEXT_PLACEMENT` vs `POV_FRAMING` vs `DIARY_SLIDE_TYPE`).
- **`05 Phong cách` (`ArtStyleFormModal.tsx`):**
  - Thay dropdown `Chế độ kể chuyện` đơn lẻ cũ bằng **nhóm checkbox đa chọn `Tương thích với các Hướng đi (supportedDirections)`** — cho phép bạn gắn 1 phong cách vẽ mới cho 1, 2 hoặc cả 6 hướng đi tùy ý!

---

## 7. Danh Sách File Cần Tạo / Chỉnh Sửa & Lộ Trình 5 Commit

### Lộ trình 5 Commit sạch sẽ cho Carbon thực thi

1. **Commit 1 — Database, Schema & Direction Registry (Lõi 6 Hướng đi + Heuristic Recommender)**
   - `apps/api/prisma/schema.prisma` + tạo migration `add_comic_direction`
   - `apps/api/src/database/prisma.service.ts` *(backfill `Comic.direction` cũ + cập nhật `supportedDirections` + seed thêm 2 ArtStyle tối giản mới)*
   - `apps/api/src/modules/comics/directions/story-direction.types.ts` *(mới)*
   - `apps/api/src/modules/comics/directions/direction-registry.ts` *(mới — đủ 6 hướng đi)*
   - `apps/api/src/modules/comics/directions/direction-recommender.util.ts` *(mới — heuristic fallback 0ms)*
   - `apps/api/src/schemas/comic/create-comic.dto.ts` & `apps/api/src/schemas/comic/storyboard.dto.ts`

2. **Commit 2 — AI Recommendation Engine trong Scoring, Trend Radar & Direction-Aware Story Adaptation**
   - `apps/api/src/schemas/story/discovery.dto.ts` & `apps/api/src/schemas/story/adaptation.dto.ts`
   - `apps/api/src/modules/ai/prompts/story-scoring.prompt.ts` *(trả thêm `directionRecommendations` Top 2 + `fitScore` + `reason`)*
   - `apps/api/src/modules/ai/prompts/story-adaptation.prompt.ts` *(chuyển thể bản thảo theo `direction` được chọn)*
   - `apps/api/src/modules/ai/providers/fallback-llm.provider.ts`
   - `apps/api/src/modules/stories/stories.controller.ts`, `stories.service.ts`, `apps/api/src/queue/story-adaptation.processor.ts`
   - `apps/api/src/modules/discovery/discovery-candidates.service.ts` *(gắn heuristic fallback cho bài chưa có `directionRecommendations`)*

3. **Commit 3 — Direction-Driven Storyboard, Image Prompts & Style Resolver**
   - `apps/api/src/modules/comics/comics.controller.ts` *(thêm `GET /comics/directions` & `PATCH /comics/:id/direction`)*
   - `apps/api/src/modules/comics/comics.service.ts` & `comic-versions.service.ts`
   - `apps/api/src/queue/comic-generation.processor.ts`
   - `apps/api/src/modules/images/prompt-builder.service.ts` & `panel-upload.service.ts`
   - `apps/api/src/modules/renderer/style-resolver.util.ts` & `comic-renderer.service.ts`

4. **Commit 4 — Giao diện Web: Đề xuất Hướng đi, Chọn `Hướng đi → Phong cách`, và Lọc theo Hướng đi**
   - `apps/web/src/features/comics/config/story-directions.ts` *(mới)*
   - `apps/web/src/features/comics/types.ts`, `apps/web/src/shared/types/story.ts`, `apps/web/src/features/comics/api/comics.api.ts`, `apps/web/src/features/stories/api/stories.api.ts`
   - `apps/web/src/features/discovery/components/CandidateDetailPane.tsx` *(huy hiệu gợi ý hướng đi + `fitScore`)*
   - `apps/web/src/features/stories/pages/StoryDetailPage.tsx` *(chọn Hướng đi có gắn badge `GỢI Ý XX%` → lọc ArtStyle tương thích)*
   - `apps/web/src/features/comics/pages/ComicsLibraryPage.tsx`, `StoryboardPage.tsx`, `ComicWorkspaceHeader`
   - `apps/web/src/features/art-styles/components/ArtStyleFormModal.tsx` *(checkbox đa chọn `supportedDirections`)*

5. **Commit 5 — Unit Tests & Kiểm chứng Typecheck**
   - `apps/api/test/unit/story-directions.spec.ts` *(mới)*:
     - Test `DirectionRegistry` trả đủ cấu hình & prompt cho cả 6 hướng đi.
     - Test `computeHeuristicDirectionRecommendations` gợi ý đúng hướng đi cho từng mẫu truyện (nhiều thoại vs độc thoại nội tâm vs tin nhắn vs vật kỷ niệm) với `fitScore` hợp lệ `0..100`.
     - Test tách tầng `(direction + artStyle)` trong `PromptBuilderService` & `resolveStyleFromArtStyle` (1 hướng đi kết hợp được nhiều ArtStyle khác nhau).
   - Chạy pass toàn bộ `pnpm --filter @storycanvas/api test -- test/unit`, `pnpm typecheck:api`, `pnpm typecheck:web`.
