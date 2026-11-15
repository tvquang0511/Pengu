# Lộ Trình Phát Triển Chi Tiết (Sprint-by-Sprint Roadmap) — StoryCanvas AI

Tài liệu này cụ thể hóa lộ trình triển khai **StoryCanvas AI** dựa trên định hướng kỹ thuật trong [StoryCanvas_AI_Project_Handoff.md](../StoryCanvas_AI_Project_Handoff.md). Lộ trình đi theo chiến lược **Engine First & Hybrid Automation**: xây dựng hoàn chỉnh bộ máy chuyển thể truyện thành comic có kiểm duyệt của con người (Sprint 1–5) trước khi tự động hóa khâu thu thập nội dung từ Internet (Sprint 6).

---

## Tổng quan các giai đoạn (Milestone Overview)

```mermaid
flowchart LR
    S1["Sprint 1 (35h)<br/>Foundation & Monorepo"]
    S2["Sprint 2 (30h)<br/>Story Adaptation Engine"]
    S3["Sprint 3 (34h)<br/>Storyboard Engine"]
    S4["Sprint 4 (42h)<br/>Character & Image Engine"]
    S5["Sprint 5 (36h)<br/>Comic Rendering Engine"]
    S6["Sprint 6 (38h)<br/>Content Intelligence"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6
```

| Sprint | Tên Giai Đoạn | Trọng Tâm Nghiệp Vụ | Ước Lượng | Đầu Ra Cốt Lõi (Deliverable) |
| :--- | :--- | :--- | :---: | :--- |
| **Sprint 1** | **Foundation & Infrastructure** | Dựng Monorepo, DB, Queue, CRUD cơ bản | ~35h | Web + API + Postgres + Redis chạy thông suốt, tạo được Story & Comic job |
| **Sprint 2** | **Story Adaptation Engine** | Chuyển câu chuyện thô thành kịch bản Comic | ~30h | LLM phân tích truyện, sinh cấu trúc kịch bản (Hook, Conflict, Ending) & UI duyệt |
| **Sprint 3** | **Storyboard Engine** | Chia kịch bản thành 4–6 panels chi tiết | ~34h | Tự động chia cảnh, gán nhân vật, góc máy, lời thoại & quản lý `ComicVersion` |
| **Sprint 4** | **Character & Image Engine** | Tạo nhân vật nhất quán & sinh ảnh từng panel | ~42h | Character Sheet, Prompt Builder, tích hợp Image API, Regen từng panel & Cost tracking |
| **Sprint 5** | **Comic Rendering Engine** | Ghép trang, vẽ khung & chèn chữ tiếng Việt | ~36h | Render bong bóng thoại/narration bằng SVG + Sharp, chỉnh sửa chữ trực tiếp, xuất PNG |
| **Sprint 6** | **Content Intelligence** | Tự động thu thập & chấm điểm truyện Internet | ~38h | Crawler/Collector, lọc trùng lặp, AI chấm điểm tiềm năng & hàng đợi duyệt truyện |

---

## Sprint 1: Foundation, Monorepo & Queue Infrastructure (~35 giờ)

**Mục tiêu Sprint 1:** Thiết lập nền tảng kỹ thuật vững chắc (Monorepo, Docker, Database Schema, Queue bất đồng bộ) và luồng tích hợp đầu-cuối (End-to-End skeleton) từ giao diện Next.js xuống NestJS Worker mà chưa gọi AI thật.

### 1. Hạng mục công việc & Ước lượng
| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Phụ thuộc | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **SC-001** | Environment Setup | P0 | 2h | - | Kiểm tra Node.js 24.x, pnpm 10.x, Docker Desktop, Git trên Windows 11. |
| **SC-002** | Monorepo Initialization | P0 | 3h | SC-001 | Cấu hình `pnpm-workspace.yaml`, root `package.json`, `.npmrc`, `.nvmrc`, cấu trúc thư mục chuẩn. |
| **SC-003** | Docker Infrastructure | P0 | 2h | SC-002 | Thiết lập `docker-compose.yml` với PostgreSQL 17 & Redis 7.4 kèm healthcheck và persistent volumes. |
| **SC-004** | Prisma 7 Setup & Migration | P0 | 4h | SC-003 | Định nghĩa toàn bộ schema (`Story`, `ArtStyle`, `Character`, `Comic`, `ComicVersion`, `Panel`, `Asset`, `WorkflowRun`, `GenerationJob`) và chạy migration đầu tiên. |
| **SC-005** | Shared Contracts (`@storycanvas/contracts`) | P0 | 2h | SC-002 | Tạo package chia sẻ Zod schemas, DTOs và enums trạng thái giữa Web và API. |
| **SC-006** | NestJS Backend Foundation | P0 | 3h | SC-004, SC-005 | Khởi tạo `@storycanvas/api` (port 4000), cấu hình `PrismaModule`, global validation, Swagger, `/api/v1/health`. |
| **SC-007** | Queue & Workflow Foundation | P1 | 3h | SC-006 | Tích hợp `@nestjs/bullmq`, tạo queue `comic-generation`, worker xử lý job mẫu có retry & exponential backoff. |
| **SC-008** | Story & Comic CRUD API | P0 | 4h | SC-006, SC-007 | Xây dựng endpoints tạo/đọc `Story`, `POST /api/v1/comics` (trả về `202 Accepted` + `workflowId`), và `GET /api/v1/workflows/:id`. |
| **SC-009** | Next.js Frontend Foundation | P0 | 3h | SC-005 | Khởi tạo `@storycanvas/web` (port 3000), thiết lập layout Dashboard, quản lý danh sách Story & Comic. |
| **SC-010** | Frontend–API Integration | P1 | 3h | SC-008, SC-009 | Kết nối form nhập câu chuyện, nút tạo Comic và polling/hiển thị trạng thái `WorkflowRun`. |
| **SC-011** | Integration Testing | P0 | 4h | SC-007, SC-010 | Viết integration test (Supertest) cho luồng tạo Story → tạo Comic → enqueue job → cập nhật trạng thái. |
| **SC-012** | Documentation & Sprint Review | P1 | 2h | SC-011 | Hoàn thiện `README.md`, hướng dẫn chạy local và nghiệm thu checklist Sprint 1. |

### 2. Tiêu chí nghiệm thu (Definition of Done)
- [ ] `docker compose ps` báo cả PostgreSQL và Redis đều `healthy`.
- [ ] `pnpm build:api` và `pnpm build:web` thành công không lỗi TypeScript.
- [ ] Gửi `POST /api/v1/comics` tạo bản ghi DB (`Comic`, `WorkflowRun`), đẩy job vào Redis và trả về HTTP `202`.

---

## Sprint 2: Story Adaptation Engine (~30 giờ)

**Mục tiêu Sprint 2:** Nhận câu chuyện văn bản do người dùng nhập, sử dụng LLM phân tích và chuyển thể thành kịch bản ngắn có cấu trúc (Structured Comic Script) phù hợp với nhịp điệu mạng xã hội, đồng thời cho phép người dùng chỉnh sửa/duyệt kịch bản.

### 1. Hạng mục công việc & Ước lượng
| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-201** | LLM Provider Abstraction | P0 | 4h | Thiết kế interface `LlmProvider` độc lập SDK (hỗ trợ Gemini / OpenAI), quản lý timeout, retry và structured output (JSON schema). |
| **SC-202** | Story Analysis & Adaptation Prompt | P0 | 5h | Xây dựng prompt phân tích câu chuyện gốc: trích xuất `summary`, `coreConflict`, `openingHook`, `ending`, danh sách nhân vật dự kiến và tóm tắt nhịp cảm xúc. |
| **SC-203** | Adaptation Worker Step | P0 | 5h | Tích hợp bước `STORY_ADAPTATION` vào `WorkflowRun`, lưu kết quả phân tích vào `Story` và metadata kịch bản, ghi log chi phí/token LLM. |
| **SC-204** | Story & Script Review API | P0 | 4h | API cập nhật/chỉnh sửa nội dung chuyển thể (`PATCH /api/v1/stories/:id/adaptation`) và đánh dấu `StoryStatus = READY`. |
| **SC-205** | Giao diện Duyệt & Sửa Kịch bản (FE) | P0 | 6h | Màn hình so sánh câu chuyện gốc (bên trái) và kịch bản chuyển thể/nhân vật trích xuất (bên phải), cho phép sửa trực tiếp hoặc yêu cầu AI viết lại. |
| **SC-206** | Prompt Versioning & Unit Tests | P1 | 6h | Lưu phiên bản prompt, kiểm thử với bộ 5 câu chuyện tiếng Việt mẫu (hài hước, cảm động, đời thường). |

### 2. Điểm kiểm duyệt của con người (Human Checkpoint #2)
- Người dùng xem bản tóm tắt, xung đột chính, câu mở đầu (hook) và kết truyện do AI trích xuất; có thể sửa tay trước khi bấm **"Duyệt kịch bản & Tạo Storyboard"**.

---

## Sprint 3: Storyboard Engine (~34 giờ)

**Mục tiêu Sprint 3:** Chuyển kịch bản đã duyệt thành **Storyboard từ 4–6 panels**, mỗi panel có đầy đủ mô tả cảnh, hành động, biểu cảm nhân vật, góc máy, lời dẫn (`narration`) và lời thoại (`dialogue`), hỗ trợ cơ chế quản lý phiên bản (`ComicVersion`).

### 1. Hạng mục công việc & Ước lượng
| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-301** | Storyboard Generation Service | P0 | 6h | Dùng LLM chia kịch bản thành `targetPanelCount` (4–6 panels). Sinh dữ liệu chuẩn Zod cho từng `Panel`: `sceneDescription`, `actionDescription`, `expressionDescription`, `cameraAngle`, `background`, `narration`, `dialogue`. |
| **SC-302** | Character Assignment Logic | P0 | 4h | Tự động liên kết nhân vật xuất hiện trong từng panel qua bảng `PanelCharacter` kèm hành động và biểu cảm riêng của nhân vật ở panel đó. |
| **SC-303** | Comic Versioning (`ComicVersion`) | P0 | 5h | Cơ chế tạo `ComicVersion` mới khi sinh lại hoặc khi người dùng tạo bản nhánh chỉnh sửa storyboard (không ghi đè phiên bản đã duyệt). |
| **SC-304** | Storyboard Editing API | P0 | 5h | Endpoints thêm/xóa/đổi thứ tự panel, sửa lời thoại, bối cảnh, góc máy (`PUT /api/v1/comics/:id/versions/:versionId/panels`). |
| **SC-305** | Storyboard Editor UI (FE) | P0 | 8h | Giao diện dạng lưới/danh sách 4–6 thẻ Panel: cho phép chỉnh sửa trực tiếp lời dẫn, bong bóng thoại, gán nhân vật và mô tả cảnh. |
| **SC-306** | Storyboard Validation & Testing | P1 | 6h | Kiểm tra giới hạn độ dài lời thoại tiếng Việt (tránh tràn khung ở bước render) và test toàn bộ luồng tạo/sửa `ComicVersion`. |

### 2. Điểm kiểm duyệt của con người (Human Checkpoint #3)
- Người dùng rà soát từng panel trên Storyboard Editor, tinh chỉnh câu thoại tiếng Việt cho tự nhiên, kiểm tra góc máy và bấm **"Chốt Storyboard & Sinh hình ảnh"**.

---

## Sprint 4: Character Consistency & Image Generation Engine (~42 giờ)

**Mục tiêu Sprint 4:** Giải quyết bài toán khó nhất của dự án — **giữ nhân vật và phong cách vẽ nhất quán giữa các panel**, tích hợp API tạo ảnh qua hàng đợi, hỗ trợ tạo lại (regenerate) từng panel lỗi và theo dõi chi phí chi tiết (`GenerationJob`).

### 1. Hạng mục công việc & Ước lượng
| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-401** | ArtStyle & Character Profile Setup | P0 | 5h | Xây dựng CRUD + Seed cho `ArtStyle` (base prompt, negative prompt, color palette, visual rules cho nét vẽ tay tối giản) và hồ sơ `Character` (`appearance`, `clothing`, `personality`). |
| **SC-402** | Character Reference Sheet Generator | P0 | 6h | Luồng tạo ảnh tham chiếu nhân vật (`CharacterReference` / `CHARACTER_SHEET`) và cho phép người dùng chọn ảnh chuẩn (`isPrimary = true`). |
| **SC-403** | Prompt Builder Engine | P0 | 6h | Bộ ghép prompt tự động cho từng panel: kết hợp `ArtStyle.basePrompt` + `Character.appearance/clothing` + `Panel.sceneDescription/cameraAngle` + quy tắc **không vẽ chữ vào ảnh (no text/no speech bubbles)**. |
| **SC-404** | Image Provider Abstraction & Storage Adapter | P0 | 7h | Thiết kế interface `ImageGenerationProvider` và `StorageService` (lưu ảnh vào `./storage`, lưu metadata & checksum vào bảng `Asset`). |
| **SC-405** | Per-Panel Generation Worker & Cost Tracking | P0 | 6h | Worker chạy job tạo ảnh cho từng `Panel` độc lập; lưu `GenerationJob` (provider, model, prompt, `estimatedCost`, `actualCost`, `providerRequestId`, `attemptNumber`). |
| **SC-406** | Panel Regeneration & Asset Selection API | P0 | 4h | API `POST /api/v1/panels/:id/regenerate` (chỉ chạy lại panel được chọn, không chạy lại cả comic) và `POST /api/v1/panels/:id/select-asset` (đảm bảo mỗi panel chỉ có 1 asset `isSelected = true`). |
| **SC-407** | Image Review & Regeneration UI (FE) | P0 | 8h | Giao diện xem ảnh từng panel, lịch sử các lần generate của panel đó, nút **Regenerate** kèm chỉnh sửa prompt nhanh, và hiển thị chi phí tạo ảnh. |

### 2. Điểm kiểm duyệt của con người (Human Checkpoint #4)
- Người dùng duyệt ảnh nhân vật mẫu (`Character Sheet`) trước, sau đó duyệt ảnh của từng panel; nếu panel nào sai biểu cảm hoặc lệch nhân vật thì bấm **Regenerate** riêng panel đó cho đến khi ưng ý.

---

## Sprint 5: Comic Rendering Engine & Social Export (~36 giờ)

**Mục tiêu Sprint 5:** Ghép các ảnh panel đã duyệt thành trang comic hoàn chỉnh bằng **SVG + Sharp**, tự động vẽ khung viền, khung lời dẫn (`narration box`) và bong bóng thoại (`speech bubbles`) tiếng Việt sắc nét, cho phép sửa chữ mà không cần tạo lại ảnh.

### 1. Hạng mục công việc & Ước lượng
| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-501** | Layout Templates Engine | P0 | 6h | Thiết kế các bố cục chuẩn cho mạng xã hội (`1080x1350` dọc, lưới 4 panels 2x2, 6 panels 2x3 hoặc carousel nhiều trang), tính toán tọa độ từng panel và khoảng cách viền (gutter/border). |
| **SC-502** | Vietnamese Typography & Speech Bubble SVG | P0 | 8h | Bộ dựng SVG cho khung lời dẫn và bong bóng thoại: nhúng font tiếng Việt hỗ trợ đầy đủ dấu, tự động ngắt dòng (word-wrap), co giãn kích thước bong bóng theo độ dài câu thoại. |
| **SC-503** | Sharp Compositing Pipeline | P0 | 6h | Sử dụng `Sharp` để crop/resize ảnh panel, ghép lên canvas nền, đóng khung viền vẽ tay và chồng lớp (overlay) SVG lời thoại lên từng panel. |
| **SC-504** | Export & Re-render API | P0 | 4h | Endpoint `POST /api/v1/comics/:id/render` tạo asset `COMIC_PAGE` / `COMIC_EXPORT` (PNG chất lượng cao). Khi người dùng chỉ sửa lời thoại, chạy lại bước render trong < 2 giây mà không tốn phí gọi AI. |
| **SC-505** | Comic Preview & Text Tweak UI (FE) | P0 | 7h | Màn hình xem trước bản Comic hoàn chỉnh, cho phép sửa nhanh chữ tiếng Việt, đổi vị trí bong bóng thoại (trên/dưới/trái/phải), bấm **Render lại** và tải file PNG. |
| **SC-506** | End-to-End Engine Testing & Benchmark | P1 | 5h | Kiểm thử toàn bộ Comic Generation Engine từ lúc nhập truyện đến khi tải file PNG hoàn chỉnh. |

### 2. Điểm kiểm duyệt của con người (Human Checkpoint #5)
- Người dùng kiểm tra bản ghép cuối cùng (chính tả tiếng Việt, vị trí bong bóng thoại có che mặt nhân vật không), duyệt trạng thái `ComicStatus = APPROVED` và tải ảnh đăng mạng xã hội.

---

## Sprint 6: Content Intelligence — Tự động hóa nguồn truyện (~38 giờ)

**Mục tiêu Sprint 6:** Sau khi **Comic Generation Engine** (Sprint 1–5) đã chạy ổn định, tích hợp hệ thống tự động thu thập câu chuyện từ Internet, khử trùng lặp, chấm điểm tiềm năng bằng AI và đưa vào danh sách chờ duyệt.

### 1. Hạng mục công việc & Ước lượng
| Mã Task | Hạng mục công việc | Ưu tiên | Ước lượng | Chi tiết triển khai |
| :--- | :--- | :---: | :---: | :--- |
| **SC-601** | Source Collector Connectors | P0 | 8h | Xây dựng bộ thu thập nội dung từ các nguồn cấu hình sẵn (RSS, diễn đàn/cộng đồng công khai, URL nhập theo lô), lưu `sourceUrl`, `sourceTitle` và metadata. |
| **SC-602** | Content Normalization & Deduplication | P0 | 6h | Làm sạch HTML/rác văn bản, chuẩn hóa ngôn ngữ và kiểm tra trùng lặp (hash/similarity) trước khi lưu vào bảng `Story`. |
| **SC-603** | AI Story Scoring & Evaluation | P0 | 7h | Worker dùng LLM chấm điểm từng câu chuyện ứng viên theo các tiêu chí: độ hấp dẫn (hook), tính trực quan khi vẽ tranh, yếu tố cảm xúc/hài hước, mức độ an toàn nội dung. |
| **SC-604** | Candidate Discovery & Approval Inbox (FE) | P0 | 9h | Giao diện hộp thư câu chuyện mới thu thập: lọc theo điểm số AI, nguồn, chủ đề; nút **"Chọn chuyển thể thành Comic"** để đẩy thẳng sang pipeline Sprint 2. |
| **SC-605** | Scheduled Collection Jobs | P1 | 4h | Cấu hình cron job (BullMQ repeatable jobs) chạy thu thập định kỳ và giới hạn quota chấm điểm mỗi ngày. |
| **SC-606** | System Hardening & Transactional Outbox | P1 | 4h | Nâng cấp độ tin cậy cho hệ thống hàng đợi (Transactional Outbox pattern), hoàn thiện dashboard theo dõi tổng chi phí AI. |

### 2. Điểm kiểm duyệt của con người (Human Checkpoint #1)
- Người dùng mở **Discovery Inbox** mỗi ngày, xem các câu chuyện điểm cao nhất do AI đề xuất và bấm duyệt những truyện hay nhất để đưa vào sản xuất.
