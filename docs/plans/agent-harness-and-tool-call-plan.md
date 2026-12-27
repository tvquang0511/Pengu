# Kế hoạch Xây dựng Pengu Agent Harness & `tool_call` Orchestrator

> **Mục tiêu:** Xây dựng lớp điều phối tự chủ (**Durable Re-entrant Agent Harness**) nằm phía trên toàn bộ các module nghiệp vụ và 5 trụ cột an toàn đã hoàn thiện của Pengu — cho phép AI tự động thực hiện trọn vẹn dây chuyền **Săn truyện → Chọn bài & Dịch → Chuyển thể & Viết Storyboard → Tự kiểm định & Sửa lỗi (Linter Loop) → Sinh ảnh → Render `1080×1350` → Viết Smart Caption → Xin duyệt / Lên lịch đăng Facebook & Instagram**, với khả năng tạm dừng/phục hồi bền vững (checkpointing), minh bạch từng bước gọi tool và tuyệt đối an toàn về chi phí.

---

## 1. Tư duy Kiến trúc Cốt lõi (4 Quyết định Thiết kế Bám sát Hạ tầng Thực tế)

Qua đối chiếu hạ tầng hiện tại của Pengu (`bullmq.config.ts`, Render `512MB RAM`, Upstash Redis `500k commands/tháng`, FIT-AI `Qwen-27B` + `Gemini`), Agent Harness được thiết kế theo **4 nguyên tắc thực chiến**:

1. **Tick-Based Re-entrant State Machine (KHÔNG dùng vòng lặp `while` ngâm RAM 10 phút):**
   - Trong `bullmq.config.ts`, `lockDuration = 60_000ms` và `concurrency = 1`. Một bộ truyện cần chờ 8–10 ảnh vẽ bất đồng bộ (mất 1–3 phút) hoặc chờ con người duyệt (có thể vài giờ).
   - Do đó, toàn bộ trạng thái và lịch sử hội thoại của Agent được lưu bền vững trong PostgreSQL (`AgentRun` + `AgentStep`). Mỗi lượt chạy worker (`agent-orchestrator` queue) chỉ thực thi **1 nhịp suy luận (Tick <= 45s)**:
     - Gặp tool nhanh (`lint_storyboard`, `render_comic_slides`, `generate_social_caption`...) → chạy luôn và sang bước kế.
     - Gặp tool bất đồng bộ (`dispatch_panel_images`) → chuyển trạng thái `WAITING_ASYNC`, giải phóng worker ngay (`0` RAM), đặt 1 delayed job kiểm tra lại sau `15s → 25s → 40s` (cực kỳ tiết kiệm lệnh Upstash Redis).
     - Gặp điểm duyệt (`WAITING_APPROVAL` hoặc `WAITING_WEB_EXTENSION`) → ngủ hoàn toàn (`0` tốn tài nguyên); khi người dùng bấm **`Duyệt & Tiếp tục`**, đánh thức đúng `runId` chạy tiếp từ bước đang dở!

2. **Dual-Protocol `tool_call` Adapter (Tương thích cả Native Function Calling lẫn Qwen/vLLM Text JSON):**
   - Hệ thống đang dùng đa provider qua **BYOK Vault** (`FIT-AI Qwen-27B`, `Google Gemini`, `OpenAI`, `OpenRouter`, `Groq`).
   - Bộ `AgentLlmClient` hỗ trợ **2 tầng giải mã gọi hàm**:
     - *Tầng 1 (Native):* Gửi chuẩn OpenAI `tools: [{ type: "function", ... }]` hoặc Gemini `functionDeclarations`.
     - *Tầng 2 (Fallback Parser chịu lỗi):* Tự lọc bỏ khối `<think>...</think>` của các model suy luận (Qwen/DeepSeek) và bóc tách `<tool_call>{...}</tool_call>` hoặc JSON `{ "tool": "...", "arguments": {...} }` nếu gateway chưa bật native `tool_calls`.
   - Thực thi **tuần tự từng tool một** (concurrency = 1 trong 1 phiên Agent) để không bao giờ chạm giới hạn `4 request song song` (`HTTP 429`) của FIT-AI.

3. **Thin Tool Wrappers + Tự động Kế thừa 5 Trụ cột An toàn:**
   - Agent **không tự viết lại logic nghiệp vụ**. Mỗi tool chỉ là một lớp vỏ mỏng (~30–50 dòng) có Zod Schema chặt chẽ, bọc quanh các service đã kiểm thử (`DiscoveryService`, `StoriesService`, `ComicsService`, `ComicVersionsService`, `StoryboardLinterService`, `ComicRendererService`, `PublishPackageService`, `SocialPublishService`).
   - Mọi lượt chạy của Agent đều tự động bọc trong `runWithAiContext({ correlationId: run.id, comicId: run.comicId, ownerId: run.ownerId })` → tự động kích hoạt **`AiUsageGuardService`** (trần `$2/ngày` & trần `25 calls/run`) và truyền **`idempotencyKey = "agent:${run.id}:step:${stepNumber}:${toolName}"`** vào **`IdempotencyService`**!

4. **Hỗ trợ cả 2 Chiến lược Vẽ tranh của Pengu (`API_AUTO` & `PAUSE_FOR_WEB_EXTENSION`):**
   - `API_AUTO`: Agent tự gọi Cloudflare Flux / Image Cascade vẽ từ đầu đến cuối.
   - `PAUSE_FOR_WEB_EXTENSION` (`$0` Web AI): Agent tự làm sạch từ Săn truyện → Dịch → Storyboard → Linter & Auto-Fix đạt chuẩn → **tạm dừng ở `WAITING_EXTENSION`**, chuẩn bị sẵn gói prompt cho Chrome Extension Gemini; ngay khi bạn đẩy ảnh xong và bấm **Tiếp tục**, Agent tự động Render `1080×1350` → Viết Smart Caption → Lên lịch đăng!

---

## 2. Vòng đời Phiên chạy Agent (State Machine & Checkpoints)

```mermaid
stateDiagram-v2
    [*] --> QUEUED: Khởi tạo AgentRun (Manual / Cron)
    QUEUED --> RUNNING: Worker nhận tick
    RUNNING --> RUNNING: Gọi Fast Tool thành công (step + 1)
    RUNNING --> WAITING_ASYNC: Đợi BullMQ con (vẽ 8-10 ảnh / chấm điểm)
    WAITING_ASYNC --> RUNNING: Delayed tick thấy ảnh đã đủ
    RUNNING --> WAITING_APPROVAL: Chạm Checkpoint duyệt (hoặc Linter < 75 sau 2 lần sửa)
    WAITING_APPROVAL --> RUNNING: Người dùng bấm "Duyệt & Tiếp tục"
    WAITING_APPROVAL --> CANCELLED: Người dùng bấm "Hủy phiên"
    RUNNING --> COMPLETED: Gọi finish_run thành công
    RUNNING --> FAILED: Chạm trần Budget / Lỗi không thể phục hồi
```

### 3 Cấp độ Tự chủ (`AutonomyMode`) do người dùng chọn khi chạy
- **`COPILOT_CHECKPOINTS` (Mặc định khuyên dùng — An toàn cao nhất):**
  - Tự động chạy đến khi Storyboard đạt chuẩn Linter → **Checkpoint #1 (Duyệt kịch bản trước khi vẽ)** → Vẽ & Render & Viết Caption → **Checkpoint #2 (Duyệt thành phẩm trước khi đăng MXH)**.
- **`SEMI_AUTO_PUBLISH_GATE` (Tối ưu cho vận hành hàng ngày):**
  - Tự động chạy một mạch từ chọn truyện → Dịch → Storyboard → Linter → Vẽ ảnh → Render `1080×1350` → Viết Caption → **Chỉ dừng duy nhất ở Checkpoint cuối cùng để người dùng bấm 1-click Duyệt Đăng MXH**.
- **`FULL_AUTONOMOUS` (Tự động hoàn toàn có phanh bảo hiểm):**
  - Tự động lên lịch đăng (`scheduledAt`) lên Facebook Page / Instagram mặc định trong `BrandKit` **CHỈ KHI** `StoryboardLinter.passed === true` (`overallScore >= 80 && errorCount === 0`) và tất cả panel đều có ảnh thật (không phải SVG fallback). Nếu không đạt ngưỡng này, hệ thống **tự động hạ cấp về `WAITING_APPROVAL`** thay vì đăng bài lỗi!

---

## 3. Danh mục 12 `tool_call` Chuẩn hóa của Pengu Agent (`AgentToolRegistry`)

Mỗi tool định nghĩa bằng **Zod Schema** (tự động xuất ra JSON Schema chuẩn OpenAI `parameters` & Gemini `functionDeclarations`) và trả về chuẩn `AgentToolResult<T>`:
`{ ok: boolean; summary: string; data?: T; errorCode?: string; retryable?: boolean; yieldState?: "WAITING_ASYNC" | "WAITING_APPROVAL" }`

| # | Tên Tool | Nhóm | Đầu vào chính (Zod) | Service thực thi bên dưới & Hành vi |
| :-: | :--- | :---: | :--- | :--- |
| 1 | `get_active_brand_kit` | Read | `{ brandKitId?: string }` | `BrandKitsService.findByIdOrDefault` — Lấy giọng văn, `defaultDirection`, `defaultArtStyleId`, `defaultPanelCount`, `hashtagBank`, `postingNotes`, FB/IG mặc định. |
| 2 | `list_story_candidates` | Read | `{ decision?: "PENDING" \| "APPROVED", minScore?: number, limit?: number }` | `DiscoveryService.listCandidates` — Trả top ứng viên gọn (id, title, language, score, directionRecommendations, snippet 400 ký tự để tiết kiệm token context). |
| 3 | `collect_fresh_candidates` | Write | `{ maxSources?: number }` | Chỉ chạy các nguồn **Miễn phí đang bật** (`RSS`, `REDDIT`, `YOUTUBE_TRANSCRIPT`, `YOUTUBE_COMMENTS`). Không tự ý gọi Apify trả phí trừ khi cờ `allowPaidApify = true`. |
| 4 | `select_and_prepare_story` | Write | `{ storyId: string, targetDirection?: string, targetPanelCount?: number }` | Duyệt ứng viên (`APPROVED`), tự động dịch sang tiếng Việt nếu `language !== "vi"` (`localizeCandidate`), và chạy chuyển thể kịch bản (`adaptStory`) theo `targetDirection`. |
| 5 | `create_comic_and_storyboard` | Write | `{ storyId: string, direction: string, artStyleId?: string, targetPanelCount: number }` | Tự chọn `ArtStyle` tương thích `direction` (ưu tiên `BrandKit`), tạo `Comic` + sinh `ComicVersion` (gắn `IdempotencyService`). Cập nhật `run.comicId` & `run.versionId`. |
| 6 | `lint_storyboard` | Quality | `{ mode: "rules" \| "full" }` | `StoryboardLinterService.lintVersion` — Kiểm tra 9 luật `0ms` + mạch cảm xúc AI. Trả `overallScore`, `passed`, danh sách lỗi cụ thể từng khung. |
| 7 | `auto_fix_storyboard` | Quality | `{ scope?: "auto" \| "text_only" \| "full" }` | `StoryboardLinterService.autoFixVersion` — Tự sửa các khung lỗi (giới hạn cứng tối đa `2` vòng trong DB). |
| 8 | `request_human_approval` | Control | `{ checkpoint: "STORYBOARD" \| "ARTWORK_EXTENSION" \| "PUBLISH", message: string }` | Chuyển `AgentRun` sang `WAITING_APPROVAL` và tạm dừng worker sạch sẽ để chờ người dùng duyệt hoặc đẩy ảnh từ Chrome Extension. |
| 9 | `dispatch_panel_images` | Async | `{ provider?: "auto" \| "cloudflare" \| "huggingface" \| "together" }` | Kiểm tra khung nào chưa có `PANEL_IMAGE`, đẩy vào `ImageQueueService` (có `IdempotencyService` + `AiUsageGuard`) và trả `yieldState: "WAITING_ASYNC"`. |
| 10 | `render_comic_slides` | Write | `{ layoutMode?: "CAROUSEL" \| "VERTICAL" \| "GRID_2X2" }` | `ComicRendererService.renderComicVersion` — Render trọn bộ PNG `1080×1350` qua Sharp + SVG font `Patrick Hand` (có `IdempotencyService`). |
| 11 | `generate_platform_captions` | Write | `{ platforms: Array<"FACEBOOK" \| "INSTAGRAM" \| "TIKTOK"> }` | `PublishPackageService.generateSmartCaption` — Sinh caption theo đúng `BrandKit`, lưu vào `AgentRun.context.captions` để hiển thị trên bàn duyệt. |
| 12 | `schedule_social_publish` | Write | `{ accountIds?: string[], platform?: "FACEBOOK" \| "INSTAGRAM", scheduledAt?: string }` | `SocialPublishService.createPublishJobs` (có `IdempotencyService` + chốt chặn `DUPLICATE_SOCIAL_PUBLISH`). Nếu đang ở chế độ `SEMI_AUTO_PUBLISH_GATE` mà chưa được người dùng duyệt `PUBLISH`, tool này tự động từ chối và chuyển sang `WAITING_APPROVAL` (**Hard Code Guardrail — không tin tưởng mù quáng vào prompt của LLM!**). |

*(Kèm 1 tool kết thúc `complete_agent_run({ finalSummary, status: "COMPLETED" | "NEEDS_REVIEW" })` để đóng phiên gọn gàng.)*

---

## 4. Thiết kế Database Schema (`apps/api/prisma/schema.prisma`)

Thêm 3 bảng gọn, rõ ràng, phục vụ truy vết đầy đủ từng bước suy luận và lịch chạy định kỳ:

```prisma
model AgentRun {
  id                    String    @id @default(uuid()) @db.Uuid
  ownerId               String    @default("default") @db.VarChar(100)
  goalType              String    @default("FULL_PIPELINE") @db.VarChar(40) // FULL_PIPELINE | FROM_STORY | DISCOVERY_TRIAGE
  autonomyMode          String    @default("SEMI_AUTO_PUBLISH_GATE") @db.VarChar(40)
  artworkStrategy       String    @default("API_AUTO") @db.VarChar(30)      // API_AUTO | PAUSE_FOR_WEB_EXTENSION
  status                String    @default("QUEUED") @db.VarChar(30)        // QUEUED | RUNNING | WAITING_ASYNC | WAITING_APPROVAL | COMPLETED | FAILED | CANCELLED
  currentPhase          String    @default("INIT") @db.VarChar(50)
  userInstruction       String?   @db.Text
  brandKitId            String?   @db.Uuid
  storyId               String?   @db.Uuid
  comicId               String?   @db.Uuid
  comicVersionId        String?   @db.Uuid
  pendingCheckpoint     String?   @db.VarChar(40)                           // STORYBOARD | ARTWORK_EXTENSION | PUBLISH
  checkpointSummary     String?   @db.Text
  stateJson             Json      @default("{}")                            // Conversation messages gọn + captions + async poll counter
  finalSummary          String?   @db.Text
  errorMessage          String?   @db.Text
  stepCount             Int       @default(0)
  maxSteps              Int       @default(18)
  totalTokens           Int       @default(0)
  estimatedUsd          Float     @default(0)
  startedAt             DateTime?
  completedAt           DateTime?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt

  steps AgentStep[]

  @@index([ownerId, status, createdAt])
  @@index([comicId])
  @@map("agent_runs")
}

model AgentStep {
  id           String   @id @default(uuid()) @db.Uuid
  runId        String   @db.Uuid
  stepNumber   Int
  phase        String   @db.VarChar(50)
  thought      String?  @db.Text
  toolName     String   @db.VarChar(80)
  toolInput    Json     @default("{}")
  toolOutput   Json?
  status       String   @default("OK") @db.VarChar(20) // OK | ERROR | YIELD | BLOCKED
  durationMs   Int      @default(0)
  provider     String?  @db.VarChar(40)
  model        String?  @db.VarChar(120)
  inputTokens  Int      @default(0)
  outputTokens Int      @default(0)
  estimatedUsd Float    @default(0)
  createdAt    DateTime @default(now())

  run AgentRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@unique([runId, stepNumber])
  @@index([runId, createdAt])
  @@map("agent_steps")
}

model AgentSchedule {
  id              String    @id @default(uuid()) @db.Uuid
  ownerId         String    @default("default") @db.VarChar(100)
  name            String    @db.VarChar(120)      // VD: Bản tin truyện chữa lành 08:00 sáng
  cronExpr        String    @default("0 8 * * *") @db.VarChar(60)
  timezone        String    @default("Asia/Ho_Chi_Minh") @db.VarChar(60)
  isEnabled       Boolean   @default(false)
  goalType        String    @default("FULL_PIPELINE") @db.VarChar(40)
  autonomyMode    String    @default("SEMI_AUTO_PUBLISH_GATE") @db.VarChar(40)
  artworkStrategy String    @default("API_AUTO") @db.VarChar(30)
  brandKitId      String?   @db.Uuid
  userInstruction String?   @db.Text
  lastRunAt       DateTime?
  lastRunId       String?   @db.Uuid
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([ownerId, isEnabled])
  @@map("agent_schedules")
}
```

---

## 5. Kiến trúc Module Backend & Quản lý Context (Chống Phình Token)

### 5.1. Cấu trúc thư mục (`apps/api/src/modules/agent/`)
```text
apps/api/src/modules/agent/
├── agent.module.ts
├── agent.controller.ts                 # CRUD runs, resume/approve, cancel, schedules
├── agent-harness.service.ts            # Vòng lặp Re-entrant Tick, state transitions & hard guardrails
├── agent-orchestrator.processor.ts     # BullMQ Worker ("agent-orchestrator") với BULLMQ_WORKER_OPTIONS
├── agent-scheduler.service.ts          # Quản lý lịch chạy định kỳ hàng ngày (Cron / BullMQ Repeatable)
├── llm/
│   ├── agent-llm.client.ts             # Native OpenAI/Gemini tool_call + Qwen/vLLM JSON fallback parser
│   └── agent-system.prompt.ts          # System prompt điều phối ngắn gọn + State Snapshot Injector
└── tools/
    ├── agent-tool.interface.ts         # Chuẩn AgentToolDefinition (Zod -> JSON Schema)
    ├── agent-tool.registry.ts          # Đăng ký & thực thi 12 tools có bọc AiExecutionContext
    ├── discovery.tools.ts              # Tools #1, #2, #3, #4
    ├── production.tools.ts             # Tools #5, #6, #7, #9, #10
    └── publish-and-control.tools.ts    # Tools #8, #11, #12, complete_agent_run
```

### 5.2. Kỹ thuật Compact State Snapshot (Tiết kiệm 80% Token mỗi lượt gọi LLM)
Sai lầm phổ biến nhất khi viết Agent là nhồi toàn bộ văn bản truyện dài 4.000 chữ + 10 khung JSON Storyboard + toàn bộ lịch sử 15 lượt chat vào mọi bước gọi LLM → vừa tốn tiền vừa làm Qwen-27B bị loạn ngữ cảnh!
- **Giải pháp của Pengu Harness:**
  - Các tool **không trả cục JSON khổng lồ** về lại lịch sử hội thoại của LLM, mà lưu dữ liệu thật vào DB (`Story`, `ComicVersion`, `Panel`) và chỉ trả cho LLM **bản tóm tắt trạng thái cực gọn (~150–300 tokens)**, ví dụ:
    `{ ok: true, comicId: "...", versionId: "...", panelCount: 8, summary: "Đã tạo Storyboard 8 khung hướng SYMBOLIC_ABSTRACT. Bước tiếp theo bắt buộc: gọi lint_storyboard." }`
  - Ở đầu mỗi Tick, Harness tự bơm một khối **`[LIVE WORKSPACE SNAPSHOT]`** (khoảng 12 dòng: `storyId`, `comicId`, `versionId`, `lintScore`, `lintPassed`, `panelsWithImages: 8/8`, `renderedSlides: 8`, `captionsReady: ["FACEBOOK"]`, `approvedCheckpoints: [...]`) → dù phiên chạy tạm dừng 2 ngày mới resume, Agent vẫn nắm chính xác 100% trạng thái thực tế mà chỉ tốn `< 1.500 input tokens` mỗi bước!

### 5.3. Ba Chốt Chặn Cứng Bằng Code (Hard-Coded Harness Guardrails)
Không bao giờ chỉ dặn bằng lời trong prompt — Harness chặn cứng bằng TypeScript trong `AgentToolRegistry`:
1. **No-Render-Before-Lint Gate:** Nếu Agent gọi `dispatch_panel_images` hoặc `render_comic_slides` khi `ComicVersion` chưa chạy `lint_storyboard` (hoặc còn lỗi `ERROR` nghiêm trọng mà chưa qua duyệt người dùng) → Tool tự trả lỗi nhắc gọi `lint_storyboard` trước.
2. **Hard Approval Gate:** Nếu `autonomyMode !== "FULL_AUTONOMOUS"` mà LLM tự ý gọi `schedule_social_publish` khi chưa có chữ ký `approvedCheckpoints.includes("PUBLISH")` trong DB → Harness **chặn lệnh đăng ngay lập tức** và tự động chuyển phiên sang `WAITING_APPROVAL`!
3. **Max Steps & Loop Breaker:** Giới hạn `maxSteps = 18` (cấu hình được) + phát hiện nếu LLM gọi lặp cùng 1 tool với cùng tham số 2 lần liên tiếp → tự ngắt để bảo vệ ngân sách.

---

## 6. Thiết kế Giao diện Frontend: `07 Autopilot` (`/agent`)

Bám sát tuyệt đối hệ thống **Darkroom & Archival Print** (`0px` góc vuông, `Paper / Darkroom`, thuần chữ sắc nét, **không dùng icon/emoji trang trí**):

### 6.1. Điều hướng & Điểm kích hoạt nhanh
- Trên `TopNav.tsx`: Thêm mục **`07 Autopilot`** (`/agent`), đẩy `Hướng dẫn` thành **`08 Hướng dẫn`**.
- Thêm nút tắt **`Giao Agent sản xuất →`** ngay trong `01 Hộp duyệt` (trên bài đã chọn) và `03 Kho truyện` để bắn thẳng `storyId` sang `/agent?storyId=...` chỉ với 1 click!

### 6.2. Bố cục Trang `/agent` (Master-Detail Console kiểu Linear)

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 07 / AUTOPILOT                                                                   │
│ Điều phối viên AI tự động            [Lịch tự động hàng ngày]  [+ Phiên chạy mới] │
├──────────────────────────────┬───────────────────────────────────────────────────┤
│ DANH SÁCH PHIÊN CHẠY (34%)   │ BÀN ĐIỀU KHIỂN & NHẬT KÝ TOOL_CALL (66%)          │
│                              │                                                   │
│ ┃ [WAITING_APPROVAL]  12:05  │ TRẠNG THÁI: CHỜ BẠN DUYỆT XUẤT BẢN · 9 BƯỚC · $0.03│
│ ┃ Chiếc khăn đỏ mùa đông     │ ───────────────────────────────────────────────── │
│ ┃ 9 bước · $0.031 · Doodle   │ ┌─ CHECKPOINT: DUYỆT THÀNH PHẨM TRƯỚC KHI ĐĂNG ──┐│
│ ──────────────────────────── │ │ Đã render 8 slide 1080×1350 · Linter 92/100    ││
│   [COMPLETED]         Hôm qua│ │ Caption Facebook & Instagram đã sẵn sàng.      ││
│   Tin nhắn chưa gửi tuổi 25  │ │ [Duyệt & Lên lịch đăng] [Mở Xưởng Comic] [Dừng]││
│   11 bước · $0.024           │ └────────────────────────────────────────────────┘│
│                              │                                                   │
│                              │ DÒNG THỜI GIAN SUY LUẬN & TOOL_CALL               │
│                              │ 01  get_active_brand_kit            12ms    OK    │
│                              │ 02  select_and_prepare_story      3.40s    OK    │
│                              │ 03  create_comic_and_storyboard   6.12s    OK    │
│                              │ 04  lint_storyboard (78 -> sửa)     18ms    OK    │
│                              │ 05  auto_fix_storyboard (92/100)  4.20s    OK    │
│                              │ 06  dispatch_panel_images (8 ảnh) 48.5s    OK    │
│                              │ 07  render_comic_slides (8 PNG)   2.10s    OK    │
│                              │ 08  generate_platform_captions    3.15s    OK    │
│                              │ 09  request_human_approval           5ms  WAIT    │
└──────────────────────────────┴───────────────────────────────────────────────────┘
```

- **Bấm vào bất kỳ bước `01..09` nào:** Mở rộng xem chi tiết `Suy luận của Agent (thought)`, `JSON Input` và `JSON Output` để dễ kiểm tra và debug.
- **Tự động cập nhật Live (Polling thông minh `3s` chỉ khi có phiên đang `RUNNING` / `WAITING_ASYNC`):** Người dùng nhìn thấy từng bước chạy nhảy số trực tiếp trên màn hình; đồng thời linh vật **Pengu** phản ứng chúc mừng khi Agent hoàn thành hoặc gọi duyệt!
- **Slide-over Drawer `+ Phiên chạy mới`:** Chọn Mục tiêu (`Từ Hộp duyệt` / `Từ Truyện cụ thể` / `Chỉ Săn & Sơ tuyển`), chọn `Brand Kit`, chọn Cấp tự chủ (`Copilot 2 chặng` / `Semi-Auto 1-click duyệt đăng` / `Full Autonomous`), chọn Chiến lược vẽ (`API Tự động` / `Chờ Chrome Extension $0`), và ô nhập chỉ thị riêng.
- **Slide-over Drawer `Lịch tự động hàng ngày`:** Bật/tắt lịch chạy tự động (VD: `08:00` mỗi sáng theo giờ Việt Nam) để Pengu tự chuẩn bị sẵn truyện mới mỗi ngày.

---

## 7. REST API Endpoints (`apps/api/src/modules/agent/agent.controller.ts`)

- `POST /api/v1/agent/runs` — Khởi tạo & đẩy phiên chạy mới vào queue `agent-orchestrator`.
- `GET /api/v1/agent/runs` — Danh sách các phiên chạy (phân trang, lọc theo `status`).
- `GET /api/v1/agent/runs/:id` — Chi tiết phiên chạy kèm toàn bộ `steps[]` và thông tin preview `Comic` / `Story`.
- `POST /api/v1/agent/runs/:id/approve` — Duyệt checkpoint (`{ decision: "APPROVE" | "REJECT", note?: string, scheduledAt?: string, accountIds?: string[] }`) và đánh thức Agent chạy tiếp.
- `POST /api/v1/agent/runs/:id/resume` — Đánh thức phiên chạy đang chờ ảnh thủ công/Chrome Extension (`WAITING_APPROVAL` tại bước `ARTWORK_EXTENSION`) hoặc thử lại bước lỗi.
- `POST /api/v1/agent/runs/:id/cancel` — Hủy phiên chạy ngay lập tức.
- `GET / POST / PATCH / DELETE /api/v1/agent/schedules` — Quản lý cấu hình lịch chạy Autopilot định kỳ.

---

## 8. Lộ trình Triển khai 4 Phase (Chắc chắn, Có Unit Test ở Từng Lớp)

| Phase | Phạm vi công việc | Kết quả đạt được | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Schema, Dual-Protocol LLM Client & Tool Registry** | Migration `agent_runs`, `agent_steps`, `agent_schedules`; xây `AgentLlmClient` (hỗ trợ cả OpenAI/Gemini native `tool_calls` lẫn parser JSON/tag cho Qwen-27B); định nghĩa chuẩn `AgentToolRegistry` + 12 tools bọc các service sẵn có | Bộ khung gọi `tool_call` chạy chuẩn với cả FIT-AI Qwen-27B và Gemini, tự động ghi `AiUsageAudit` & `Idempotency` | ~3–4 giờ |
| **Phase 2: Re-entrant Agent Harness & BullMQ Worker** | Xây `AgentHarnessService` (Compact State Snapshot, 3 Hard Guardrails, xử lý `WAITING_ASYNC` chờ vẽ ảnh & `WAITING_APPROVAL` tại checkpoint) + `AgentOrchestratorProcessor` + `AgentController` | Chạy được trọn vẹn 1 phiên E2E từ API/Swagger, tạm dừng khi vẽ ảnh hoặc xin duyệt và resume mượt mà | ~3–4 giờ |
| **Phase 3: Giao diện `07 Autopilot` (`/agent`) & Lịch Định kỳ** | Xây trang `/agent` (Master-Detail Run Console, Live Step Timeline, Checkpoint Approval Box, Launch Run Drawer, Daily Schedule Drawer), thêm mục `07 Autopilot` trên `TopNav` + nút `Giao Agent sản xuất` ở Kho truyện/Hộp duyệt + `AgentSchedulerService` | Giao diện điều khiển Agent trực quan, thuần chữ Editorial sắc nét, duyệt bài 1-click ngay trên web | ~3–4 giờ |
| **Phase 4: Unit/Integration Tests, Manual Test Guide & Nghiệm thu** | Viết unit tests cho `AgentLlmClient` (native + Qwen `<think>`/`<tool_call>` fallback), `AgentHarnessService` (guardrail chặn đăng chưa duyệt, loop breaker, async resume), cập nhật `manual-test-guide.md` & `README.md` | 100% tests pass, 0 lỗi TypeScript, hoàn tất mảnh ghép tự động hóa cuối cùng của Pengu | ~2 giờ |

---

## 9. Tiêu chí Nghiệm thu (Definition of Done)

- [ ] **Tương thích hoàn toàn với FIT-AI `Qwen-27B` & `Gemini`:** Gọi `tool_call` ổn định không lỗi parse dù model trả native `tool_calls` hay `<think>...<tool_call>{...}` trong văn bản.
- [ ] **Không treo worker / Không đốt Redis:** Khi chờ vẽ 8–10 ảnh hoặc chờ người duyệt, worker giải phóng ngay lập tức; resume chạy tiếp chính xác từ bước đang dừng.
- [ ] **An toàn tuyệt đối:** Không bao giờ tự đăng bài MXH ở chế độ `COPILOT` / `SEMI_AUTO` nếu chưa có xác nhận `approve` từ người dùng; không bao giờ vượt `maxSteps` hoặc trần `$2/ngày` của `AiUsageGuard`.
- [ ] **Linh hoạt `$0` Web AI:** Chế độ `PAUSE_FOR_WEB_EXTENSION` dừng đúng sau bước Linter để người dùng đẩy ảnh từ Gemini Extension rồi bấm Tiếp tục hoàn tất Render + Caption + Publish.
