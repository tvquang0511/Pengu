# Flow — Luồng Xử Lý Kỹ Thuật (Technical Flows)

[← Quay lại Trang chủ Wiki](../README.md)

### Tài liệu chuyên sâu trong mục Flow
* [Vòng Đời Hàng Đợi & Background Workers (BullMQ + Redis)](./queue-and-worker-lifecycle.md)

---

## 1. Luồng Thu Thập & Chấm Điểm Tự Động (Content Intelligence)

```mermaid
sequenceDiagram
    participant User as Người dùng
    participant API as DiscoveryController
    participant Norm as ContentNormalizer
    participant DB as PostgreSQL
    participant Q as Queue: story-scoring
    participant W as StoryScoringProcessor
    participant AI as Gemini / Fallback

    User->>API: POST /discovery/collect/rss (hoặc /urls)
    API->>Norm: Fetch XML/HTML, gỡ thẻ rác, tính SHA-256
    API->>DB: Kiểm tra trùng sourceUrl & contentHash
    DB-->>API: Lưu các bài mới (decision = PENDING)
    API->>Q: Enqueue job "score-story"
    API-->>User: Trả về { collectedCount, skippedDuplicates }

    W->>Q: Nhận job "score-story"
    W->>AI: Chấm điểm Hook, Visual, Emotion (0-100)
    AI-->>W: Trả về JSON Score + Tags + Reasoning
    W->>DB: Cập nhật Story.metadata.discovery.score
```

---

## 2. Luồng Chuyển Thể Kịch Bản & Google Pro Bridge

```mermaid
sequenceDiagram
    participant User as Người dùng
    participant API as StoriesController
    participant DB as PostgreSQL
    participant Q as Queue: story-adaptation
    participant W as StoryAdaptationProcessor
    participant AI as Gemini / OpenAI / Fallback

    alt Chế độ Tự động (API Mode)
        User->>API: POST /stories/:id/adapt
        API->>DB: Đặt adaptationStatus = "QUEUED"
        API->>Q: Enqueue "adapt-story"
        API-->>User: 202 Accepted
        W->>Q: Nhận job
        W->>AI: Gọi adaptStory()
        AI-->>W: Trả về JSON (summary, hook, conflict, ending, beats, characters)
        W->>DB: Transaction: Cập nhật Story + Tạo Characters
    else Chế độ Google Pro Bridge (0đ API)
        User->>API: GET /stories/:id/adaptation-prompt
        API-->>User: Trả về Prompt chuẩn để copy vào Google Pro
        User->>API: PATCH /stories/:id/adaptation (Dán JSON kết quả)
        API->>DB: Lưu kịch bản & Characters
    end

    User->>API: POST /stories/:id/approve
    API->>DB: Cập nhật Story.status = "READY"
```

---

## 3. Luồng Chia Storyboard & Quản Lý Phiên Bản (`ComicVersion`)

```mermaid
sequenceDiagram
    participant User as Người dùng
    participant API as ComicsController
    participant DB as PostgreSQL
    participant Q as Queue: comic-generation
    participant W as ComicGenerationProcessor
    participant AI as Gemini / Fallback

    User->>API: POST /comics (hoặc POST /comics/:id/versions)
    API->>DB: Transaction: Tạo Comic (QUEUED) + WorkflowRun (PENDING)
    API->>Q: Enqueue "create-comic"
    API-->>User: 202 Accepted + workflowId

    W->>Q: Consume job
    W->>DB: Cập nhật WorkflowRun = RUNNING
    W->>AI: generateStoryboard(targetPanelCount = 10..20)
    AI-->>W: Trả về JSON danh sách Panels + Characters
    W->>DB: Transaction: Tạo ComicVersion (v1/v2...) + Panels + PanelCharacters
    W->>DB: Cập nhật WorkflowRun = COMPLETED, Comic = NEEDS_REVIEW

    User->>API: GET /workflows/:id (Polling) -> COMPLETED
    User->>API: PUT /comics/:id/versions/:versionId/panels (Sửa thoại/cảnh)
    User->>API: POST /comics/:id/versions/:versionId/approve (Chốt Panels)
```

---

## 4. Luồng Sinh Ảnh Từng Panel & Render Trang PNG

```mermaid
sequenceDiagram
    participant User as Người dùng
    participant API as ImagesController
    participant DB as PostgreSQL
    participant Q as Queue: image-generation
    participant W as ImageGenerationProcessor
    participant IMG as Gemini Image / OpenAI / SVG
    participant FS as StorageService (./storage)
    participant RND as ComicRendererService

    User->>API: POST /comics/:id/versions/:versionId/generate-images
    API->>Q: Enqueue N jobs "generate-panel-image" (mỗi panel 1 job)
    API-->>User: 202 Accepted

    loop Với từng Panel độc lập
        W->>DB: Tạo GenerationJob (ACTIVE)
        W->>IMG: Tạo ảnh không chữ theo PromptBuilder
        IMG-->>W: Buffer PNG
        W->>FS: Lưu file ./storage/panels/...png
        W->>DB: Lưu Asset (isSelected=true), cập nhật GenerationJob (COMPLETED + cost)
    end

    opt Nếu 1 panel bị lỗi
        User->>API: POST /panels/:panelId/regenerate
        API->>Q: Chỉ enqueue lại đúng 1 panel đó
    end

    User->>API: POST /comics/:id/versions/:versionId/render (layoutMode)
    API->>RND: Đọc Panel Images + Vẽ SVG thoại tiếng Việt + Composite Sharp
    RND->>FS: Lưu trang hoàn chỉnh 1080x1350 PNG
    RND->>DB: Tạo Asset (type = COMIC_PAGE)
    RND-->>User: Trả về danh sách trang PNG + link tải
```
