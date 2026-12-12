# Hướng Dẫn Đọc Code Theo Luồng Chính (Code Reading Guide)

[← Quay lại Overview](./README.md) | [← Quay lại Trang chủ Wiki](../README.md)

> **Mục đích:** Giúp bạn đọc và nắm vững toàn bộ luồng chạy thực tế của **StoryCanvas AI** (Sprints 1–6) trước khi bắt tay vào nâng cấp Phase 2 (Sprints 7–9). Tài liệu đi theo đúng thứ tự vòng đời của một câu chuyện, chỉ rõ **file cần mở → hàm cần đọc → Input / Output → tác động vào DB/Queue** và **điểm móc nối cho Phase 2**.

---

## Bản Đồ Đọc Code Nhanh

```mermaid
flowchart LR
    S0["Chặng 0<br/>Bootstrap, DB & Queues"] --> S1["Chặng 1<br/>Discovery & Scoring"]
    S1 --> S2["Chặng 2<br/>Story & Adaptation"]
    S2 --> S3["Chặng 3<br/>Comic & Storyboard"]
    S3 --> S4["Chặng 4<br/>Image Generation"]
    S4 --> S5["Chặng 5<br/>SVG + Sharp Render"]
    S5 --> S6["Chặng 6<br/>Workflows & Frontend"]
```

---

## Chặng 0: Khung Ứng Dụng, Database & Hàng Đợi (Đọc đầu tiên)

| Thứ tự | File | Hàm / Thành phần cần đọc | Vai trò & Input / Output |
| :---: | :--- | :--- | :--- |
| 1 | `apps/api/prisma/schema.prisma` | Toàn bộ 10 `model` & 6 `enum` | Nắm quan hệ cốt lõi: `Story` → `Character` / `CharacterReference` → `Comic` → `ComicVersion` → `Panel` → `Asset`, cùng `WorkflowRun` & `GenerationJob`. |
| 2 | `apps/api/src/schemas/index.ts` & `apps/web/src/features/*/types.ts` | Các file `*.dto.ts` export ra | Zod Schema validation (API) & domain TypeScript interfaces (Web); cross-feature DTOs nằm trong `apps/web/src/shared/types/`. |
| 3 | `apps/api/src/app.module.ts` | `AppModule` | Bản đồ toàn bộ NestJS modules: `PrismaModule`, `AiModule`, `ImagesModule`, `QueueModule`, `HealthModule`, `StoriesModule`, `ComicsModule`, `WorkflowsModule`, `DiscoveryModule`. |
| 4 | `apps/api/src/queue/queue.module.ts` | `QueueModule` | Đăng ký kết nối Redis và 4 BullMQ queues: `story-scoring`, `story-adaptation`, `comic-generation`, `image-generation`. |

---

## Chặng 1: Luồng Thu Thập & Chấm Điểm Truyện (Discovery & Content Intelligence)

**Mục tiêu luồng:** Lấy bài từ RSS/URL → khử trùng lặp → lưu thành `Story` (candidate) → chấm điểm bằng AI → người dùng duyệt (`APPROVED` / `REJECTED`).

### 1.1. Controller & Service (`apps/api/src/modules/discovery/`)

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `discovery.controller.ts` | `collectFromRss(body)` (`POST /discovery/collect/rss`) | `body: Record<string, unknown>` (`feedUrl`, `sourceName?`, `limit?`, `language`, `autoScore`) | `{ collectedCount, skippedDuplicates, items: Story[] }` | Gọi `DiscoveryService.collectFromRss`. |
| `discovery.controller.ts` | `collectFromUrls(body)` (`POST /discovery/collect/urls`) | `body: Record<string, unknown>` (`urls[]`, `sourceName?`, `language`, `autoScore`) | `{ collectedCount, skippedDuplicates, items: Story[] }` | Gọi `DiscoveryService.collectFromUrls`. |
| `discovery.controller.ts` | `listCandidates(minScore?, decision?, search?)` (`GET /discovery/candidates`) | Query params lọc theo điểm tối thiểu, trạng thái duyệt, từ khóa | `Story[]` (đã lọc & sắp xếp theo `overallScore` giảm dần) | Đọc `metadata.discovery` của bảng `stories`. |
| `discovery.controller.ts` | `triggerScore(id)` (`POST /discovery/candidates/:id/score`) | `id: string` (UUID) | `202 Accepted` `{ storyId, status: "QUEUED" }` | Đẩy job vào queue `story-scoring`. |
| `discovery.controller.ts` | `decideCandidate(id, body)` (`POST /discovery/candidates/:id/decision`) | `id: string`, `body: { decision: "APPROVED" \| "REJECTED", autoAdapt?: boolean }` | `Story` (đã cập nhật) | Nếu `REJECTED` → `status = ARCHIVED`. Nếu `APPROVED` + `autoAdapt = true` → đẩy job sang `story-adaptation`. |
| `discovery.service.ts` | `ingestNormalizedCandidates(items, autoScore)` *(private)* | `items[]` đã chuẩn hóa từ RSS/HTML, `autoScore: boolean` | `{ collectedCount, skippedDuplicates, items }` | Tính `contentHash` để chống trùng URL/nội dung, tạo bản ghi `Story`, gọi `scoringQueue.enqueue()` nếu `autoScore = true`. |

### 1.2. Queue & Worker Chấm Điểm (`apps/api/src/queue/`)

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `story-scoring-queue.service.ts` | `enqueue(storyId, provider = "auto")` | `storyId: string`, `provider?: RequestedLlmProvider` | BullMQ `Job` (`score-story`) | Retry 3 lần, exponential backoff `2000ms`. |
| `story-scoring.processor.ts` | `process(job)` | `Job<ScoreStoryJobPayload>` (`{ storyId, provider }`) | `{ storyId, score, telemetry }` | Cập nhật `metadata.discovery.scoringStatus`: `RUNNING` → gọi `AiService.scoreStory()` → lưu `score` & `llmTelemetry`, chuyển sang `COMPLETED` (hoặc `FAILED`). |

---

## Chặng 2: Luồng Tạo Story & Chuyển Thể Kịch Bản (Story Adaptation)

**Mục tiêu luồng:** Từ truyện thô (`originalText`) → phân tích thành `summary`, `coreConflict`, `ending`, `openingHook`, `emotionalBeats` và trích xuất danh sách `Character` → người dùng duyệt (`StoryStatus = READY`).

### 2.1. Controller & Service (`apps/api/src/modules/stories/`)

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `stories.controller.ts` / `stories.service.ts` | `create(dto)` (`POST /stories`) | `CreateStoryInputDto` (`title`, `originalText`, `sourceUrl?`, `sourceTitle?`, `language?`) | `Story` (`status: "DRAFT"`) | Tạo bản ghi mới trong bảng `stories`. |
| `stories.service.ts` | `getAdaptationPrompt(id, dto)` (`GET /stories/:id/adaptation-prompt`) | `id: string`, `dto: AdaptStoryInputDto` (`tone?`, `targetPanelCount?`) | `{ storyId, prompt: string }` | Dùng cho Google Pro / ChatGPT Bridge thủ công (gọi `AiService.buildManualBridgePrompt`). |
| `stories.service.ts` | `requestAdaptation(id, dto)` (`POST /stories/:id/adapt`) | `id: string`, `dto: AdaptStoryInputDto` (`provider?`, `tone?`, `targetPanelCount?`) | `202 Accepted` `{ storyId, status: "QUEUED" }` | Ghi `metadata.adaptation.adaptationStatus = "QUEUED"` và đẩy job vào `story-adaptation`. |
| `stories.service.ts` | `updateAdaptation(id, rawBody)` (`PATCH /stories/:id/adaptation`) | `id: string`, `rawBody` (validate bằng `UpdateStoryAdaptationSchema`) | `Story` (kèm `characters`, `comics`) | Transaction: cập nhật `summary/coreConflict/ending/metadata.adaptation`, xóa và tạo lại danh sách `Character`. |
| `stories.service.ts` | `approveAdaptation(id)` (`POST /stories/:id/approve`) | `id: string` | `Story` (`status: "READY"`, kèm `characters`) | Kiểm tra đã có `summary`, `coreConflict`, `ending` trước khi cho phép chuyển `READY`. |

### 2.2. Queue & Worker Chuyển Thể (`apps/api/src/queue/`)

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `story-adaptation-queue.service.ts` | `enqueue(payload)` | `AdaptStoryJobPayload` (`{ storyId, provider, tone?, targetPanelCount }`) | BullMQ `Job` (`adapt-story`) | Đưa job vào queue `story-adaptation`. |
| `story-adaptation.processor.ts` | `process(job)` | `Job<AdaptStoryJobPayload>` | `{ storyId, telemetry }` | Set `adaptationStatus = "RUNNING"` → gọi `AiService.adaptStory()` → lưu lịch sử vào `adaptationHistory` (giữ tối đa 5 bản) → Transaction cập nhật `Story` + tạo lại `Character` → set `COMPLETED`. |

---

## Chặng 3: Luồng Tạo Comic & Sinh Storyboard (Chia Panels)

**Mục tiêu luồng:** Từ một `Story` và `ArtStyle` → tạo `Comic` + `WorkflowRun` → gọi LLM chia thành `10–20` khung tranh (`Panel`) + gán nhân vật (`PanelCharacter`) vào một `ComicVersion` mới.

### 3.1. Controller & Service (`apps/api/src/modules/comics/`)

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `comics.controller.ts` / `comics.service.ts` | `findArtStyles()` (`GET /art-styles`) | Không | `ArtStyle[]` | Gọi `prisma.ensureDefaultArtStyle()` rồi trả danh sách style đang active. |
| `comics.controller.ts` / `comics.service.ts` | `findLibrary(query)` (`GET /comics/library`) | `page`, `pageSize`, `q`, `status`, `stage`, `artStyleId`, `createdFrom`, `createdTo`, `sort` | `{ items, pagination, stageCounts }` | Lọc và phân trang Comic ở database; trả card summary gọn nhẹ, lọc ngày tạo theo khoảng ISO và số lượng theo giai đoạn sản phẩm. |
| `comics.service.ts` | `create(dto)` (`POST /comics`) | `CreateComicInputDto` (`storyId`, `artStyleId?`, `title?`, `targetPanelCount?`, `provider?`) | `202 Accepted` `{ comicId, workflowId, status: "QUEUED" }` | Transaction tạo `Comic` (`QUEUED`) + `WorkflowRun` (`PENDING`), rồi gọi `comicQueueService.enqueue()`. |
| `comics.service.ts` | `createNewVersion(comicId, dto)` (`POST /comics/:id/versions`) | `comicId: string`, `CreateComicVersionInputDto` (`targetPanelCount?`, `provider?`) | `202 Accepted` `{ comicId, workflowId, status: "QUEUED" }` | Tạo `WorkflowRun` mới để sinh `ComicVersion` tiếp theo (`v2`, `v3`...) không ghi đè bản cũ. |
| `comics.service.ts` | `updateVersionPanels(comicId, versionId, rawBody)` (`PUT /comics/:id/versions/:versionId/panels`) | `comicId`, `versionId`, `rawBody` (validate bằng `UpdateStoryboardPanelsSchema`) | `Comic` chi tiết (`findOne`) | Transaction: xóa panels cũ của version đó, chuẩn hóa lại `panelNumber` (1..N), tạo lại `Panel` và liên kết `PanelCharacter`. |
| `comics.service.ts` | `approveStoryboardVersion(comicId, versionId)` (`POST /comics/:id/versions/:versionId/approve`) | `comicId`, `versionId` | `Comic` chi tiết (`findOne`) | Chuyển toàn bộ `Panel.status` của version sang `APPROVED` (Human Checkpoint #3). |
| `comics.service.ts` | `approveComic(comicId)` (`POST /comics/:id/approve`) | `comicId` | `Comic` chi tiết (`findOne`) | Chuyển `Comic.status = "APPROVED"` (Human Checkpoint #5). |

### 3.2. Queue, Worker & Lớp LLM Chung

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `apps/api/src/queue/comic-queue.service.ts` | `enqueue(comicId, workflowId, targetPanelCount = 12, provider = "auto")` | `comicId`, `workflowId`, `targetPanelCount`, `provider` | BullMQ `Job` (`create-comic`) | Đưa job vào queue `comic-generation`. |
| `apps/api/src/queue/comic-generation.processor.ts` | `process(job)` | `Job<CreateComicJobPayload>` | `{ comicId, workflowId, comicVersionId, versionNumber, panelsGenerated, telemetry, completedStep }` | Set `WorkflowRun = RUNNING`, `Comic = GENERATING` → gọi `AiService.generateStoryboard()` → Transaction tạo `ComicVersion` (`1080×1350`) + `Panel[]` + `PanelCharacter[]` → set `WorkflowRun = COMPLETED`, `Comic = NEEDS_REVIEW`. |
| `apps/api/src/modules/ai/ai.service.ts` | `resolveProvider(requested = "auto")` | `"auto" \| "gemini" \| "openai" \| "fallback"` | `LlmProvider` | Chọn theo thứ tự ưu tiên: request → `process.env.LLM_PROVIDER` → `gemini` → `openai` → `fallback`. |
| `apps/api/src/modules/ai/ai.service.ts` | `adaptStory()` / `generateStoryboard()` / `scoreStory()` | Prompt input tương ứng + `requestedProvider` | `LlmAdaptationOutput` / `LlmStoryboardOutput` / `LlmScoringOutput` (`{ result, telemetry }`) | Nếu provider chính lỗi, tự động rơi về `FallbackLlmProvider` để không làm sập pipeline. |

---

## Chặng 4: Luồng Vẽ Ảnh Nhân Vật & Từng Panel (Image Generation)

> **Trọng tâm cho Sprint 8 & 9:** `PlaywrightGoogleProImageProvider` (Sprint 8), `CloudflareImageProvider` và `CostGuardService` (Sprint 9) đều sẽ tích hợp trực tiếp vào các file ở chặng này.

### 4.1. Controller & Queue (`apps/api/src/modules/images/` & `apps/api/src/queue/`)

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `images.controller.ts` | `generateCharacterSheet(id, body?)` (`POST /characters/:id/reference-sheet`) | `id: characterId`, `{ provider? }` | `202 Accepted` `{ characterId, status: "QUEUED" }` | Gọi `imageQueue.enqueueCharacterSheet()`. |
| `images.controller.ts` | `generateVersionImages(id, versionId, body?)` (`POST /comics/:id/versions/:versionId/generate-images`) | `id: comicId`, `versionId`, `{ provider? }` | `202 Accepted` `{ comicId, comicVersionId, queuedPanels, status: "QUEUED" }` | Lặp qua từng `Panel` của version và đẩy từng job vào `image-generation`. |
| `images.controller.ts` | `regeneratePanel(id, body?)` (`POST /panels/:id/regenerate`) | `id: panelId`, `{ promptOverride?, provider? }` | `202 Accepted` `{ panelId, status: "QUEUED" }` | Vẽ lại đúng 1 panel mà không ảnh hưởng các panel khác. |
| `images.controller.ts` | `selectPanelAsset(id, body)` (`POST /panels/:id/select-asset`) | `id: panelId`, `{ assetId }` | `{ panelId, selectedAssetId }` | Đặt `isSelected = false` cho các `PANEL_IMAGE` khác của panel, set `isSelected = true` cho `assetId`. |
| `images.controller.ts` | `getAssetContent(id, res)` / `downloadAsset(id, res)` | `id: assetId` | Binary PNG stream | Đọc file từ `StorageService.readFileBuffer()` trả về cho trình duyệt. |
| `image-queue.service.ts` | `enqueueCharacterSheet()` / `enqueuePanelImage()` | `characterId` hoặc `(panelId, { workflowRunId?, promptOverride?, provider? })` | BullMQ `Job` | Đưa payload dạng discriminated union (`type: "character-sheet" \| "panel-image"`) vào queue `image-generation`. |

### 4.2. Worker, Prompt Builder, Provider & Storage

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `apps/api/src/queue/image-generation.processor.ts` | `process(job)` | `Job<ImageJobPayload>` | Điều hướng sang `processCharacterSheet` hoặc `processPanelImage` | Tách 2 nhánh xử lý theo `job.data.type`. |
| `image-generation.processor.ts` | `processCharacterSheet(characterId, provider)` | `characterId`, `provider` | `{ characterReferenceId, storageKey }` | Build prompt → gọi `ImageGenerationService.generate()` (768×768) → lưu file `characters/{id}/sheet-{uuid}.png` → tạo `CharacterReference`. |
| `image-generation.processor.ts` | `processPanelImage(panelId, workflowRunId?, promptOverride?, provider)` | `panelId`, `workflowRunId?`, `promptOverride?`, `provider` | `{ panelId, assetId, jobId }` | Build prompt (hoặc dùng `promptOverride`) → tạo `GenerationJob` (`ACTIVE`, tính `attemptNumber`) → set `Panel = GENERATING` → gọi `ImageGenerationService.generate()` → lưu file → Transaction tạo `Asset` (`PANEL_IMAGE`, `isSelected: true`), cập nhật `GenerationJob` (`COMPLETED`, `estimatedCost`, `actualCost`), set `Panel = GENERATED`. |
| `prompt-builder.service.ts` | `buildCharacterSheetPrompt(params)` / `buildPanelPrompt(params)` | `character` hoặc `{ artStyle, panel, characters[] }` | `{ prompt: string, negativePrompt: string }` | Ghép phong cách vẽ, góc máy, mô tả cảnh, ngoại hình nhân vật và ép luật **"NO text, NO speech bubbles"**. |
| `image-generation.service.ts` | `resolveProvider(requested)` & `generate(request, requestedProvider)` | `GenerateImageRequest` (`prompt`, `negativePrompt?`, `width?`, `height?`, `referenceImageBuffers?`) | `GenerateImageResponse` (`buffer`, `mimeType`, `width`, `height`, `provider`, `modelName`, `estimatedCost`, `actualCost`, `providerRequestId`) | Chọn provider (`gemini` → `openai` → `fallback`). Nếu lỗi tự rơi về `FallbackSvgImageProvider`. |
| `storage.service.ts` | `saveImageBuffer(relativeKey, buffer, mimeType)` | Đường dẫn tương đối, `Buffer`, `mimeType` | `StoredFileResult` (`storageKey`, `mimeType`, `width`, `height`, `fileSize`, `checksum`) | Ghi file xuống `STORAGE_LOCAL_PATH` (mặc định `./storage`), đọc kích thước qua `sharp` và tính SHA-256 `checksum`. |

> **Ghi chú mở rộng Sprint 8:** Trong `image-provider.interface.ts`, `GenerateImageRequest` đã có sẵn field `referenceImageBuffers?: Buffer[]` để truyền ảnh nhân vật mẫu vào `PlaywrightGoogleProImageProvider`.

---

## Chặng 5: Luồng Ghép Chữ Tiếng Việt & Xuất Trang Comic PNG (`1080×1350`)

**Mục tiêu luồng:** Lấy ảnh `PANEL_IMAGE` đã chọn của từng panel → vẽ khung viền, hộp lời dẫn (`narration`) và bong bóng thoại (`dialogue`) bằng SVG → ghép lên nền `1080×1350` bằng `Sharp` → lưu `Asset` loại `COMIC_PAGE`.

| File | Hàm | Input | Output | Tác động chính |
| :--- | :--- | :--- | :--- | :--- |
| `images.controller.ts` | `renderComicVersion(id, versionId, body?)` (`POST /comics/:id/versions/:versionId/render`) | `id: comicId`, `versionId`, `{ layoutMode?: "CAROUSEL" \| "GRID" \| "VERTICAL" }` | `{ comicId, comicVersionId, layoutMode, totalPages, pages: Asset[] }` | Gọi `ComicRendererService.renderComicVersion()`. |
| `comic-renderer.service.ts` | `renderComicVersion(params)` | `{ comicId, versionId, layoutMode? }` | `{ comicId, comicVersionId, layoutMode, totalPages, pages }` | Mặc định `<= 4 panels` dùng `GRID` (4 panel/trang), nhiều hơn dùng `CAROUSEL` (1 panel/trang), `VERTICAL` (2 panel/trang). Ghép từng trang `1080×1350` + footer số trang → lưu tại `exports/{comicId}/v{ver}/page-{n}-{uuid}.png` → tạo bản ghi `Asset` (`COMIC_PAGE`). |
| `comic-renderer.service.ts` | `renderSinglePanelSlot(params)` *(private)* | `{ slotWidth, slotHeight, panel }` | `Promise<Buffer>` (PNG của 1 khung tranh đã có chữ) | Lấy ảnh `isSelected` (hoặc tạo nền trống nếu chưa có ảnh), resize `fit: "contain"`, chồng lớp SVG overlay lên trên. |
| `comic-renderer.service.ts` | `buildPanelOverlaySvg(params)` *(private)* | `{ slotWidth, slotHeight, narration?, dialogue[] }` | `Buffer` (chuỗi XML SVG) | Dùng `wrapVietnameseText()` & `escapeXml()` để vẽ khung viền tay, hộp narration trên cùng và tối đa 3 bóng thoại ellipse có đuôi chỉ vào tâm khung. |

> **Ghi chú mở rộng Sprint 7:** `PublishPackage` (`SC-703`) sẽ đọc các `Asset` loại `COMIC_PAGE` sinh ra từ hàm `renderComicVersion()` này để kiểm tra chuẩn kích thước `1080×1350` và đóng gói trả về cho n8n.

---

## Chặng 6: Theo Dõi Workflow & Giao Diện Frontend

| File | Hàm / Thành phần | Input | Output | Vai trò |
| :--- | :--- | :--- | :--- | :--- |
| `apps/api/src/modules/workflows/workflows.controller.ts` | `findOne(id)` (`GET /workflows/:id`) | `id: workflowId` (UUID) | `WorkflowRun` (kèm `comic` và danh sách `jobs`) | Endpoint để Frontend polling tiến độ chạy nền. *(Sprint 9 sẽ bổ sung timeline sự kiện tại đây).* |
| `apps/web/src/shared/api/client.ts` | `request<T>(path, init?)` & HTTP transport | Endpoint path + payload DTO | Typed JSON Response | API theo domain nằm trong `apps/web/src/features/<domain>/api/`; `apps/web/src/lib/api.ts` hiện là compatibility facade cho các call site cũ. |
| `apps/web/src/features/dashboard/pages/DashboardPage.tsx` | Dashboard Component | State người dùng thao tác | UI Studio 5 Human Checkpoints | Đọc route adapter `apps/web/src/app/dashboard/page.tsx` rồi theo vào feature page để xem giao diện và polling trạng thái. |

---

## Gợi Ý Cách Đọc Hiệu Quả Trong 1–2 Giờ

1. **Đọc kiểu "theo dấu một request":** Mở `apps/web/src/features/comics/api/comics.api.ts` → tìm `createComic` → nhảy sang `comics.controller.ts` → `comics.service.ts` → `comic-queue.service.ts` → `comic-generation.processor.ts` → `ai.service.ts`.
2. **Xem payload mẫu trong Integration Tests:** Nếu cần thấy ngay dữ liệu vào/ra thực tế mà không phải tự dựng request, mở 4 file test này:
   - `apps/api/src/modules/discovery/discovery.integration.spec.ts`
   - `apps/api/src/modules/stories/stories.adaptation.integration.spec.ts`
   - `apps/api/src/modules/comics/storyboard.integration.spec.ts`
   - `apps/api/src/modules/images/comic-renderer.integration.spec.ts`
3. **Liên hệ thẳng tới Phase 2 ([UPGRADE_ROADMAP.md](../UPGRADE_ROADMAP.md)):**
   - **Sprint 7 (n8n Automation):** Cần nối Chặng 2 (`StoryAdaptationProcessor`) → Chặng 3 (`ComicGenerationProcessor`) → Chặng 4 (`ImageGenerationProcessor`) → Chặng 5 (`ComicRendererService`) thành chuỗi tự động không cần bấm tay.
   - **Sprint 8 (Playwright Google Pro):** Mở rộng `ImageProviderName` trong `image-provider.interface.ts` và đăng ký provider mới trong `ImageGenerationService`.
   - **Sprint 9 (Cost Guard & Timeline):** Chặn ngân sách trước khi gọi `ImageGenerationService.generate()` trong `ImageGenerationProcessor` dựa trên tổng `GenerationJob.actualCost`.
