# Kế hoạch Pre-Agent Readiness Sprint (v2 — Codebase-Verified Specification)

> **Mục tiêu:** Hoàn thiện 5 trụ cột nền tảng — **AI Cost & Budget Guardrail**, **Idempotency & Step Recovery**, **Storyboard Linter (2 tầng + Auto-Fix)**, **Smart Platform Caption Generator**, và **Brand Kit v1** — để khi bước sang xây dựng **Autonomous Agent Harness & `tool_call`**, Agent vận hành ổn định từ đầu đến cuối mà **không đốt quota, không tạo Comic/đăng bài trùng, không đưa kịch bản lỗi đi vẽ, và giữ đúng bản sắc kênh**.

---

## 0. Kết quả Rà soát Codebase & Hiệu chỉnh Kỹ thuật (Audit Highlights)

Qua đối chiếu trực tiếp với mã nguồn thực tế (`schema.prisma`, `ComicsController`, `RendererController`, `ImagesController`, `PublishController`, `AiService`, `StoryboardPage.tsx`, `PublishPage.tsx`), kế hoạch v2 này đã hiệu chỉnh **7 điểm quan trọng** để tránh lỗi khi triển khai:

1. **Chuẩn hóa 100% đường dẫn API thực tế (có `versionId`):**
   - Sinh Storyboard thực tế là `POST /api/v1/comics/:id/versions` (không phải `/storyboard`).
   - Sinh ảnh hàng loạt là `POST /api/v1/comics/:id/versions/:versionId/generate-images` (bổ sung vào diện bảo vệ Idempotency để Agent retry không đẩy trùng 10 job BullMQ).
   - Render PNG là `POST /api/v1/comics/:id/versions/:versionId/render`.
   - Đăng MXH là `POST /api/v1/comics/:id/social-publish`.
   - Linter & Auto-Fix phải gắn theo `versionId`: `POST /api/v1/comics/:id/versions/:versionId/lint` và `.../auto-fix`.
2. **Lưu trữ trạng thái Lint & Đếm vòng Auto-Fix bền vững:**
   - Model `ComicVersion` hiện tại chưa có cột `metadata`. Kế hoạch bổ sung cột `metadata Json @default("{}")` vào `ComicVersion` để lưu `lintReport` gần nhất và bộ đếm `autoFixCount` (`<= 2` vòng cứng trong DB), đồng thời tự chuyển sang chế độ chỉ sửa chữ (`scope: "text_only"`) nếu phiên bản đó đã có ảnh `PANEL_IMAGE` để không làm lệch tranh đã vẽ.
3. **Đồng bộ ngưỡng chữ Linter với `StoryboardPage.tsx` & `DirectionRegistry`:**
   - Khớp chính xác ngưỡng đang dùng ở Frontend (`NARRATION_RECOMMENDED_LIMIT = 90`, `WARN = 95`, `ERROR > 135` ký tự) và kiểm tra `panel.cameraAngle` theo đúng `getDirection(comic.direction).slotOptions` + cờ `requiresCharacters`.
4. **Tận dụng `LlmTelemetryDto` sẵn có + `AsyncLocalStorage` cho Background Workers:**
   - `LlmTelemetryDto` (`apps/api/src/schemas/story/adaptation.dto.ts`) đã trả sẵn `inputTokens`, `outputTokens`, `latencyMs`, `provider`, `model`. Dùng `AsyncLocalStorage` (`AiExecutionContext`) để truyền `correlationId`, `comicId`, `ownerId` xuyên qua cả HTTP request lẫn BullMQ worker mà không phải sửa chữ ký của 20 hàm cũ.
   - Mốc reset ngân sách ngày đặt mặc định lúc **`00:00 UTC` = `07:00 sáng giờ Việt Nam (GMT+7)`**, khớp 100% với giờ khôi phục hạn mức `$2/ngày` của **FIT-AI**!
5. **Chống Race-Condition & Deadlock trong `IdempotencyService`:**
   - Dùng khóa `UNIQUE ("key")` mức PostgreSQL (bắt mã lỗi Prisma `P2002`) + cơ chế **Stale Lock Takeover** (nếu bản ghi `IN_PROGRESS` bị treo quá `120s` do crash server thì cho phép thu hồi chạy lại) + lớp chặn trùng cấp nghiệp vụ `(comicVersionId, socialAccountId)` trong `SocialPublishService`.
6. **An toàn khóa ngoại (`onDelete: SetNull`) & Manual Prompt Bridge cho Caption:**
   - `BrandKit` nối khóa ngoại tùy chọn tới `ArtStyle` và `SocialAccount` với `onDelete: SetNull` để khi xóa style/ngắt kết nối Page không làm gãy Brand Kit.
   - `Smart Caption Generator` hỗ trợ đầy đủ cả **API AI**, **Deterministic Fallback**, và **Copy Prompt Bridge** (`GET /api/v1/comics/:id/caption-prompt`) theo đúng triết lý `$0 / Hybrid` của Pengu.
7. **Chuẩn Giao diện Editorial (Zero Decorative Icons):**
   - Toàn bộ UI mới bám sát token **Darkroom & Archival Print** (`globals.css`), góc vuông `0px`, thuần chữ sắc nét, **không dùng emoji/icon trang trí**.

---

## 1. Kiến trúc Tổng thể: 5 Trụ cột Bảo vệ Agent Loop

```mermaid
flowchart TB
    BK["5. BRAND KIT v1<br/>Giọng văn · Direction · ArtStyle<br/>Page/IG mặc định · Hashtag Bank"] -.->|"Ngữ cảnh kênh (North Star)"| AGENT["AGENT HARNESS & tool_call<br/>(Sprint tiếp theo)"]

    subgraph Safety["Lớp An toàn & Phục hồi (Safety Rail)"]
        COST["1. AI COST & BUDGET GUARD<br/>AiUsageAudit · Reset 07:00 GMT+7<br/>Daily USD/Image Cap · Per-Run Call Cap"]
        IDEM["2. IDEMPOTENCY ENGINE<br/>IdempotencyRecord · Atomic P2002 Lock<br/>Stale Lock Recovery · Publish Dedup"]
    end

    subgraph Quality["Lớp Chất lượng & Khép kín E2E"]
        LINT["3. STORYBOARD LINTER<br/>Rule Engine (0ms) + LLM Critique<br/>Self-Correction Auto-Fix (max 2 vòng)"]
        CAP["4. SMART CAPTION GENERATOR<br/>Facebook · Instagram · TikTok<br/>AI + Prompt Bridge + BrandKit Tone"]
    end

    AGENT --> COST
    AGENT --> IDEM
    AGENT --> LINT
    AGENT --> CAP
```

---

## 2. Đặc tả Kỹ thuật Chi tiết 5 Trụ cột

### Trụ cột 1: AI Cost Tracking & Budget Guardrail (`AiUsageAudit` + `AiUsageGuardService`)

#### A. Database Schema (`apps/api/prisma/schema.prisma`)
```prisma
model AiUsageAudit {
  id            String   @id @default(uuid()) @db.Uuid
  ownerId       String   @default("default") @db.VarChar(100)
  category      String   @db.VarChar(20)      // LLM | IMAGE
  provider      String   @db.VarChar(40)      // openai | gemini | cloudflare | huggingface | together | pollinations | fallback
  model         String   @db.VarChar(150)
  operation     String   @db.VarChar(60)      // score | localize | adapt | storyboard | seed | trend_synth | trend_remix | lint | auto_fix | caption | image_gen
  keySource     String   @default("SYSTEM_ENV") @db.VarChar(20) // BYOK | SYSTEM_ENV
  inputTokens   Int      @default(0)
  outputTokens  Int      @default(0)
  imageCount    Int      @default(0)
  estimatedUsd  Float    @default(0)
  durationMs    Int      @default(0)
  status        String   @default("OK") @db.VarChar(20) // OK | FAILED | BLOCKED
  errorMessage  String?  @db.Text
  correlationId String?  @db.VarChar(100)     // workflowRunId / agentRunId
  comicId       String?  @db.Uuid
  createdAt     DateTime @default(now())

  @@index([ownerId, createdAt])
  @@index([category, provider, createdAt])
  @@index([correlationId])
  @@map("ai_usage_audits")
}
```

#### B. Ngữ cảnh Thực thi & Hook Tập trung (`apps/api/src/modules/ai/`)
- **`ai-execution-context.ts` (`AsyncLocalStorage`):**
  - Lưu `{ ownerId?: string; correlationId?: string; comicId?: string; operation?: string; allowBudgetOverride?: boolean }`.
  - Cho phép bất kỳ Controller, BullMQ Processor hay Agent Runner nào bọc `runWithAiContext({ correlationId, comicId }, () => ...)` mà không cần sửa chữ ký các hàm trung gian.
- **`ai-usage-guard.service.ts`:**
  - **Cửa sổ ngân sách ngày:** Tính từ mốc `00:00 UTC` gần nhất (tương đương **`07:00 sáng GMT+7`**, khớp chính xác thời điểm reset quota `$2/ngày` của FIT-AI; có thể đổi qua `AI_BUDGET_RESET_HOUR_UTC`).
  - **3 Trần bảo vệ cứng (Pre-call Check `assertWithinBudget`):**
    1. `AI_DAILY_BUDGET_USD` (mặc định `2.00` USD/ngày cho các lệnh gọi tính phí; không chặn `fallback` hoặc `pollinations` `$0`).
    2. `AI_DAILY_MAX_IMAGES` (mặc định `80` ảnh/ngày — chặn vòng lặp lỗi bắn hàng trăm request vẽ ảnh).
    3. `AI_MAX_CALLS_PER_RUN` (mặc định `25` lệnh AI trên cùng 1 `correlationId` — cắt ngay nếu Agent bị kẹt vòng lặp vô hạn).
    - Khi chạm trần: ghi 1 dòng `status: "BLOCKED"` và ném `HttpException(429, { errorCode: "AI_BUDGET_EXCEEDED", retryable: false, ... })`.
  - **Ước tính Token & Đơn giá (`estimateCostUsd`):**
    - Nếu provider không trả `inputTokens` / `outputTokens`, tự ước lượng an toàn `Math.ceil(charCount / 3.8)`.
    - Bảng giá tham chiếu (cấu hình được):
      - `openai` (FIT-AI `Qwen-27B` / `gpt-4o-mini`): `$0.20 / 1M in` + `$0.60 / 1M out`.
      - `gemini` (`gemini-2.5-flash` / `3.5-flash-lite`): `$0.15 / 1M in` + `$0.60 / 1M out`.
      - `cloudflare` / `huggingface` / `pollinations` / `fallback`: `$0.00` (vẫn ghi nhận `imageCount: 1` và `durationMs`).
      - `together` / `openai-image` / `gemini-image`: `$0.003 – $0.04 / ảnh` tùy model.
  - **Điểm móc duy nhất (Zero Duplication):**
    1. Trong `AiService.runWithFallback`: kiểm tra trần trước vòng lặp; ghi `AiUsageAudit` cho từng lần thử (kể cả khi provider chính lỗi `FAILED` rồi chuyển sang provider dự phòng `OK`).
    2. Trong `ImageGenerationService.generate`: kiểm tra trần ảnh trước khi vẽ; ghi `AiUsageAudit` (`category: "IMAGE"`, `imageCount: 1`, `durationMs`).

#### C. API & Frontend UI
- `GET /api/v1/ai/usage/summary` → trả về:
  - `windowStartIso` (mốc 07:00 sáng nay), `dailyBudgetUsd`, `todaySpentUsd`, `todayTokens`, `todayImages`, `dailyMaxImages`, `monthSpentUsd`, `byProvider[]`, `byOperation[]`, `recentLogs[]` (20 dòng gần nhất).
- **UI (`apps/web/src/features/settings/components/AiUsageMeterPanel.tsx`):**
  - Đặt ngay trong `/settings?tab=ai` (phía dưới `AiCredentialsPanel`).
  - Hiển thị 3 ô chỉ số kiến trúc gọn: **CHI PHÍ HÔM NAY (`$X.XXX / $2.00`)**, **ẢNH ĐÃ VẼ HÔM NAY (`X / 80`)**, **TỔNG TOKENS HÔM NAY**, kèm bảng nhật ký 10 lệnh gọi AI gần nhất (Thời gian · Tác vụ · Model · Tokens/Ảnh · Độ trễ · Trạng thái).

---

### Trụ cột 2: Idempotency & Phục hồi Theo Bước (`IdempotencyRecord` + `IdempotencyService`)

#### A. Database Schema (`apps/api/prisma/schema.prisma`)
```prisma
model IdempotencyRecord {
  id           String   @id @default(uuid()) @db.Uuid
  ownerId      String   @default("default") @db.VarChar(100)
  key          String   @unique @db.VarChar(180)
  scope        String   @db.VarChar(80)       // create_comic | create_version | generate_images | render_version | social_publish
  requestHash  String   @db.VarChar(64)       // SHA-256 canonical JSON payload
  status       String   @default("IN_PROGRESS") @db.VarChar(20) // IN_PROGRESS | COMPLETED | FAILED
  statusCode   Int      @default(200)
  responseJson Json?
  errorMessage String?  @db.Text
  lockedUntil  DateTime                       // Chống treo vĩnh viễn khi server crash giữa chừng
  expiresAt    DateTime
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([scope, createdAt])
  @@index([expiresAt])
  @@map("idempotency_records")
}
```

#### B. Logic Khóa Nguyên tử & Phục hồi (`apps/api/src/core/idempotency/idempotency.service.ts`)
- Đọc key từ header `Idempotency-Key` (hoặc `x-idempotency-key`) **hoặc** trường `idempotencyKey` trong JSON body (rất tiện cho Agent `tool_call`).
- Nếu **không có key** → chạy thẳng `handler()` (không ảnh hưởng bất kỳ luồng UI hiện tại nào).
- Nếu **có key** → chuẩn hóa `scopedKey = "${ownerId}:${scope}:${rawKey}"` và tính `requestHash` (SHA-256 của payload đã loại bỏ `idempotencyKey`):
  1. Thử `create` bản ghi `IN_PROGRESS` với `lockedUntil = now + 120s`, `expiresAt = now + 24h`.
  2. Nếu trúng lỗi `P2002` (key đã tồn tại), đọc bản ghi hiện có:
     - Khác `requestHash` → ném `409 Conflict` (`errorCode: "IDEMPOTENCY_PAYLOAD_MISMATCH"`, `retryable: false`).
     - `status === "COMPLETED"` → **trả về ngay `responseJson` đã lưu** kèm cờ `_idempotentReplay: true` (0 side-effect!).
     - `status === "IN_PROGRESS"` và `lockedUntil > now` → ném `409 Conflict` (`errorCode: "IDEMPOTENCY_IN_PROGRESS"`, `retryable: true`).
     - `status === "FAILED"` **hoặc** (`status === "IN_PROGRESS"` nhưng `lockedUntil <= now` — stale lock do crash) → cập nhật chiếm lại lock (`status: "IN_PROGRESS"`, `lockedUntil: now + 120s`) và cho chạy lại `handler()`!
- **Dọn rác tự động:** Bổ sung xóa các dòng `expiresAt < now` vào luồng dọn dẹp của `MaintenanceService` (hoặc lazy cleanup 1% xác suất mỗi lần ghi).

#### C. 5 Endpoint Thực tế Được Bảo vệ + Chốt chặn Kép cho Đăng MXH
1. `POST /api/v1/comics` (`scope: "create_comic"`)
2. `POST /api/v1/comics/:id/versions` (`scope: "create_version"`)
3. `POST /api/v1/comics/:id/versions/:versionId/generate-images` (`scope: "generate_images"`)
4. `POST /api/v1/comics/:id/versions/:versionId/render` (`scope: "render_version"`)
5. `POST /api/v1/comics/:id/social-publish` (`scope: "social_publish"`)
   - **Chốt chặn cấp nghiệp vụ (Domain Deduplication) trong `SocialPublishService.createPublishJobs`:** Kể cả khi không truyền `Idempotency-Key`, nếu đã tồn tại `PublishJob` của cùng `(comicVersionId, socialAccountId)` đang ở trạng thái `SCHEDULED` hoặc `PUBLISHING` (hoặc vừa `PUBLISHED` trong vòng 10 phút gần nhất) và `body.forceRepublish !== true` → từ chối tạo job trùng với thông báo rõ ràng!

---

### Trụ cột 3: Storyboard Linter & Vòng lặp Tự sửa (`StoryboardLinterService`)

#### A. Bổ sung cột `metadata` cho `ComicVersion` (`apps/api/prisma/schema.prisma`)
```prisma
model ComicVersion {
  // ... các cột hiện tại giữ nguyên ...
  metadata      Json     @default("{}") // Lưu { lintReport?: StoryboardLintReport, autoFixCount?: number }
}
```

#### B. Kiến trúc Kiểm định 2 Tầng (`apps/api/src/modules/comics/linter/`)
1. **Tầng 1 — Deterministic Rule Engine (`storyboard-rules.util.ts` — `0ms`, `$0`):**
   Đọc `Comic` (kèm `direction`), `ComicVersion`, và danh sách `Panel[]`:
   - `PANEL_COUNT_OUT_OF_RANGE` (`ERROR` nếu `< 4` hoặc `> 20`; `WARNING` nếu lệch quá xa khuyến nghị).
   - `NARRATION_TOO_LONG` (`WARNING` khi `narration.length > 95`; `ERROR` khi `> 135` ký tự — khớp chuẩn dàn chữ của `StoryboardPage.tsx` và `text-layout.util.ts`).
   - `DIALOGUE_OVERLOAD` (`WARNING` khi 1 khung có `> 2` bóng thoại hoặc 1 câu thoại `> 90` ký tự; `ERROR` khi tổng chữ thoại trong 1 khung `> 160` ký tự).
   - `DIRECTION_DIALOGUE_MISMATCH` (`WARNING` nếu hướng `SYMBOLIC_ABSTRACT` / `SINGLE_OBJECT_TIMELINE` nhồi bóng thoại nhân vật thay vì dùng `narration` khoảng trắng).
   - `INVALID_SLOT_VALUE` (`WARNING` nếu `panel.cameraAngle` không nằm trong `getDirection(comic.direction).slotOptions`).
   - `MONOTONOUS_SHOT_SEQUENCE` (`WARNING` khi `>= 3` khung liên tiếp dùng cùng một `cameraAngle` / vị trí đặt chữ).
   - `MISSING_VISUAL_DESCRIPTION` (`ERROR` khi cả `sceneDescription` và `imagePrompt` đều rỗng hoặc `< 20` ký tự).
   - `WEAK_OPENING_OR_CLOSING` (`WARNING` nếu khung 1 và khung cuối đều hoàn toàn không có chữ dẫn/thoại để mở và chốt cảm xúc).
   - `MISSING_CHARACTER_ANCHOR` (`WARNING` khi `direction === "CHARACTER_COMIC"` nhưng toàn bộ các khung không liên kết nhân vật hoặc mô tả nhân vật quá sơ sài).

2. **Tầng 2 — LLM Narrative Critique (`storyboard-lint.prompt.ts` — chạy khi `mode === "full"`):**
   - Đánh giá sâu 4 trục nội dung mà Rule cứng không thấy được: *Mạch chuyển cảnh (Narrative Flow)*, *Độ leo thang cảm xúc (Emotional Arc)*, *Độ sắc của Hook Slide 1*, và *Dư âm câu chốt Slide cuối*.
   - Gộp kết quả Tầng 1 + Tầng 2 (khử trùng theo `panelNumber + code`), tính `overallScore` (`0–100`) và cờ **`passed = overallScore >= 75 && errorCount === 0`**.
   - Lưu báo cáo mới nhất vào `ComicVersion.metadata.lintReport`.

#### C. Self-Correction Auto-Fix (`POST /api/v1/comics/:id/versions/:versionId/auto-fix`)
- **Giới hạn vòng lặp cứng:** Đọc `autoFixCount` trong `ComicVersion.metadata`. Nếu `autoFixCount >= 2` → trả lỗi `400 MAX_AUTO_FIX_ROUNDS_REACHED` (`retryable: false`) để buộc dừng vòng lặp tự sửa.
- **Bảo vệ tranh đã vẽ:** Kiểm tra xem `ComicVersion` đã có asset `PANEL_IMAGE` nào chưa:
  - Nếu **đã có ảnh** (hoặc `body.scope === "text_only"`): chỉ cho phép LLM rút gọn/chuốt lại `narration` & `dialogue`, **giữ nguyên 100% mô tả hình ảnh** để không làm hỏng tranh đã vẽ.
  - Nếu **chưa có ảnh** (`scope: "full"`): cho phép LLM sửa cả lời thoại, `cameraAngle` (theo đúng `slotOptions` của Direction) và `sceneDescription` / `imagePrompt` cho các khung bị đánh dấu `ERROR` / `WARNING`.
- Sau khi cập nhật các panel bị lỗi, tự động chạy lại Rule Engine (`0ms`), tăng `autoFixCount + 1`, lưu `lintReport` mới và trả về `{ previousScore, newScore, passed, autoFixCount, remainingRounds, fixedPanelNumbers, lintReport }`.

#### D. API & Frontend UI
- `POST /api/v1/comics/:id/versions/:versionId/lint` (`{ mode?: "rules" | "full" }`)
- `POST /api/v1/comics/:id/versions/:versionId/auto-fix` (`{ scope?: "auto" | "text_only" | "full" }`)
- **UI (`apps/web/src/features/comics/components/StoryboardQualityBar.tsx` gắn vào `StoryboardPage.tsx`):**
  - Dải kiểm định kiến trúc đặt ngay trên danh sách khung tranh: hiển thị điểm `88/100 · ĐẠT CHUẨN` (hoặc `64/100 · CẦN CHỈNH SỬA`), số `ERROR` / `WARNING`, bộ đếm `Auto-Fix: 0/2`.
  - 3 nút thuần chữ: **`Kiểm định nhanh (0ms)`**, **`Kiểm định sâu AI`**, và **`Tự sửa lỗi AI`** (chỉ hiện khi có lỗi & `autoFixCount < 2`).
  - Danh sách lỗi rút gọn bên dưới: bấm vào dòng lỗi `[Khung #4 · NARRATION_TOO_LONG]` tự cuộn mượt tới đúng thẻ Khung #4.

---

### Trụ cột 4: Smart Platform Caption Generator (`social-caption.prompt.ts`)

#### A. Thiết kế Prompt Chuyên biệt 3 Nền tảng (`apps/api/src/modules/ai/prompts/social-caption.prompt.ts`)
Đầu vào kết hợp: `Comic.title`, `Comic.direction`, `Story.summary` / `openingHook`, nội dung chữ của các `Panel` trong `ComicVersion`, và thông tin **`BrandKit`** (nếu có: `name`, `toneOfVoice`, `targetAudience`, `hashtagBank`, `watermarkText`):
- **`FACEBOOK`:**
  - `hook`: 1–2 dòng đầu cực cuốn trước nút *"Xem thêm"*.
  - `body`: 2–4 câu dẫn cảm xúc, giữ bí mật cú chốt slide cuối để kéo lượt vuốt xem hết bộ ảnh.
  - `cta`: 1 câu hỏi mở gợi đồng cảm để kéo bình luận tự nhiên.
  - `hashtags`: 3–5 hashtag gọn (`BrandKit.hashtagBank` + tag chủ đề).
- **`INSTAGRAM`:**
  - Nhịp xuống dòng thoáng chuẩn Carousel, cảm xúc tinh tế, `cta` nhắc **Lưu bài (Save) / Gửi cho một người**, kèm **8–12 hashtag** ngách.
- **`TIKTOK` (Photo Mode):**
  - `hook` + `body` gói gọn trong **1–2 dòng cực ngắn**, đánh trúng tâm lý lướt nhanh + **5–7 hashtag** xu hướng (`#tiktokcomic`, `#truyentranh`...).
- Có sẵn hàm `FallbackLlmProvider.generateSocialCaption(...)` và `GET /api/v1/comics/:id/caption-prompt` (Copy Prompt sang ChatGPT/Gemini Web miễn phí).

#### B. API & Frontend UI
- `POST /api/v1/comics/:id/captions` (đặt trong `PublishController` cho đồng nhất với `GET /comics/:id/publish-package` và `POST /comics/:id/social-publish`):
  - Body: `{ platform: "FACEBOOK" | "INSTAGRAM" | "TIKTOK", versionId?: string, brandKitId?: string, customNote?: string }`
  - Response: `{ platform, brandKitName, hook, body, cta, hashtags: string[], fullCaption: string, telemetry }`
- `GET /api/v1/comics/:id/caption-prompt?platform=FACEBOOK&versionId=...&brandKitId=...`
- **Tích hợp vào `PublishPackageService`:** Khi gọi `getPublishPackage`, nếu hệ thống có `BrandKit` mặc định, tự động trộn `BrandKit.hashtagBank` và chữ ký `watermarkText` vào gói caption mặc định.
- **UI trong `PublishPage.tsx` (`apps/web/src/features/comics/pages/workspace/PublishPage.tsx`):**
  - Ngay phía trên ô `textarea` của `captionDraft`, thêm thanh điều khiển gọn: chọn nền tảng (`FACEBOOK` | `INSTAGRAM` | `TIKTOK`), chọn `Brand Kit`, nút **`Sinh Caption AI`** và nút **`Copy Prompt`**. Kết quả điền trực tiếp vào `captionDraft` để dùng ngay cho cả `Tải ZIP` lẫn `ComicAutoPublishPanel`.

---

### Trụ cột 5: Brand Kit v1 — Hồ sơ Kênh & Ngữ cảnh cho Agent (`BrandKit`)

#### A. Database Schema (`apps/api/prisma/schema.prisma`)
Sử dụng quan hệ tùy chọn với `onDelete: SetNull` để an toàn tuyệt đối khi người dùng xóa ArtStyle hoặc gỡ tài khoản MXH:

```prisma
model BrandKit {
  id                        String   @id @default(uuid()) @db.Uuid
  ownerId                   String   @default("default") @db.VarChar(100)
  name                      String   @db.VarChar(120)     // VD: Pengu Truyện Tranh
  tagline                   String?  @db.VarChar(250)
  toneOfVoice               String   @default("Ấm áp, đồng cảm, đời thường, sâu sắc nhưng không giáo điều") @db.Text
  targetAudience            String?  @db.VarChar(250)     // VD: Người trẻ 18–30 tuổi tại Việt Nam
  defaultDirection          String   @default("SYMBOLIC_ABSTRACT") @db.VarChar(40)
  defaultArtStyleId         String?  @db.Uuid
  defaultPanelCount         Int      @default(8)
  watermarkText             String?  @db.VarChar(80)      // VD: @pengu.truyentranh
  hashtagBank               Json     @default("[]")       // ["#pengutruyentranh", "#tamsu", "#chualanh"]
  defaultFacebookAccountId  String?  @db.Uuid
  defaultInstagramAccountId String?  @db.Uuid
  postingNotes              String?  @db.Text             // Quy tắc riêng cho Agent (VD: tránh chủ đề chính trị, ưu tiên truyện gia đình/tình yêu)
  isDefault                 Boolean  @default(false)
  createdAt                 DateTime @default(now())
  updatedAt                 DateTime @updatedAt

  defaultArtStyle         ArtStyle?      @relation(fields: [defaultArtStyleId], references: [id], onDelete: SetNull)
  defaultFacebookAccount  SocialAccount? @relation("BrandKitFacebook", fields: [defaultFacebookAccountId], references: [id], onDelete: SetNull)
  defaultInstagramAccount SocialAccount? @relation("BrandKitInstagram", fields: [defaultInstagramAccountId], references: [id], onDelete: SetNull)

  @@index([ownerId, isDefault])
  @@map("brand_kits")
}
```
*(Đồng thời thêm trường quan hệ ngược `brandKits BrandKit[]` vào model `ArtStyle` và `facebookBrandKits` / `instagramBrandKits` vào model `SocialAccount`.)*

#### B. API & Frontend UI
- Module mới `apps/api/src/modules/brand-kits/`:
  - `GET /api/v1/brand-kits` (kèm thông tin tóm tắt ArtStyle & SocialAccount liên kết)
  - `GET /api/v1/brand-kits/default` (trả Brand Kit mặc định — nếu chưa tạo bản ghi nào trong DB sẽ trả về một **Virtual Default BrandKit** an toàn để Agent không bao giờ bị lỗi `null`!)
  - `POST /api/v1/brand-kits`
  - `PATCH /api/v1/brand-kits/:id` (khi đặt `isDefault: true`, tự bỏ cờ `isDefault` của các kit khác cùng `ownerId` trong 1 transaction)
  - `DELETE /api/v1/brand-kits/:id`
- **UI (`apps/web/src/features/settings/components/BrandKitsPanel.tsx`):**
  - Thêm Tab **`05 Brand Kit`** trong `SettingsPage.tsx` (`/settings?tab=brand-kit`).
  - Cho phép tạo nhiều hồ sơ kênh, đặt 1 hồ sơ làm `MẶC ĐỊNH`, chọn `Direction mặc định` → tự lọc danh sách `ArtStyle mặc định` tương thích, gắn sẵn `Facebook Page` & `Instagram Business` mặc định, nhập `Kho Hashtag` và `Quy tắc biên tập cho Agent (postingNotes)`.

---

## 3. Chuẩn hóa Hợp đồng Đầu ra cho Agent `tool_call` (Agent-Ready Envelope)

Để ở Sprint kế tiếp Agent Harness có thể gọi trực tiếp các service nội bộ mà không phải đoán lỗi, tất cả các hàm/endpoint mới trong 5 trụ cột này đều tuân thủ chuẩn lỗi & kết quả rõ ràng:

- Khi thành công: trả dữ liệu có cấu trúc phẳng, tường minh (`passed: boolean`, `overallScore: number`, `remainingBudgetUsd: number`, `_idempotentReplay?: boolean`).
- Khi bị chặn bởi Guardrail / Linter / Idempotency: trả mã lỗi định danh rõ để Agent biết **nên thử lại hay phải dừng**:
  - `AI_BUDGET_EXCEEDED` (`retryable: false` → Agent dừng pipeline và báo người dùng).
  - `IDEMPOTENCY_IN_PROGRESS` (`retryable: true` → Agent chờ poll kết quả thay vì tạo mới).
  - `IDEMPOTENCY_PAYLOAD_MISMATCH` (`retryable: false`).
  - `MAX_AUTO_FIX_ROUNDS_REACHED` (`retryable: false` → Agent chuyển trạng thái Comic sang `NEEDS_REVIEW` cho người duyệt).
  - `DUPLICATE_SOCIAL_PUBLISH` (`retryable: false`).

---

## 4. Biến Môi trường Bổ sung (`apps/api/.env.example`)

Tất cả đều có giá trị mặc định an toàn (không bắt buộc cấu hình mới chạy được):

```env
# --- AI Cost & Budget Guardrail ---
# Ngân sách tối đa mỗi ngày cho các model tính phí (khớp $2/ngày của FIT-AI)
AI_DAILY_BUDGET_USD=2.00
# Giờ UTC khôi phục hạn mức ngày (0 = 07:00 sáng giờ Việt Nam GMT+7)
AI_BUDGET_RESET_HOUR_UTC=0
# Giới hạn số ảnh sinh qua API tối đa mỗi ngày
AI_DAILY_MAX_IMAGES=80
# Giới hạn tối đa số lệnh gọi AI trong cùng 1 workflow/agent run (chống lặp vô hạn)
AI_MAX_CALLS_PER_RUN=25
```

---

## 5. Lộ trình Triển khai 4 Phase & Kiểm thử

| Phase | Hạng mục triển khai | Các file tạo mới / cập nhật chính | Unit Tests (`apps/api/test/unit/`) |
| :--- | :--- | :--- | :--- |
| **Phase 1: Database Migration & Safety Rail (Cost Guard + Idempotency)** | 1 migration gộp sạch (`ai_usage_audits`, `idempotency_records`, `brand_kits`, `comic_versions.metadata`); xây `AiExecutionContext`, `AiUsageGuardService` (móc vào `AiService` & `ImageGenerationService`), `IdempotencyService` (gắn vào 5 endpoint + chặn trùng `SocialPublishService`), và `AiUsageMeterPanel.tsx` | `schema.prisma`, `ai-execution-context.ts`, `ai-usage-guard.service.ts`, `idempotency.service.ts`, `AiUsageMeterPanel.tsx` | `ai-usage-guard.spec.ts` (test tính USD, mốc 07:00 GMT+7, chặn khi vượt `$2` hoặc `>25` calls/run) & `idempotency.spec.ts` (test replay `COMPLETED`, chặn `P2002` song song, thu hồi stale lock `>120s`) |
| **Phase 2: Storyboard Linter & Self-Correction Loop** | Xây `storyboard-rules.util.ts` (9 rule 0ms bám sát `DirectionRegistry`), `storyboard-lint.prompt.ts`, `StoryboardLinterService` (`lint` + `auto-fix` tối đa 2 vòng + bảo vệ `text_only` khi đã có ảnh), và `StoryboardQualityBar.tsx` trong `StoryboardPage.tsx` | `storyboard-rules.util.ts`, `storyboard-lint.prompt.ts`, `storyboard-linter.service.ts`, `StoryboardQualityBar.tsx`, `StoryboardPage.tsx` | `storyboard-linter.spec.ts` (test phát hiện thoại `>95`/`>135` ký tự, lệch `slotOptions`, lặp 3 góc máy, chặn vòng auto-fix thứ 3, chế độ `text_only`) |
| **Phase 3: Brand Kit v1 & Smart Platform Caption** | Xây module `BrandKitsModule` (CRUD + Virtual Default), `BrandKitsPanel.tsx` ở Tab `05` của `SettingsPage.tsx`; xây `social-caption.prompt.ts` (FB / IG / TikTok + Fallback + Copy Prompt), nối `BrandKit` vào `PublishPackageService` và thêm thanh `Sinh Caption AI` vào `PublishPage.tsx` | `brand-kits.service.ts`, `brand-kits.controller.ts`, `BrandKitsPanel.tsx`, `social-caption.prompt.ts`, `publish-package.service.ts`, `PublishPage.tsx` | `brand-kit-and-caption.spec.ts` (test Virtual Default, độc quyền `isDefault`, format caption riêng cho FB/IG/TikTok có nhúng Hashtag Bank & Watermark) |
| **Phase 4: Tổng kiểm tra & Nghiệm thu Pre-Agent** | Cập nhật `apps/api/.env.example`, chạy `prisma migrate deploy`, chạy toàn bộ suite `vitest` + `pnpm typecheck:api` + `pnpm typecheck:web`, chia commit nguyên tử sạch sẽ | `.env.example`, toàn bộ test suite | 100% unit tests pass, `API_EXIT=0`, `WEB_EXIT=0` |

---

## 6. Tiêu chí Nghiệm thu Cuối cùng (Definition of Done)

- [ ] **Chống đốt tiền tuyệt đối:** Mọi cuộc gọi LLM & Image đều xuất hiện trong `ai_usage_audits` và trên biểu đồ `/settings?tab=ai`; vượt trần ngày hoặc vượt `25` lệnh/run bị ngắt ngay với mã `AI_BUDGET_EXCEEDED`.
- [ ] **Chống tạo/đăng trùng tuyệt đối:** Gửi 2 request liên tiếp cùng `Idempotency-Key` vào tạo Comic, tạo Version, Sinh ảnh, Render hoặc Đăng MXH chỉ thực thi đúng 1 lần; gửi đăng MXH trùng `(comicVersionId, accountId)` bị chặn an toàn.
- [ ] **Kiểm định kịch bản chuẩn xác:** Rule Engine `0ms` bắt đúng lỗi thoại dài, thiếu mô tả tranh, sai slot của từng `StoryDirection`; `Auto-Fix` sửa đúng panel lỗi và tự khóa sau tối đa 2 vòng.
- [ ] **Khép kín bước Xuất bản & Ngữ cảnh Kênh:** Tạo được `Brand Kit` mặc định tại `/settings?tab=brand-kit`; tại trang Xuất bản của Comic bấm `Sinh Caption AI` tạo ra đúng văn phong riêng cho Facebook, Instagram và TikTok.
- [ ] **Giao diện nhất quán:** Thuần chữ sắc nét theo chuẩn **Darkroom & Archival Print** (`0px` radius, không icon/emoji trang trí), hoạt động mượt trên cả chế độ sáng (Paper) và tối (Darkroom).
