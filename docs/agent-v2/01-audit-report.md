# 01 · Báo cáo Kiểm toán Kỹ thuật & Hiện trạng `Pengu Agent v1`

> **Phạm vi kiểm toán:** Toàn bộ mã nguồn `apps/api/src/modules/agent/**`, `apps/api/src/modules/images/panel-upload.service.ts`, `apps/web/src/features/agent/**`, `tools/web-ai-assistant-extension/**` đối chiếu trực tiếp với 3 log chạy thực tế ngày `31/12/2026`.

---

## Tổng hợp Mức độ Nghiêm trọng (10 Vấn đề Gốc rễ)

| Mã | Tên vấn đề | Nhóm | Mức độ | Hệ quả người dùng gặp phải |
| :-: | :--- | :---: | :-: | :--- |
| **A1** | Vòng lặp `AGENT_PLANNER` thuần LLM cho cả các bước tuần tự cố định | Kiến trúc | **P0 (Chí mạng)** | Chậm 3–5 phút, dễ Timeout, gọi lặp hàm cũ, thỉnh thoảng quên không gọi tool (`no_tool_call`) |
| **A2** | Trùng tên Queue `"agent-orchestrator"` trên Redis dùng chung | Hạ tầng | **P0 (Chí mạng)** | Worker khác (Render / tiến trình cũ) bốc mất Tick 2 và đánh fail `Timeout` mà local không hề in log lỗi |
| **A3** | `ExtensionBridgeService` gọi nhầm `getVersionBatchPrompt` | Bug Code | **P0 (Chí mạng)** | Mảng `panels[]` bị `undefined` → Extension đã nối SSE `200 OK` nhưng không bao giờ nhận được lệnh vẽ |
| **A4** | Chuỗi `Persona (8 khung)` đặt đè lên trước câu lệnh `4 khung` của User | Logic | **P1 (Cao)** | Bạn yêu cầu làm 4 khung ngắn nhưng Agent vẫn sinh ra 8 khung theo mặc định của Persona |
| **A5** | Zod `.uuid().optional()` từ chối chuỗi rỗng `""` / `"default"` từ LLM | Độ bền LLM | **P1 (Cao)** | Liên tục báo lỗi `Invalid UUID` trên các tham số tùy chọn, gây lãng phí 2–4 bước gọi lại |
| **A6** | `select_and_prepare_story` không tạo bản ghi trong bảng `characters` | Dữ liệu DB | **P1 (Cao)** | Truyện hướng `CHARACTER_COMIC` mất hồ sơ ngoại hình nhân vật nhất quán khi sang bước vẽ |
| **A7** | Chưa tắt khối `<think>` dài dòng của `Qwen-27B` ở bước điều phối ngắn | Hiệu năng | **P1 (Cao)** | Tốn 500–1.000 token tự độc thoại mỗi lượt, kéo thời gian chờ mỗi bước lên 25–55 giây |
| **A8** | Không hiển thị bước đang thực thi dở (`Live Active Step`) trên giao diện | UX | **P2 (Vừa)** | Màn hình đứng im 20–45 giây khi đang viết Storyboard, gây cảm giác hệ thống bị treo |
| **A9** | Thiếu đèn báo `Extension ONLINE/OFFLINE` & nút `Gửi lại sang Extension` | UX | **P2 (Vừa)** | Không biết Extension đã sẵn sàng chưa; nếu lỡ đóng tab Gemini thì không có nút bắn lại gói lệnh |
| **A10** | Bấm `Thử chạy tiếp` khi lỗi không cho đổi nhanh sang Provider AI khác | Phục hồi | **P2 (Vừa)** | Nếu FIT-AI đang quá tải/hết hạn mức, bấm chạy tiếp vẫn tiếp tục gọi vào đúng FIT-AI rồi lỗi tiếp |

---

## Phân tích Chi tiết Từng Lỗi & Bằng chứng Mã nguồn

### A1. Lạm dụng LLM Điều phối cho Quy trình Tuyến tính
- **File:** [agent-harness.service.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/agent-harness.service.ts#L770-L920).
- **Cơ chế hiện tại:** Để đi từ đầu đến cuối một bộ truyện, hệ thống vốn chỉ có **4 công đoạn thực sự cần AI sáng tạo** (*Chuyển thể bản thảo*, *Viết Storyboard*, *Chấm & Sửa Linter*, *Viết Smart Caption*). Tuy nhiên `executeTick` lại gọi thêm `AgentLlmClient.decideNextAction` (kèm toàn bộ 17 JSON Schemas) ở **trước mỗi bước** chỉ để hỏi *"Giờ gọi hàm nào?"*.
- **Bằng chứng từ log 23:09:** Trong cùng một phiên chạy thành công, LLM vẫn gọi thừa `get_active_brand_kit` tới **4 lần** ở đầu và giữa phiên trước khi đi tiếp. Khi server FIT-AI đông người, 10 lần gọi Planner × 35 giây = gần 6 phút chờ đợi vô ích.

### A2. Xung đột Hàng đợi BullMQ trên Upstash Redis Dùng Chung
- **File:** [agent-harness.service.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/agent-harness.service.ts#L33) (`export const AGENT_QUEUE_NAME = "agent-orchestrator"`).
- **Bằng chứng từ log 23:35:**
  1. `11:35:35 PM`: Backend local nhận `POST /resume`, in `Executing Agent tick for run f1bed607...`, chạy xong Bước 1 (`Đọc Brand Kit`) rồi đẩy job `agent-tick` kế tiếp lên Redis.
  2. Từ `11:35:36 PM` đến `11:36:27 PM`: Terminal local **không in bất kỳ dòng thực thi hay dòng `ERROR` nào**, nhưng đúng ~50 giây sau giao diện nhận trạng thái `FAILED: The operation was aborted due to timeout` từ DB!
  3. Nguyên nhân: Một worker khác cùng lắng nghe queue `"agent-orchestrator"` trên cùng Redis URL (ví dụ bản deploy Render hoặc tiến trình ngầm cũ chạy code timeout 45s) đã lấy mất job đó từ Redis.

### A3. Bug Gọi Nhầm Hàm trong `ExtensionBridgeService`
- **File:** [extension-bridge.service.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/extension-bridge.service.ts#L98-L128).
- **Chi tiết kỹ thuật:**
  - Dòng 98 gọi: `const batch: any = await this.panelUpload.getVersionBatchPrompt(params.comicId, params.versionId, false);`
  - Nhưng trong [panel-upload.service.ts](file:///d:/projects/story-canvas/apps/api/src/modules/images/panel-upload.service.ts#L248-L256), `getVersionBatchPrompt` chỉ trả về `{ comicId, versionId, totalPanels, artStyleName, includeTextInImage, masterPrompt }` — **không hề có trường `panels`**.
  - Dòng 115 đọc `(batch?.panels ?? [])` → luôn ra mảng rỗng `[]` → dòng 128 `if (targetPanels.length === 0) return null;` → hàm luôn dừng và không phát sự kiện SSE nào dù Extension đã kết nối thông suốt!
  - Hàm đúng có sẵn ngay bên dưới trong `PanelUploadService` là **`getVersionExtensionJob(comicId, versionId, includeTextInImage)`**.

### A4. Thứ tự Ưu tiên `Persona` vs `User Instruction` Bị Ngược
- **File:** [agent-harness.service.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/agent-harness.service.ts#L142-L171).
- **Chi tiết:** `combinedInstruction` đặt `[Persona: Biên tập viên Đời thường & Bài học] Ưu tiên hướng kể chuyện LISTICLE_HEALING (8 khung)...` lên dòng đầu tiên, và gán `stateJson.selectedPanelCount = 8`. Khi người dùng gõ `"Làm bộ truyện 4 khung ngắn"`, con số `8` của Persona vẫn nằm trong `state.selectedPanelCount` làm giá trị mặc định của tool `select_and_prepare_story` và `create_comic_and_storyboard`.

### A5. Thiếu Lớp Làm Sạch Tham Số Optional Cho LLM (`Sanitized Zod Schemas`)
- **File:** [discovery.tools.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/tools/discovery.tools.ts), [production.tools.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/tools/production.tools.ts), [publish-and-control.tools.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/tools/publish-and-control.tools.ts).
- **Chi tiết:** Các LLM nguồn mở thường sinh `{ "storyId": "...", "artStyleId": "" }` thay vì lược bỏ khóa `artStyleId`. Dùng `z.string().uuid().optional()` trực tiếp khiến toàn bộ lệnh gọi tool bị từ chối chỉ vì một trường phụ mang chuỗi rỗng.

### A6. Bỏ Sót Bảng `characters` Khi Chuyển Thể Truyện Trong Agent
- **File:** [discovery.tools.ts](file:///d:/projects/story-canvas/apps/api/src/modules/agent/tools/discovery.tools.ts#L397-L433).
- **Chi tiết:** `aiService.adaptStory` trả về mảng `adapted.result.characters` (tên, ngoại hình, trang phục, tính cách). Luồng worker chuẩn lưu mảng này vào bảng `Character`, còn tool của Agent chỉ lưu vào JSON `story.metadata.adaptation`. Khi `create_comic_and_storyboard` hoặc `getVersionExtensionJob` truy vấn `story.characters`, kết quả trả về rỗng.

### A7 – A10. Độ Trễ Suy Luận & Điểm Mù Quan Sát Trên Giao Diện
- **Không tắt `<think>` ở bước ngắn (`A7`):** `Qwen-27B` suy nghĩ quá dài cho tác vụ chọn hàm đơn giản.
- **Thiếu `activeTask` đang chạy (`A8`):** Chỉ ghi DB sau khi xong bước, khiến UI trống thông tin trong 20–45 giây đầu mỗi bước lớn.
- **Thiếu trạng thái & điều khiển Extension (`A9`) và Đổi nhanh Provider khi lỗi (`A10`):** Khiến người dùng phải đoán trạng thái qua terminal backend thay vì kiểm soát hoàn toàn trên giao diện web.
