# Kế hoạch Xây dựng Pengu Agent Harness & `tool_call` Orchestrator

> **Mục tiêu:** Xây dựng lớp điều phối tự chủ (**Durable Re-entrant Agent Harness**) nằm phía trên toàn bộ các module nghiệp vụ và 5 trụ cột an toàn đã hoàn thiện của Pengu — cho phép AI tự động thực hiện trọn vẹn dây chuyền **Săn truyện → Chọn bài & Dịch → Chuyển thể & Viết Storyboard → Tự kiểm định & Sửa lỗi (Linter Loop) → Sinh ảnh → Render `1080×1350` → Viết Smart Caption → Xin duyệt / Lên lịch đăng Facebook & Instagram**, với khả năng tạm dừng/phục hồi bền vững (checkpointing), minh bạch từng bước gọi tool và tuyệt đối an toàn về chi phí.

---

## 1. Tư duy Kiến trúc Cốt lõi (5 Quyết định Thiết kế Bám sát Hạ tầng Thực tế)

Qua đối chiếu hạ tầng hiện tại của Pengu (`bullmq.config.ts`, Render `512MB RAM`, Upstash Redis `500k commands/tháng`, FIT-AI `Qwen-27B` + `Gemini`), Agent Harness được thiết kế theo **5 nguyên tắc thực chiến**:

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

5. **Phân công API Mặc định theo Công đoạn nhưng Không Khóa Cứng (Soft Task-Based AI Routing):**
   - Trong thực tế sản xuất, mỗi công đoạn cần một loại model khác nhau (VD: *Chấm điểm 30 bài* cần model nhanh/rẻ như `Gemini Flash-Lite` hoặc `Groq`; *Dịch văn học & Viết Storyboard* cần model sâu tiếng Việt như `FIT-AI Qwen-27B`; *Bộ não điều phối Agent* cần model gọi hàm chuẩn; *Vẽ khung tranh* dùng `Cloudflare Flux`).
   - Người dùng cài đặt **API mặc định cho từng công đoạn** ngay tại `06 Hệ thống → 02 AI Providers`, áp dụng chung cho cả thao tác bấm tay lẫn Agent. Tuy nhiên cơ chế này **hoàn toàn mềm dẻo (non-strict)**: có thể ghi đè riêng cho từng phiên chạy Agent, ghi đè ngay trong từng lệnh `tool_call` cụ thể, và tự động trượt mềm (fallback) sang key khác nếu API mặc định gặp lỗi `429`/mất kết nối.

---

## 2. Cơ chế Phân công API Mặc định theo Công đoạn & Tùy biến Mềm (`AiTaskRoutingService`)

### 2.1. Danh mục 10 Công đoạn AI chuẩn hóa (`AiTaskKey`)

| Mã Công đoạn (`taskKey`) | Nhóm | Mô tả hoạt động | Gợi ý phân công tối ưu |
| :--- | :---: | :--- | :--- |
| `AGENT_PLANNER` | LLM | Bộ não suy luận & quyết định gọi `tool_call` của Agent | Model gọi hàm ổn định (`Gemini 2.5 Flash` / `Qwen-27B`) |
| `STORY_SCORE` | LLM | Chấm điểm ứng viên & gợi ý Top-2 Direction | Model nhanh, chi phí thấp (`Gemini Flash-Lite` / `Groq`) |
| `TREND_SYNTHESIS` | LLM | Giải phẫu xu hướng Apify & Remix hạt giống truyện | Model ngữ cảnh rộng (`Gemini Flash` / `Qwen-27B`) |
| `STORY_LOCALIZE` | LLM | Dịch song ngữ truyện tiếng Anh sang tiếng Việt | Model văn phong tiếng Việt giàu cảm xúc (`Qwen-27B` / `Gemini`) |
| `STORY_ADAPT` | LLM | Chuyển thể bản thảo, rút Hook & hồ sơ nhân vật | Model phân tích cấu trúc truyện tốt |
| `STORYBOARD_WRITE` | LLM | Chia khung tranh, viết lời dẫn/thoại & `imagePrompt` | Model chủ lực tốt nhất đang có |
| `STORYBOARD_LINT_FIX` | LLM | Kiểm định sâu mạch truyện & tự sửa lỗi (`Auto-Fix`) | Model tuân thủ định dạng JSON chặt |
| `SOCIAL_CAPTION` | LLM | Viết Smart Caption cho Facebook / Instagram / TikTok | Model viết copywriting tự nhiên |
| `PANEL_IMAGE` | IMAGE | Vẽ ảnh từng khung tranh (`1080×1350`) | `Cloudflare Workers AI Flux` / `HuggingFace` |
| `CHARACTER_SHEET` | IMAGE | Vẽ bảng tham chiếu nhân vật (`Character Sheet`) | `Together Flux` / `Cloudflare` / `Gemini Image` |

### 2.2. Chuỗi Phân giải 4 Tầng Mềm (Non-Strict 4-Tier Resolution Chain)

Mỗi khi hệ thống thực thi một công đoạn `taskKey`, `AiTaskRoutingService` tìm API Key & Model theo thứ tự ưu tiên từ cụ thể đến tổng quát, **không bao giờ khóa cứng gây gãy luồng**:

```mermaid
flowchart LR
    T1["Tầng 1: Ghi đè Từng Bước<br/>(tool_call aiOverride)"] -->|"Không chỉ định"| T2["Tầng 2: Ghi đè Theo Phiên Agent<br/>(AgentRun.routingOverrides)"]
    T2 -->|"Không chỉ định"| T3["Tầng 3: Mặc định Theo Công đoạn<br/>(Settings AiTaskRoute)"]
    T3 -->|"Chưa gán / Bị lỗi 429"| T4["Tầng 4: Trượt mềm Tự động<br/>(BYOK Mặc định chung -> .env -> Fallback)"]
```

1. **Tầng 1 — Ghi đè ở cấp `tool_call` / Bước lẻ (`Step Override`):**
   - Các tool sinh nội dung của Agent (`select_and_prepare_story`, `create_comic_and_storyboard`, `lint_storyboard`, `auto_fix_storyboard`, `dispatch_panel_images`, `generate_platform_captions`) đều có trường tùy chọn `aiOverride?: { credentialId?: string; provider?: string; model?: string }`.
   - Nhờ vậy, nếu người dùng dặn trong ô chỉ thị của phiên chạy: *"Riêng bước viết Storyboard hãy dùng Gemini 2.5 Pro, còn lại chạy mặc định"*, Agent có thể chủ động truyền `aiOverride` cho đúng bước đó!
2. **Tầng 2 — Tùy biến theo Phiên chạy hoặc Lịch định kỳ (`Run / Schedule Profile Override`):**
   - Khi mở Drawer **`+ Phiên chạy mới`** (hoặc cấu hình **`Lịch tự động`**) trong `/agent`, người dùng có thể bung mục *"Tùy chỉnh API cho phiên này"* để đổi riêng model cho 1–2 công đoạn bất kỳ (lưu vào `AgentRun.routingOverrides`), các công đoạn để *"Mặc định theo Settings"* sẽ rơi xuống Tầng 3.
3. **Tầng 3 — Mặc định theo Công đoạn trong Settings (`AiTaskRoute`):**
   - Cấu hình một lần tại **`06 Hệ thống → 02 AI Providers`**.
   - Mỗi công đoạn cho phép chọn:
     - `Theo Key mặc định chung` (`GLOBAL_DEFAULT`), hoặc
     - Một `AiCredential` cụ thể trong kho BYOK (VD: `FIT-AI Qwen-27B`, `OpenRouter`, `Gemini cá nhân`), hoặc một provider hệ thống (`system:gemini`, `system:openai`, `system:cloudflare`...).
     - **Hỗ trợ `modelOverride` trên cùng 1 API Key:** Ví dụ chỉ cần lưu **1 key OpenRouter hoặc 1 key Gemini duy nhất**, bạn vẫn gán được `gemini-3.5-flash-lite` cho `STORY_SCORE` và `gemini-2.5-flash` cho `STORYBOARD_WRITE` mà không cần nhập lặp lại API Key!
4. **Tầng 4 — Trượt mềm Tự động (`Non-Strict Graceful Fallback`):**
   - Nếu key/model được gán ở Tầng 1/2/3 bị tắt, bị xóa (`onDelete: SetNull`), hết hạn mức ngày hoặc trả lỗi mạng/`429` → hệ thống **không làm sập phiên Agent**, mà ghi log cảnh báo rồi tự động chuyển tiếp sang Key BYOK mặc định chung → Key `.env` hệ thống → Fallback Provider.
   - *(Cờ tùy chọn `strictRouting?: boolean` mặc định là `false`; chỉ khi người dùng chủ động bật `strict` trong trường hợp test riêng 1 model thì mới dừng ngay khi model đó lỗi.)*

### 2.3. Truyền Ngữ cảnh Trong suốt qua `AiExecutionContext`
- Nâng cấp `apps/api/src/modules/ai/ai-execution-context.ts` (`AsyncLocalStorage`) đã có sẵn để mang thêm `{ taskKey, runRoutingOverrides, stepOverride }`.
- Nhờ đó, **cả khi bạn bấm tay thủ công trên giao diện web** (Chấm điểm ở Hộp duyệt, Dịch bài, Tạo Storyboard, Sinh Caption) **lẫn khi Agent chạy tự động**, toàn bộ hệ thống đều tuân theo đúng bảng phân công API mặc định bạn đã cài trong Settings!

---

## 3. Vòng đời Phiên chạy Agent (State Machine & Checkpoints)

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

## 4. Danh mục 12 `tool_call` Chuẩn hóa của Pengu Agent (`AgentToolRegistry`)

Mỗi tool định nghĩa bằng **Zod Schema** (tự động xuất ra JSON Schema chuẩn OpenAI `parameters` & Gemini `functionDeclarations`) và trả về chuẩn `AgentToolResult<T>`:
`{ ok: boolean; summary: string; data?: T; errorCode?: string; retryable?: boolean; yieldState?: "WAITING_ASYNC" | "WAITING_APPROVAL" }`

> **Ghi chú tùy biến AI mềm:** Tất cả các tool có gọi AI (`#4`, `#5`, `#6`, `#7`, `#9`, `#11`) đều chấp nhận thêm tham số tùy chọn `aiOverride?: { credentialId?: string, provider?: string, model?: string }`. Nếu bỏ trống, hệ thống tự dùng API mặc định của công đoạn tương ứng trong `AiTaskRoutingService`.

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

## 5. Thiết kế Database Schema (`apps/api/prisma/schema.prisma`)

Thêm 4 bảng gọn, rõ ràng (`AiTaskRoute` cho phân công API theo công đoạn + 3 bảng `AgentRun`, `AgentStep`, `AgentSchedule`):

```prisma
model AiTaskRoute {
  id            String        @id @default(uuid()) @db.Uuid
  ownerId       String        @default("default") @db.VarChar(100)
  taskKey       String        @db.VarChar(50)      // AGENT_PLANNER | STORY_SCORE | STORY_LOCALIZE | STORY_ADAPT | STORYBOARD_WRITE | STORYBOARD_LINT_FIX | TREND_SYNTHESIS | SOCIAL_CAPTION | PANEL_IMAGE | CHARACTER_SHEET
  credentialId  String?       @db.Uuid             // Trỏ tới AiCredential trong BYOK Vault (null = dùng provider hệ thống hoặc mặc định chung)
  provider      String?       @db.VarChar(40)      // openai | gemini | cloudflare | huggingface | together | pollinations
  modelOverride String?       @db.VarChar(150)     // Cho phép dùng cùng 1 API Key nhưng gán model khác nhau cho từng công đoạn
  isEnabled     Boolean       @default(true)
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  credential AiCredential? @relation(fields: [credentialId], references: [id], onDelete: SetNull)

  @@unique([ownerId, taskKey])
  @@index([ownerId, isEnabled])
  @@map("ai_task_routes")
}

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
  routingOverrides      Json      @default("{}")                            // Ghi đè mềm API/Model theo từng taskKey riêng cho phiên chạy này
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
  brandKitId       String?   @db.Uuid
  routingOverrides Json      @default("{}")        // Ghi đè mềm API/Model cho lịch chạy định kỳ này
  userInstruction  String?   @db.Text
  lastRunAt       DateTime?
  lastRunId       String?   @db.Uuid
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([ownerId, isEnabled])
  @@map("agent_schedules")
}
```

---

## 6. Kiến trúc Module Backend & Quản lý Context (Chống Phình Token)

### 6.1. Cấu trúc thư mục (`apps/api/src/modules/ai/` & `apps/api/src/modules/agent/`)
```text
apps/api/src/modules/ai/
├── ai-task-routing.service.ts          # Phân giải 4 tầng mềm (Step -> Run -> Settings AiTaskRoute -> Global Fallback)
├── ai-task-routing.controller.ts       # GET / PUT / DELETE /api/v1/ai/routing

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

### 6.2. Kỹ thuật Compact State Snapshot (Tiết kiệm 80% Token mỗi lượt gọi LLM)
Sai lầm phổ biến nhất khi viết Agent là nhồi toàn bộ văn bản truyện dài 4.000 chữ + 10 khung JSON Storyboard + toàn bộ lịch sử 15 lượt chat vào mọi bước gọi LLM → vừa tốn tiền vừa làm Qwen-27B bị loạn ngữ cảnh!
- **Giải pháp của Pengu Harness:**
  - Các tool **không trả cục JSON khổng lồ** về lại lịch sử hội thoại của LLM, mà lưu dữ liệu thật vào DB (`Story`, `ComicVersion`, `Panel`) và chỉ trả cho LLM **bản tóm tắt trạng thái cực gọn (~150–300 tokens)**, ví dụ:
    `{ ok: true, comicId: "...", versionId: "...", panelCount: 8, summary: "Đã tạo Storyboard 8 khung hướng SYMBOLIC_ABSTRACT. Bước tiếp theo bắt buộc: gọi lint_storyboard." }`
  - Ở đầu mỗi Tick, Harness tự bơm một khối **`[LIVE WORKSPACE SNAPSHOT]`** (khoảng 12 dòng: `storyId`, `comicId`, `versionId`, `lintScore`, `lintPassed`, `panelsWithImages: 8/8`, `renderedSlides: 8`, `captionsReady: ["FACEBOOK"]`, `approvedCheckpoints: [...]`) → dù phiên chạy tạm dừng 2 ngày mới resume, Agent vẫn nắm chính xác 100% trạng thái thực tế mà chỉ tốn `< 1.500 input tokens` mỗi bước!

### 6.3. Ba Chốt Chặn Cứng Bằng Code (Hard-Coded Harness Guardrails)
Không bao giờ chỉ dặn bằng lời trong prompt — Harness chặn cứng bằng TypeScript trong `AgentToolRegistry`:
1. **No-Render-Before-Lint Gate:** Nếu Agent gọi `dispatch_panel_images` hoặc `render_comic_slides` khi `ComicVersion` chưa chạy `lint_storyboard` (hoặc còn lỗi `ERROR` nghiêm trọng mà chưa qua duyệt người dùng) → Tool tự trả lỗi nhắc gọi `lint_storyboard` trước.
2. **Hard Approval Gate:** Nếu `autonomyMode !== "FULL_AUTONOMOUS"` mà LLM tự ý gọi `schedule_social_publish` khi chưa có chữ ký `approvedCheckpoints.includes("PUBLISH")` trong DB → Harness **chặn lệnh đăng ngay lập tức** và tự động chuyển phiên sang `WAITING_APPROVAL`!
3. **Max Steps & Loop Breaker:** Giới hạn `maxSteps = 18` (cấu hình được) + phát hiện nếu LLM gọi lặp cùng 1 tool với cùng tham số 2 lần liên tiếp → tự ngắt để bảo vệ ngân sách.

---

## 7. Thiết kế Giao diện Frontend: Settings Routing Matrix & `07 Autopilot` (`/agent`)

Bám sát tuyệt đối hệ thống **Darkroom & Archival Print** (`0px` góc vuông, `Paper / Darkroom`, thuần chữ sắc nét, **không dùng icon/emoji trang trí**):

### 7.0. Bảng Phân công API Mặc định theo Công đoạn (`/settings?tab=ai` — `AiTaskRoutingPanel.tsx`)
Đặt ngay bên dưới bảng **BYOK AI Key Vault** trong trang `06 Hệ thống`:
- Bảng ma trận 10 dòng tương ứng 10 công đoạn (`Bộ não Agent`, `Chấm điểm truyện`, `Dịch song ngữ`, `Chuyển thể kịch bản`, `Viết Storyboard`, `Kiểm định & Tự sửa Linter`, `Phân tích Trend`, `Viết Smart Caption`, `Vẽ ảnh khung tranh`, `Vẽ Character Sheet`).
- Mỗi dòng gồm 3 cột điều khiển gọn:
  1. **Chọn Nguồn API / Key mặc định:** Dropdown liệt kê `Theo Key mặc định chung (Auto)` + toàn bộ các key bạn đã lưu trong BYOK Vault (VD: `FIT-AI Qwen-27B`, `Google Gemini`, `Cloudflare Flux`...) + các provider hệ thống.
  2. **Model cụ thể (Tùy chọn ghi đè):** Ô nhập nhanh tên model (để trống sẽ lấy đúng model mặc định của Key đó).
  3. **Trạng thái hiệu lực:** Hiển thị rõ model thực tế sẽ chạy + nhãn `Tự động fallback nếu lỗi`.
- Đổi lựa chọn lưu tức thì và cập nhật in-memory cache `0ms` (không cần restart server).

### 7.1. Điều hướng & Điểm kích hoạt nhanh
- Trên `TopNav.tsx`: Thêm mục **`07 Autopilot`** (`/agent`), đẩy `Hướng dẫn` thành **`08 Hướng dẫn`**.
- Thêm nút tắt **`Giao Agent sản xuất →`** ngay trong `01 Hộp duyệt` (trên bài đã chọn) và `03 Kho truyện` để bắn thẳng `storyId` sang `/agent?storyId=...` chỉ với 1 click!

### 7.2. Bố cục Trang `/agent` (Master-Detail Console kiểu Linear)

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
- **Slide-over Drawer `+ Phiên chạy mới`:**
  - Chọn Mục tiêu (`Từ Hộp duyệt` / `Từ Truyện cụ thể` / `Chỉ Săn & Sơ tuyển`), chọn `Brand Kit`, chọn Cấp tự chủ (`Copilot 2 chặng` / `Semi-Auto 1-click duyệt đăng` / `Full Autonomous`), chọn Chiến lược vẽ (`API Tự động` / `Chờ Chrome Extension $0`), và ô nhập chỉ thị riêng.
  - **Khối thu gọn `Tùy biến API cho riêng phiên này (Không bắt buộc)`:** Mặc định mọi công đoạn đều hiện `Theo mặc định Settings (...)`; khi cần thử nghiệm hoặc ưu tiên bài đặc biệt, người dùng có thể đổi nhanh API/Model cho riêng `Bộ não Agent`, `Viết Storyboard` hoặc `Vẽ ảnh` ngay trong phiên đó mà không làm thay đổi cài đặt gốc ở Settings!
- **Slide-over Drawer `Lịch tự động hàng ngày`:** Bật/tắt lịch chạy tự động (VD: `08:00` mỗi sáng theo giờ Việt Nam) kèm tùy chọn ghi đè API riêng cho lịch chạy ban đêm/sáng.

---

## 8. REST API Endpoints (`ai-task-routing.controller.ts` & `agent.controller.ts`)

### Phân công API theo Công đoạn (`/api/v1/ai/routing`)
- `GET /api/v1/ai/routing` — Lấy bảng 10 công đoạn kèm cấu hình đã lưu, danh sách BYOK credentials khả dụng và provider/model thực tế đang được phân giải cho từng công đoạn.
- `PUT /api/v1/ai/routing` — Lưu hàng loạt (hoặc từng dòng) cấu hình API mặc định & `modelOverride` cho các công đoạn (`{ routes: [{ taskKey, credentialId?, provider?, modelOverride? }] }`).
- `DELETE /api/v1/ai/routing/:taskKey` — Đặt lại 1 công đoạn về chế độ `Theo Key mặc định chung`.

### Điều phối Phiên chạy Agent (`/api/v1/agent/...`)

- `POST /api/v1/agent/runs` — Khởi tạo & đẩy phiên chạy mới vào queue `agent-orchestrator`.
- `GET /api/v1/agent/runs` — Danh sách các phiên chạy (phân trang, lọc theo `status`).
- `GET /api/v1/agent/runs/:id` — Chi tiết phiên chạy kèm toàn bộ `steps[]` và thông tin preview `Comic` / `Story`.
- `POST /api/v1/agent/runs/:id/approve` — Duyệt checkpoint (`{ decision: "APPROVE" | "REJECT", note?: string, scheduledAt?: string, accountIds?: string[] }`) và đánh thức Agent chạy tiếp.
- `POST /api/v1/agent/runs/:id/resume` — Đánh thức phiên chạy đang chờ ảnh thủ công/Chrome Extension (`WAITING_APPROVAL` tại bước `ARTWORK_EXTENSION`) hoặc thử lại bước lỗi.
- `POST /api/v1/agent/runs/:id/cancel` — Hủy phiên chạy ngay lập tức.
- `GET / POST / PATCH / DELETE /api/v1/agent/schedules` — Quản lý cấu hình lịch chạy Autopilot định kỳ.

---

## 9. Lộ trình Triển khai 4 Phase (Chắc chắn, Có Unit Test ở Từng Lớp)

| Phase | Phạm vi công việc | Kết quả đạt được | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Task-Based AI Routing, Schema & Tool Registry** | Migration `ai_task_routes`, `agent_runs`, `agent_steps`, `agent_schedules`; xây `AiTaskRoutingService` (phân giải 4 tầng mềm + cache `0ms`) & `AiTaskRoutingPanel.tsx` trong `/settings?tab=ai`; xây `AgentLlmClient` + `AgentToolRegistry` (12 tools có `aiOverride`) | Cài được API mặc định cho từng công đoạn ngay trong Settings (dùng cho cả bấm tay & Agent); gọi `tool_call` chuẩn trên cả Qwen-27B & Gemini | ~4 giờ |
| **Phase 2: Re-entrant Agent Harness & BullMQ Worker** | Xây `AgentHarnessService` (Compact State Snapshot, `routingOverrides` theo phiên, 3 Hard Guardrails, xử lý `WAITING_ASYNC` & `WAITING_APPROVAL`) + `AgentOrchestratorProcessor` + `AgentController` | Chạy trọn vẹn 1 phiên E2E từ API/Swagger, hỗ trợ ghi đè API mềm theo phiên/bước và fallback mượt khi lỗi | ~3–4 giờ |
| **Phase 3: Giao diện `07 Autopilot` (`/agent`) & Lịch Định kỳ** | Xây trang `/agent` (Master-Detail Run Console, Live Step Timeline hiện rõ model/API từng bước, Checkpoint Approval Box, Launch Run Drawer có mục tùy biến API theo phiên, Daily Schedule Drawer) + `TopNav` + nút `Giao Agent sản xuất` | Giao diện điều khiển Agent trực quan, thuần chữ Editorial sắc nét, linh hoạt tối đa nhưng không rườm rà | ~3–4 giờ |
| **Phase 4: Unit/Integration Tests, Manual Test Guide & Nghiệm thu** | Viết unit tests cho `AiTaskRoutingService` (4 tầng ưu tiên + non-strict fallback), `AgentLlmClient`, `AgentHarnessService`, cập nhật `manual-test-guide.md` & `README.md` | 100% tests pass, 0 lỗi TypeScript, hoàn tất mảnh ghép tự động hóa cuối cùng của Pengu | ~2 giờ |

---

## 10. Tiêu chí Nghiệm thu (Definition of Done)

- [ ] **Phân công API theo công đoạn mềm dẻo (Non-Strict Routing):** Cài được API/Model mặc định riêng cho từng công đoạn trong `/settings?tab=ai`; ghi đè được ở cấp Phiên Agent hoặc từng `tool_call`; tự động trượt mềm sang key dự phòng khi API mặc định gặp lỗi hoặc hết hạn mức.

- [ ] **Tương thích hoàn toàn với FIT-AI `Qwen-27B` & `Gemini`:** Gọi `tool_call` ổn định không lỗi parse dù model trả native `tool_calls` hay `<think>...<tool_call>{...}` trong văn bản.
- [ ] **Không treo worker / Không đốt Redis:** Khi chờ vẽ 8–10 ảnh hoặc chờ người duyệt, worker giải phóng ngay lập tức; resume chạy tiếp chính xác từ bước đang dừng.
- [ ] **An toàn tuyệt đối:** Không bao giờ tự đăng bài MXH ở chế độ `COPILOT` / `SEMI_AUTO` nếu chưa có xác nhận `approve` từ người dùng; không bao giờ vượt `maxSteps` hoặc trần `$2/ngày` của `AiUsageGuard`.
- [ ] **Linh hoạt `$0` Web AI:** Chế độ `PAUSE_FOR_WEB_EXTENSION` dừng đúng sau bước Linter để người dùng đẩy ảnh từ Gemini Extension rồi bấm Tiếp tục hoàn tất Render + Caption + Publish.
