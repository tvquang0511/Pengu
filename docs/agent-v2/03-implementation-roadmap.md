# 03 · Lộ trình Triển khai & Kịch bản Nghiệm thu `Pengu Agent v2`

---

## 1. Kế hoạch Triển khai 4 Phase (Chia nhỏ, Dễ kiểm tra từng chặng)

### Phase 1 — Vá Triệt để 4 Bug Hạ tầng & Dữ liệu Nghiêm trọng (~1.5 giờ)
- **Mục tiêu:** Hệ thống hết bị cướp job ngầm trên Redis, Chrome Extension tự nhận gói `panels[]` và nhảy sang tab Gemini vẽ thật, đầy đủ nhân vật cho mọi hướng truyện.
- **File tác động:**
  - `apps/api/src/modules/agent/agent-queue.constants.ts` *(mới)*: Định nghĩa tên queue cô lập theo môi trường (`agent-orchestrator-prod` vs `agent-orchestrator-local-<host>`).
  - `apps/api/src/modules/agent/extension-bridge.service.ts`: Đổi `getVersionBatchPrompt` → `getVersionExtensionJob`; thêm bộ đếm trạng thái `isExtensionOnline()` và endpoint bắn lại job thủ công `POST /agent/runs/:id/dispatch-extension`.
  - `apps/api/src/modules/agent/tools/schema-helpers.util.ts` *(mới)*: Chuẩn hóa `optionalUuid`, `optionalCleanString` cho toàn bộ tools.
  - `apps/api/src/modules/agent/tools/discovery.tools.ts`: Tách riêng `rawUserInstruction` khỏi `personaPreset`, đồng bộ lưu danh sách nhân vật vào bảng `characters` khi chạy `adaptStory`.

### Phase 2 — Động cơ Hybrid (`AgentIntentCompiler` + `DeterministicPipelineRunner` + `AgenticRevisionLoop`) (~2.5 giờ)
- **Mục tiêu:** Tăng tốc độ sản xuất gấp 3–4 lần, khóa cứng 100% số khung/hướng đi người dùng yêu cầu, chấm dứt hiện tượng lặp tool hoặc quên gọi tool.
- **File tác động:**
  - `apps/api/src/modules/agent/engine/agent-intent.compiler.ts` *(mới)*: Trích xuất `CompiledExecutionPlan` (Rule Extractor `0ms` + Fast Semantic JSON).
  - `apps/api/src/modules/agent/engine/deterministic-pipeline.runner.ts` *(mới)*: State machine 8 chặng tất định có ghi nhận `activeTask`, `failedAtStage`, tự động chạy Linter + Auto-Fix tối đa 2 vòng.
  - `apps/api/src/modules/agent/engine/agentic-revision.runner.ts` *(mới)*: Vòng lặp tinh chỉnh gọn nhẹ 5 tools khi người dùng chat yêu cầu sửa.
  - `apps/api/src/modules/agent/llm/agent-llm.client.ts`: Hỗ trợ tắt `<think>` cho các lệnh gọi điều phối ngắn trên Qwen/vLLM và trượt nhanh sang provider dự phòng.
  - `apps/api/src/modules/agent/agent-harness.service.ts`: Kết nối `IntentCompiler`, `DeterministicPipelineRunner` và `AgenticRevisionLoop`.

### Phase 3 — Giao diện Quan sát Thời gian thực & Phục hồi 1-Click trên `07 Agent` (~2 giờ)
- **Mục tiêu:** Không bao giờ còn cảm giác "màn hình đứng im không biết đang làm gì"; kiểm soát hoàn toàn Chrome Extension và đổi nhanh Provider AI ngay khi lỗi.
- **File tác động:**
  - `apps/web/src/features/agent/components/AgentCommandCenter.tsx`: Hiển thị đèn báo trực tiếp **`Chrome Extension: Đã kết nối / Chưa bật`** ngay khi chọn chế độ `$0 Gemini Web`.
  - `apps/web/src/features/agent/components/AgentStudioWorkspace.tsx`:
    - Hiển thị thẻ **`Bước đang thực thi (Live Active Step)`** kèm đồng hồ đếm giây trực tiếp (`1s, 2s, 3s...`).
    - Hiển thị tiến độ ảnh nhận từ Extension (`Đã nhận 2/4 khung ảnh`) + nút **`Gửi lại lệnh sang Extension`**.
    - Trên thẻ báo lỗi, thêm bộ chọn **`Đổi sang API khác & Chạy tiếp chặng này`**.

### Phase 4 — Kiểm thử Tự động & Nghiệm thu Thực chiến (~1 giờ)
- **File tác động:**
  - `apps/api/test/unit/agent-v2-hybrid-engine.spec.ts` *(mới)*: Kiểm thử `AgentIntentCompiler` (ưu tiên `4 khung` của user trên `8 khung` của Persona), `DeterministicPipelineRunner` (8 chặng + phục hồi đúng tại `failedAtStage`), và `ExtensionBridgeService.buildJobPayload` (trả đủ mảng `panels[]`).
  - Cập nhật `docs/testing/manual-test-guide.md`.

---

## 2. Bộ Tiêu chí Nghiệm thu Thực tế (Definition of Done)

1. **Đúng ý chỉ đạo 100%:** Chọn Persona mặc định 8 khung nhưng gõ *"Làm bộ truyện 4 khung"* → Storyboard sinh ra **đúng 4 khung**.
2. **Tốc độ & Không Timeout:** Từ lúc bấm `Giao việc` đến lúc xong Storyboard + Linter (4–8 khung) hoàn thành mượt trong **35–75 giây**, không còn các bước `Suy luận bước tiếp theo: LLM không chọn tool` thừa.
3. **Chrome Extension Tự động Khép kín:** Chọn chế độ `$0 Gemini Web` → xong Linter là Chrome tự nhảy sang tab Gemini, nhận đủ 4 prompts, tự vẽ, tự upload 4/4 ảnh về Pengu, và Agent tự thức dậy Render `1080×1350` + viết Smart Caption!
4. **Không bị cướp job Redis:** Dù Render Production đang chạy song song trên cùng Upstash Redis, 100% các bước chạy ở máy Local đều in log rõ ràng ngay trên terminal Local.
5. **Phục hồi thông minh:** Nếu một provider AI gặp sự cố ở chặng 3, bấm đổi sang provider khác và chạy tiếp sẽ chạy thẳng vào chặng 3 (không chạy lại chặng 1 và 2).

---

## 3. Ba Câu Hỏi Cần Bạn Xác Nhận / Đề Xuất Lại Trước Khi Triển Khai

1. **Kiến trúc Hybrid:** Bạn có đồng ý chuyển luồng sản xuất chính sang **Xương sống Tất định 8 chặng** (bỏ các lần gọi LLM hỏi bước kế tiếp không cần thiết, chỉ giữ `tool_call` tự do cho phần Chọn bài theo chủ đề & Chat chỉ đạo sửa) không?
2. **Thứ tự ưu tiên:** Quy tắc **`Câu lệnh bạn gõ` > `Persona bạn chọn` > `Brand Kit mặc định`** đã đúng ý bạn chưa, hay có trường hợp nào bạn muốn Persona khóa cứng không cho câu lệnh ghi đè?
3. **Tự động trượt API khi lỗi:** Khi provider bạn cài mặc định cho một công đoạn (ví dụ `FIT-AI Qwen-27B`) bị quá tải/timeout, bạn muốn hệ thống **tự động trượt ngay sang `Google Gemini` để hoàn thành luôn không gián đoạn**, hay muốn **dừng lại hỏi bạn xác nhận** trước khi dùng sang key dự phòng?
