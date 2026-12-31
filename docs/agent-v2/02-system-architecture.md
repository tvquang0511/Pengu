# 02 · Thiết kế Kiến trúc `Pengu Agent v2` (Hybrid Spine + Agentic Studio)

> **Triết lý thiết kế cốt lõi:** *"Tất định ở quy trình, Thông minh ở nội dung & hội thoại."*
> Những bước tuần tự cố định phải chạy bằng **State Machine TypeScript (`0ms` độ trễ điều phối, `0%` sai sót gọi hàm)**; chỉ gọi LLM điều phối ở **đầu phiên (hiểu ý định & chọn bài)** và **khi người dùng Chat yêu cầu tinh chỉnh tự do**.

---

## 1. Tổng quan 3 Khối Kiến trúc của `Pengu Agent v2`

*(Xem bản vẽ trực quan tương tác tại [04-visual-blueprint.html](file:///d:/projects/story-canvas/docs/agent-v2/04-visual-blueprint.html)).*

1. **Khối 1 — `AgentIntentCompiler` (Bộ Biên dịch Ý định Đầu phiên):**
   - Chạy **đúng 1 lần** khi khởi tạo nhiệm vụ.
   - Kết hợp **Rule Parser (`0ms`)** + **Fast JSON LLM (`< 3s`)** để biến yêu cầu tự nhiên của người dùng thành bản kế hoạch thực thi bất biến `CompiledExecutionPlan`.
   - Đảm bảo luật ưu tiên tuyệt đối: **`Yêu cầu cụ thể của User` > `Persona đã chọn` > `Brand Kit mặc định`**.
2. **Khối 2 — `DeterministicPipelineRunner` (Xương sống Sản xuất Tất định 8 Chặng):**
   - Thực thi tuần tự từ `RESOLVE_STORY` → `PUBLISH_AND_FINISH` mà không tốn thêm bất kỳ cuộc gọi `AGENT_PLANNER` trung gian nào.
   - Hỗ trợ tạm dừng bền vững (`WAITING_ASYNC` cho Apify / Ảnh AI, `WAITING_EXTENSION` cho Chrome Extension Bridge, `WAITING_APPROVAL` cho Checkpoint người duyệt) và **chạy lại chính xác tại chặng bị lỗi** (`failedAtStage`).
3. **Khối 3 — `AgenticRevisionLoop` (Nhánh Hội thoại Tinh chỉnh khi User Chat):**
   - Kích hoạt khi người dùng gửi tin nhắn vào ô chat (`POST /api/v1/agent/runs/:id/message`).
   - Chỉ nạp **5 công cụ tinh chỉnh chuyên biệt** (thay vì 17 công cụ) giúp LLM phản hồi cực nhanh và chọn đúng thao tác sửa 100%.

---

## 2. Thiết kế Chi tiết Từng Thành phần

### 2.1. `CompiledExecutionPlan` & Bộ Biên dịch Ý định (`AgentIntentCompiler`)

Cấu trúc dữ liệu chuẩn được biên dịch ngay ở giây đầu tiên và lưu vào `AgentRun.stateJson.plan`:

```typescript
export interface CompiledExecutionPlan {
  intent: "PRODUCE_COMIC" | "DISCOVERY_TRIAGE";
  sourceMode:
    | "ATTACHED_STORY"       // Người dùng đã đính kèm sẵn 1 truyện
    | "RAW_PASTED_TEXT"      // Người dùng dán thẳng cốt truyện dài vào ô lệnh
    | "APIFY_FRESH_SCAN"     // Người dùng yêu cầu cào dữ liệu mới bằng Apify
    | "APIFY_EXISTING_TREND" // Lấy từ Viral Trend Apify đã có sẵn
    | "BEST_INBOX_CANDIDATE";// Tự chọn bài điểm cao/phù hợp nhất trong Hộp duyệt
  targetPanelCount: number;  // Khóa cứng theo số User gõ (VD: 4) -> Persona -> BrandKit
  direction: string;         // Khóa theo User -> Persona -> Gợi ý AI của truyện -> BrandKit
  includeTextInImage: boolean;
  editorialNotes: string;    // Yêu cầu riêng về giọng văn, cái kết, chi tiết cần nhấn mạnh
  selectionQuery?: string;   // Tiêu chí chọn bài nếu user yêu cầu chủ đề cụ thể (VD: "tình cảm cha con")
}
```

**Cơ chế trích xuất 2 lớp chống sai sót:**
- **Lớp 1 (Deterministic Extractor — `0ms`):** Tách riêng văn bản gốc user gõ (`rawUserPrompt`, chưa ghép chuỗi Persona!). Quét biểu thức tiếng Việt `(\d{1,2})\s*(khung|ô|slide|trang)` → nếu khớp (trong khoảng `3..16`), khóa cứng `targetPanelCount` ngay lập tức! Nếu `rawUserPrompt` dài trên 350 ký tự và có mạch tự sự → nhận diện `RAW_PASTED_TEXT`. Nếu có từ khóa `"apify"` + (`"cào"` / `"quét"` / `"mới"` / `"trigger"`) → khóa `APIFY_FRESH_SCAN`.
- **Lớp 2 (Semantic Mini-Call — tùy chọn khi prompt có yêu cầu chọn lọc/biên tập):** Gọi LLM nhanh với schema JSON 4 trường gọn nhẹ để rút `editorialNotes` và `selectionQuery` truyền xuống cho bước Chọn bài & Viết Storyboard.

---

### 2.2. Xương sống Sản xuất Tất định 8 Chặng (`DeterministicPipelineRunner`)

Mỗi chặng hoàn thành đều tự động ghi 1 bản ghi `AgentStep` chuẩn (để tính `Pengu Credits` và hiển thị lên dòng hội thoại tiếng Việt) rồi chuyển thẳng sang chặng kế tiếp:

| Chặng (`Stage`) | Hành động Thực thi | Điều kiện Chuyển / Tạm dừng |
| :--- | :--- | :--- |
| **`01_RESOLVE_SOURCE`** | - `ATTACHED_STORY`: Kiểm tra `storyId`.<br/>- `RAW_PASTED_TEXT`: Tạo `Story` mới từ văn bản.<br/>- `APIFY_FRESH_SCAN`: Gọi `triggerSourceRun` → ngủ `WAITING_ASYNC` (poll mỗi `20s`) → xong thì chọn Trend phù hợp nhất & Remix thành `Story`.<br/>- `BEST_INBOX_CANDIDATE`: Lọc bài điểm cao nhất khớp `selectionQuery` (nếu rỗng tự quét nguồn miễn phí trước). | Có `storyId` hợp lệ → sang `02_PREPARE_STORY`. |
| **`02_PREPARE_STORY`** | Nếu `language !== "vi"` → dịch sang tiếng Việt (`STORY_LOCALIZE`). Chạy chuyển thể (`STORY_ADAPT`) với đúng `plan.targetPanelCount` & `plan.direction`. **Đồng bộ ghi danh sách nhân vật vào bảng `characters` trong DB.** | Bản thảo & Nhân vật đã lưu → sang `03_WRITE_STORYBOARD`. |
| **`03_WRITE_STORYBOARD`** | Chọn `ArtStyle` khớp `plan.direction` (ưu tiên `BrandKit`), tạo `Comic` + `ComicVersion` + `Panels` (bọc `IdempotencyService`), truyền kèm `plan.editorialNotes`. | Đã tạo đủ khung → sang `04_LINT_AND_AUTOFIX`. |
| **`04_LINT_AND_AUTOFIX`** | Chạy `StoryboardLinterService.lintVersion(mode="full")`. Nếu `passed === false` (`score < 80` hoặc `errorCount > 0`), **tự động chạy `autoFixVersion` tối đa 2 vòng** bằng vòng lặp code chắc chắn 100%. | Nếu `autonomyMode === "COPILOT_CHECKPOINTS"` → dừng `WAITING_APPROVAL (STORYBOARD)`. Ngược lại sang `05_DISPATCH_ARTWORK`. |
| **`05_DISPATCH_ARTWORK`** | - Nếu `API_AUTO`: Đẩy các khung thiếu ảnh vào `ImageQueueService` → ngủ `WAITING_ASYNC` (poll `15s → 25s`).<br/>- Nếu `PAUSE_FOR_WEB_EXTENSION`: Gọi **`ExtensionBridgeService.publishExtensionJob`** (dùng đúng hàm `getVersionExtensionJob`) → dừng `WAITING_APPROVAL (ARTWORK_EXTENSION)` và tự thức dậy ngay khi đủ `N/N` ảnh! | Tất cả `N/N` khung đã có `PANEL_IMAGE` → sang `06_RENDER_SLIDES`. |
| **`06_RENDER_SLIDES`** | Gọi `ComicRendererService.renderComicVersion` xuất trọn bộ PNG `1080×1350` (bọc `IdempotencyService`). | Đã xuất đủ `COMIC_PAGE` → sang `07_WRITE_CAPTIONS`. |
| **`07_WRITE_CAPTIONS`** | Gọi `PublishPackageService.generateSmartCaption` cho `FACEBOOK` và `INSTAGRAM` theo đúng `BrandKit` & `plan.editorialNotes`. | Nếu `autonomyMode !== "FULL_AUTONOMOUS"` (hoặc Linter `< 80`) → dừng `WAITING_APPROVAL (PUBLISH)`. Ngược lại sang `08_PUBLISH_AND_FINISH`. |
| **`08_PUBLISH_AND_FINISH`** | Nếu có tài khoản MXH mặc định/được chọn → tạo lệnh `SocialPublishService.createPublishJobs` (chống đăng trùng). Ghi `finalSummary` và đóng phiên `COMPLETED`. | Kết thúc hoàn chỉnh. |

---

### 2.3. Nhánh Hội thoại Tinh chỉnh (`AgenticRevisionLoop`)

Khi người dùng gõ vào ô chat bên trái (VD: *"Đổi lời khung 4 sâu lắng hơn rồi vẽ lại khung 2 giúp tôi"*):
1. Endpoint `POST /api/v1/agent/runs/:id/message` đặt `state.mode = "REVISION_LOOP"` và đẩy tick.
2. `AgentLlmClient` chỉ nạp **5 tool gọn nhẹ**:
   - `revise_storyboard_panels` (sửa lời dẫn, thoại, mô tả cảnh, prompt vẽ của khung bất kỳ)
   - `regenerate_specific_panels` (vẽ lại riêng các khung chỉ định qua API hoặc bắn gói lẻ sang Chrome Extension)
   - `render_comic_slides` (chế bản lại slide PNG sau khi sửa chữ hoặc vẽ lại ảnh)
   - `generate_platform_captions` (viết lại caption theo yêu cầu mới)
   - `finish_revision_and_wait_review` (báo cáo tóm tắt những gì vừa sửa và trả về trạng thái `WAITING_APPROVAL` để người dùng xem ngay trên Cột Phải).

---

### 2.4. Hạ tầng Chống Đứt Gãy (`Queue Isolation` + `ResilientLlmGateway` + `Sanitized Schemas`)

1. **Cô lập Hàng đợi theo Môi trường (`Queue Namespace Isolation`):**
   - Tên queue được phân tách rõ:
     - Trên máy Local (`NODE_ENV !== "production"`): `agent-orchestrator-local-${os.hostname()}` (hoặc theo biến `AGENT_QUEUE_NAMESPACE` trong `.env`).
     - Trên Render Production (`NODE_ENV === "production"`): `agent-orchestrator-prod`.
   - **Tác dụng:** Dù Local và Production dùng chung 1 tài khoản Upstash Redis, máy bạn tạo phiên chạy nào thì **100% chính máy bạn xử lý phiên đó**, không bao giờ bị server từ xa bốc mất job nữa!
2. **Tối ưu Tốc độ `Qwen-27B` & Tự động Trượt Provider (`Fast Failover`):**
   - Với các lệnh gọi JSON điều phối ngắn tới model họ Qwen trên vLLM, thêm `chat_template_kwargs: { enable_thinking: false }` và giới hạn timeout hợp lý (`35s` khi có key dự phòng Gemini, `75s` cho bước viết Storyboard dài).
   - Khi key chính gặp `Timeout` hoặc `HTTP 429/5xx`, tự động trượt mềm sang key LLM còn lại trong kho BYOK ngay trong cùng chặng đó mà không làm gãy phiên chạy.
3. **Chuẩn hóa `optionalUuidSchema` & `optionalStringSchema`:**
   - Bọc toàn bộ tham số của Tools bằng bộ tiền xử lý tự động biến `""`, `"null"`, `"undefined"`, `"default"` thành `undefined` trước khi kiểm tra UUID — chấm dứt vĩnh viễn lỗi `Invalid UUID`.

---

### 2.5. Cầu nối `Extension Bridge v2` & Giao diện Thời gian thực (`Live Observability UX`)

1. **Sửa & Nâng cấp `ExtensionBridgeService`:**
   - Dùng `panelUpload.getVersionExtensionJob(comicId, versionId, includeTextInImage)` để tạo gói `panels[]` đầy đủ 100%.
   - Theo dõi `lastHeartbeatAt` mỗi khi Chrome Extension mở kết nối SSE hoặc gọi `pending-job` → xuất trạng thái `extensionOnline: boolean` (Online nếu có kết nối SSE sống hoặc ping `< 45 giây`).
   - Thêm endpoint `POST /api/v1/agent/runs/:id/dispatch-extension` để người dùng có thể bấm nút **`Gửi lại lệnh vẽ sang Chrome Extension`** bất cứ lúc nào trên giao diện.
2. **Hiển thị Bước Đang Chạy Trực Tiếp (`Live Active Step` + Đồng hồ đếm giây):**
   - Trước khi bắt đầu mỗi chặng, Harness cập nhật `stateJson.activeTask = { stage, label: "Đang phân cảnh kịch bản Storyboard (4 khung)...", startedAt }`.
   - Giao diện `07 Agent` hiển thị ngay thẻ hoạt động đang chạy ở cuối luồng chat với bộ đếm thời gian thực (`Đang chạy · 12s`), xóa bỏ hoàn toàn khoảng lặng mù.
3. **Thẻ Phục hồi Lỗi Thông Minh (`1-Click Provider Switch & Resume`):**
   - Nếu một chặng dừng do lỗi AI, hộp cảnh báo trên `07 Agent` hiển thị rõ: *"Chặng `Viết Storyboard` bị quá thời gian chờ trên `FIT-AI Qwen-27B`"* kèm nút **`Chuyển sang Google Gemini & Chạy tiếp chặng này`** — bấm 1 click là tiếp tục đúng từ chặng `03_WRITE_STORYBOARD`!
