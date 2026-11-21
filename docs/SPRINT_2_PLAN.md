# Kế Hoạch Chi Tiết Phase 2 (Sprint 2): Story Adaptation Engine

> **Mục tiêu trọng tâm của Phase 2 (Sprint 2):** Xây dựng bộ máy **Story Adaptation Engine** — tự động phân tích câu chuyện gốc (`Story.originalText`) bằng LLM (Gemini / OpenAI) qua hàng đợi bất đồng bộ (BullMQ), trích xuất cấu trúc kịch bản Comic (`Opening Hook`, `Core Conflict`, `Ending`, `Emotional Beats`, và danh sách `Character` đề xuất), đồng thời cung cấp giao diện **Human Checkpoint #2** để con người kiểm duyệt, chỉnh sửa hoặc yêu cầu AI viết lại trước khi chốt chuyển sang bước chia Storyboard (Sprint 3).

---

## 1. Luồng Nghiệp Vụ & Kiến Trúc Phase 2

```mermaid
sequenceDiagram
    participant User as Người dùng (Next.js)
    participant API as NestJS API (/api/v1)
    participant DB as PostgreSQL (Prisma)
    participant Queue as Redis / BullMQ
    participant Worker as StoryAdaptationProcessor
    participant LLM as LLM Provider (Gemini / OpenAI)

    User->>API: POST /api/v1/stories/:id/adapt
    API->>DB: Cập nhật Story.metadata.adaptationStatus = "QUEUED"
    API->>Queue: Enqueue job "adapt-story" (storyId, promptVersion)
    API-->>User: 202 Accepted

    Worker->>Queue: Nhận job "adapt-story"
    Worker->>DB: Đọc Story.originalText
    Worker->>LLM: Gọi LlmProvider.generateStructuredScript(originalText)
    LLM-->>Worker: Trả về JSON chuẩn Zod (summary, hook, conflict, ending, characters, beats)
    Worker->>DB: Transaction: Cập nhật Story (summary, coreConflict, ending, metadata) + Tạo bản nháp Characters
    
    User->>API: GET /api/v1/stories/:id
    API-->>User: Hiển thị kịch bản chuyển thể & nhân vật trích xuất
    User->>API: PATCH /api/v1/stories/:id/adaptation (Chỉnh sửa & Duyệt -> StoryStatus = READY)
```

---

## 2. Thiết Kế Dữ Liệu & Shared Contracts (`@storycanvas/contracts`)

### 2.1. Cấu trúc Kịch Bản Chuyển Thể (`StoryAdaptationResultSchema`)
Không cần sửa cấu trúc bảng PostgreSQL hiện tại vì bảng `Story` đã thiết kế sẵn các cột chuyên biệt kết hợp với `metadata` (`Json`) và bảng `Character`:

* **Các cột trực tiếp trên bảng `Story`:**
  * `summary`: Tóm tắt cốt truyện ngắn gọn (2–3 câu).
  * `coreConflict`: Xung đột/tình huống mâu thuẫn hoặc điểm gây cười/cảm động chính.
  * `ending`: Cái kết hoặc cú twist ở khung tranh cuối.
  * `status`: Chuyển từ `DRAFT` → `READY` sau khi con người bấm **Duyệt kịch bản**.
* **Cấu trúc lưu trong `Story.metadata.adaptation` (`Json`):**
  ```json
  {
    "adaptationStatus": "COMPLETED",
    "openingHook": "Câu dẫn mở đầu thu hút người xem dừng lại đọc ở khung tranh số 1",
    "tone": "humorous | heartwarming | slice-of-life | dramatic",
    "recommendedPanelCount": 6,
    "emotionalBeats": [
      { "beatOrder": 1, "stage": "HOOK", "summary": "Giới thiệu tình huống đời thường" },
      { "beatOrder": 2, "stage": "ESCALATION", "summary": "Sự cố bất ngờ xảy ra" },
      { "beatOrder": 3, "stage": "CLIMAX", "summary": "Cao trào của tình huống" },
      { "beatOrder": 4, "stage": "PUNCHLINE", "summary": "Cú chốt bất ngờ / bài học nhẹ nhàng" }
    ],
    "llmTelemetry": {
      "provider": "gemini",
      "model": "gemini-2.5-flash",
      "promptVersion": "v1.0.0",
      "inputTokens": 450,
      "outputTokens": 380,
      "latencyMs": 2100
    }
  }
  ```
* **Các bản ghi tự động sinh trong bảng `Character` (gắn với `storyId`):**
  * `name`: Tên nhân vật (VD: *"Minh - Nhân viên văn phòng"*).
  * `description`: Vai trò trong câu chuyện.
  * `appearance`: JSON mô tả ngoại hình cố định (`gender`, `ageGroup`, `hairStyle`, `distinctiveFeatures`).
  * `clothing`: JSON mô tả trang phục mặc định trong truyện (`top`, `bottom`, `accessories`, `colors`).
  * `personality`: JSON mô tả nét tính cách/biểu cảm đặc trưng.

---

## 3. Phân Rã Công Việc Phase 2 (Task Breakdown & Dependency Order)

```mermaid
flowchart TD
    T201["SC-201: Shared Contracts cho Story Adaptation (2h)"]
    T202["SC-202: LLM Provider Abstraction & Gemini/OpenAI/Mock Adapter (5h)"]
    T203["SC-203: Prompt Engineering & Structured Output Parser (5h)"]
    T204["SC-204: Story Adaptation Queue & Worker Processor (5h)"]
    T205["SC-205: Story Adaptation & Human Review REST APIs (4h)"]
    T206["SC-206: Giao diện Duyệt & Chỉnh sửa Kịch bản trên Next.js (6h)"]
    T207["SC-207: Unit & Integration Tests cho Phase 2 (3h)"]

    T201 --> T202
    T201 --> T203
    T202 --> T204
    T203 --> T204
    T204 --> T205
    T205 --> T206
    T205 --> T207
```

| Mã Task | Tên Hạng Mục | Ưu tiên | Ước lượng | Mô tả chi tiết |
| :--- | :--- | :---: | :---: | :--- |
| **SC-201** | **Shared Contracts cho Adaptation** | P0 | 2h | Định nghĩa `StoryAdaptationSchema`, `CharacterDraftSchema`, `UpdateStoryAdaptationDto`, `AdaptStoryRequestDto` trong `packages/contracts/src/story/`. |
| **SC-202** | **LLM Provider Abstraction** | P0 | 5h | Thiết kế interface `LlmProvider` tại `apps/api/src/modules/ai/`. Hỗ trợ 3 chế độ qua biến môi trường `LLM_PROVIDER`: `gemini` (Google Gemini API), `openai` (OpenAI API), và `fallback/mock` (cho phép chạy dev/test ngay cả khi chưa điền API key). |
| **SC-203** | **Prompt Template & Versioning** | P0 | 5h | Xây dựng bộ Prompt `story-adaptation.prompt.ts` (`v1.0.0`) chuyên biệt cho văn phong comic đời thường Việt Nam; ép kiểu trả về theo JSON Schema và validate lại bằng Zod. |
| **SC-204** | **Story Adaptation Queue & Worker** | P0 | 5h | Bổ sung job `adapt-story` vào BullMQ; khi chạy xong sẽ lưu `summary`, `coreConflict`, `ending`, `metadata.adaptation` và đồng bộ danh sách `Character` của truyện trong 1 DB transaction. |
| **SC-205** | **Adaptation & Review REST APIs** | P0 | 4h | Xây dựng các endpoints:<br/>• `POST /api/v1/stories/:id/adapt` (`202 Accepted`)<br/>• `PATCH /api/v1/stories/:id/adaptation` (Con người sửa kịch bản & nhân vật)<br/>• `POST /api/v1/stories/:id/approve` (Chốt kịch bản `StoryStatus = READY`) |
| **SC-206** | **Script Review & Character Editor UI** | P0 | 6h | Nâng cấp Dashboard Next.js: Màn hình đối chiếu **Câu chuyện gốc** (trái) và **Kịch bản Comic & Nhân vật** (phải). Cho phép sửa trực tiếp `Opening Hook`, `Core Conflict`, `Ending`, sửa ngoại hình nhân vật, nút **"Chạy lại AI"** và nút **"Duyệt Kịch Bản (READY)"**. |
| **SC-207** | **Kiểm thử & Benchmark (5 truyện mẫu)** | P1 | 3h | Viết integration tests cho toàn bộ luồng `adapt` → `worker` → `edit` → `approve` và kiểm thử với các mẫu truyện tiếng Việt. |

---

## 4. Thiết Kế API Contract Của Phase 2

| Method | Endpoint | Request Body | Response | Vai trò |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/stories/:id/adapt` | `{ "tone"?: "humorous", "targetPanelCount"?: 6 }` | `202 Accepted` `{ storyId, status: "QUEUED" }` | Kích hoạt AI phân tích & chuyển thể câu chuyện |
| `PATCH` | `/api/v1/stories/:id/adaptation` | `{ summary, openingHook, coreConflict, ending, emotionalBeats, characters }` | `200 OK` (Updated Story + Characters) | Người dùng chỉnh sửa tay kịch bản & hồ sơ nhân vật |
| `POST` | `/api/v1/stories/:id/approve` | *(Empty hoặc ghi chú duyệt)* | `200 OK` `{ id, status: "READY" }` | **Human Checkpoint #2:** Xác nhận kịch bản đạt chuẩn để sẵn sàng tạo Comic |

---

## 5. Điểm Kiểm Soát Chất Lượng & Rủi Ro Kỹ Thuật

1. **Chế độ Dual-Mode (Real LLM + Smart Deterministic Fallback):**
   * Nếu trong `apps/api/.env` đã cấu hình `GEMINI_API_KEY` hoặc `OPENAI_API_KEY`, hệ thống gọi trực tiếp API thật.
   * Nếu chưa có API key (hoặc trong môi trường CI/test), `LlmProvider` tự động dùng bộ phân tích văn bản thông minh (rule-based fallback) để trích xuất câu mở đầu, xung đột, kết truyện và nhân vật từ văn bản tiếng Việt — giúp bạn và team test được toàn bộ luồng UI/UX ngay lập tức mà không bị chặn.
2. **Bảo toàn chỉnh sửa của con người (Human-in-the-loop Safety):**
   * Khi một `Story` đã ở trạng thái `READY` (đã được con người duyệt), nếu người dùng bấm **"AI Phân tích lại"**, hệ thống sẽ lưu bản cũ vào `metadata.adaptationHistory` trước khi ghi bản mới để không bao giờ mất công sức chỉnh sửa trước đó.
3. **Truy vết chi phí & phiên bản Prompt (`llmTelemetry`):**
   * Mọi lần gọi LLM đều lưu lại `provider`, `model`, `promptVersion`, số lượng token và thời gian phản hồi (`latencyMs`).

---

## 6. Tiêu Chí Nghiệm Thu Phase 2 (Definition of Done)

- [ ] Gọi `POST /api/v1/stories/:id/adapt` trả về `202 Accepted`, Worker xử lý ngầm và điền đầy đủ `summary`, `coreConflict`, `ending`, `openingHook`, `emotionalBeats` cùng danh sách `Character`.
- [ ] Người dùng có thể chỉnh sửa mọi trường của kịch bản chuyển thể và thông tin nhân vật trên giao diện Next.js (`PATCH /api/v1/stories/:id/adaptation`).
- [ ] Người dùng bấm **"Duyệt Kịch Bản"** chuyển trạng thái `Story` từ `DRAFT` sang `READY`.
- [ ] Toàn bộ integration tests cho Phase 2 pass 100%, cả `apps/api` và `apps/web` build thành công không lỗi TypeScript.
