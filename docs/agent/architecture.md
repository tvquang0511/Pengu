# Pengu Agent — Kiến trúc Hệ thống

> **Nguyên tắc thiết kế:** *"Tất định ở quy trình cố định, Thông minh ở nội dung & hội thoại."*
> Chuyển bước tuần tự chạy bằng State Machine TypeScript (`0ms` độ trễ điều phối, không dính timeout planner); chỉ dùng LLM ở bước tạo nội dung và khi người dùng chat yêu cầu tinh chỉnh tự do.

---

## 1. Kiến trúc 3 Khối

### Khối 1 — `AgentIntentCompiler` (Biên dịch Ý định Đầu phiên)
Chạy **1 lần duy nhất** ở đầu phiên (`0ms`), xuất ra `CompiledExecutionPlan` lưu trong `AgentRun.stateJson.plan`.

- **Luật ưu tiên tuyệt đối:** `Yêu cầu người dùng gõ` **>** `Persona đã chọn` **>** `Brand Kit mặc định`.
  - Ví dụ: Chọn Persona mặc định 8 khung nhưng gõ *"Làm bộ truyện 4 khung"* → khóa cứng `targetPanelCount = 4`.
- **Tự động nhận diện `sourceMode`:**
  - `ATTACHED_STORY`: Đã đính kèm `storyId` từ Kho truyện / Hộp duyệt.
  - `APIFY_FRESH_SCAN`: Prompt chứa `"apify"` + từ khóa cào/quét mới.
  - `APIFY_EXISTING_TREND`: Prompt nhắc tới Viral Trend / Apify có sẵn.
  - `RAW_PASTED_TEXT`: Người dùng dán thẳng văn bản cốt truyện dài (`>= 350` ký tự).
  - `BEST_INBOX_CANDIDATE`: Mặc định chọn bài điểm cao nhất chưa có comic trong Hộp duyệt.

---

### Khối 2 — `DeterministicPipelineRunner` (8 Chặng Sản xuất Tất định)
Mỗi tick BullMQ thực thi **đúng 1 chặng** để đảm bảo thời gian xử lý ngắn, an toàn `lockDuration` (`150s`), và có thể dừng/chạy lại bất cứ lúc nào.

| Chặng | Tên hiển thị | Công cụ thực thi | Tạm dừng / Chuyển tiếp |
| :--- | :--- | :--- | :--- |
| `01_RESOLVE_SOURCE` | Tìm nguồn truyện | `create_story_from_raw_text` / `collect_apify_and_viral_trends` / `list_story_candidates` | Nếu Apify đang cào → ngủ `WAITING_ASYNC` (poll mỗi `20s`) |
| `02_PREPARE_STORY` | Chuyển thể bản thảo | `select_and_prepare_story` | Tự dịch Việt nếu là tiếng Anh, chuyển thể & **đồng bộ bảng `characters`** |
| `03_WRITE_STORYBOARD` | Viết Storyboard | `create_comic_and_storyboard` | Khóa đúng `targetPanelCount` & `direction` từ `plan` |
| `04_LINT_AND_AUTOFIX` | Kiểm định kịch bản | `lint_storyboard` + `auto_fix_storyboard` | Tự sửa tối đa 2 vòng tới khi `>= 80` điểm & `0` lỗi; dừng duyệt nếu `COPILOT_CHECKPOINTS` |
| `05_DISPATCH_ARTWORK` | Vẽ minh họa | `dispatch_panel_images` | `API_AUTO` → `WAITING_ASYNC`; `PAUSE_FOR_WEB_EXTENSION` → đẩy SSE sang Extension & chờ đủ `N/N` ảnh |
| `06_RENDER_SLIDES` | Chế bản slide | `render_comic_slides` | Xuất bộ PNG `1080×1350` (giữ nguyên màu điểm nhấn & bỏ khung chữ đè hình cho `SYMBOLIC_ABSTRACT`) |
| `07_WRITE_CAPTIONS` | Soạn lời dẫn | `generate_platform_captions` | Sinh Smart Caption cho Facebook & Instagram; dừng duyệt `PUBLISH` trừ khi `FULL_AUTONOMOUS` + đạt Linter |
| `08_PUBLISH_AND_FINISH` | Xuất bản & hoàn tất | `schedule_social_publish` + `complete_agent_run` | Đăng đa kênh theo Brand Kit / Nhóm kênh (hoặc đóng gói tải thủ công) rồi đóng phiên `COMPLETED` |

**Cơ chế Phục hồi Đúng Chặng (`failedAtStage`):**
- Trước khi chạy chặng, lưu `stateJson.activeTask = { stage, label, startedAt }` để FE hiển thị thẻ đang chạy kèm đồng hồ đếm giây.
- Nếu chặng gặp lỗi (VD: provider AI timeout), lưu `stateJson.failedAtStage = stage` và đánh dấu `FAILED`. Khi người dùng bấm **Đổi API & Chạy tiếp chặng này**, Agent chạy thẳng vào `failedAtStage` mà không làm lại các chặng trước.

---

### Khối 3 — `AgenticRevisionLoop` (Tinh chỉnh qua Chat — 5 Công cụ)
Khi người dùng nhắn chỉ đạo vào ô Chat (`POST /api/v1/agent/runs/:id/message`), phiên chuyển sang `mode = "REVISION_LOOP"` và chỉ nạp **5 công cụ chuyên biệt**:

1. `revise_storyboard_panels` — Sửa lời dẫn, lời thoại, mô tả cảnh hoặc prompt vẽ của từng khung.
2. `regenerate_specific_panels` — Vẽ lại riêng các khung chỉ định.
3. `render_comic_slides` — Dàn trang lại bộ slide PNG (dùng khóa idempotency theo `stepNumber` để không dính cache cũ).
4. `generate_platform_captions` — Viết lại caption theo yêu cầu mới.
5. `request_human_approval` — Trả quyền kiểm tra lại cho người dùng sau khi sửa xong.

---

## 2. Hạ tầng & Chốt chặn An toàn (Guardrails)

| Cơ chế | Cách hoạt động | Mục đích |
| :--- | :--- | :--- |
| **Cô lập Hàng đợi Redis** | Production dùng `agent-orchestrator-prod`; Local dùng `agent-orchestrator-local-<hostname>` (hoặc `AGENT_QUEUE_NAMESPACE`) | Local và Render dùng chung Upstash Redis nhưng tuyệt đối không cướp job của nhau |
| **Cầu nối Extension SSE v1.3.2** | `GET /agent/extension/stream` (SSE) + `GET /agent/extension/pending-job` (pull 30s ưu tiên phiên mới nhất / `priorityDispatchRunId`) | Tự nạp đúng bộ khung còn thiếu (`getVersionExtensionJob`), tự vẽ sau 3s, tự đánh thức Agent khi đủ `N/N` ảnh |
| **Tối ưu LLM Qwen / vLLM** | Tự động gửi `chat_template_kwargs: { enable_thinking: false }` cho model họ Qwen | Giảm thời gian gọi tool từ 40–90s xuống 2–5s, chống timeout |
| **Chống trùng lặp (Idempotency)** | Bọc `create_comic_and_storyboard`, `render_comic_slides`, `schedule_social_publish` bằng `IdempotencyService` | Không tạo trùng comic hay đăng trùng bài khi retry |
| **Kiểm soát Chi phí & Duyệt** | `AiUsageGuardService` chặn trần ngân sách ngày; `schedule_social_publish` luôn khóa chờ người duyệt trừ khi bật `FULL_AUTONOMOUS` + Linter đạt chuẩn | Bảo vệ hạn mức API & ngăn đăng bài lỗi lên kênh thật |
