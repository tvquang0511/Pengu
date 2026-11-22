# Thiết Kế Cơ Sở Dữ Liệu (Prisma 7 & PostgreSQL 17)

[← Overview](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Sơ Đồ Quan Hệ Thực Thể (ERD)

```mermaid
erDiagram
    STORIES ||--o{ COMICS : "adapted_into"
    STORIES ||--o{ CHARACTERS : "contains"

    ART_STYLES ||--o{ CHARACTERS : "defines"
    ART_STYLES ||--o{ COMICS : "applies"

    CHARACTERS ||--o{ CHARACTER_REFERENCES : "has"
    CHARACTERS ||--o{ PANEL_CHARACTERS : "appears_in"

    COMICS ||--o{ COMIC_VERSIONS : "versions"
    COMIC_VERSIONS ||--o{ PANELS : "contains"

    PANELS ||--o{ PANEL_CHARACTERS : "assigns"
    PANELS ||--o{ ASSETS : "generates"
    PANELS ||--o{ GENERATION_JOBS : "processed_by"

    COMICS ||--o{ WORKFLOW_RUNS : "tracks"
    WORKFLOW_RUNS ||--o{ GENERATION_JOBS : "contains"
```

---

## 2. Chi Tiết 10 Bảng Nghiệp Vụ (`apps/api/prisma/schema.prisma`)

| Bảng (`@@map`) | Khóa chính & Quan hệ | Vai trò nghiệp vụ |
| :--- | :--- | :--- |
| **`Story`** (`stories`) | `id` (UUID) | Lưu câu chuyện gốc (`title`, `originalText`, `sourceUrl`, `sourceTitle`), kết quả chuyển thể (`summary`, `coreConflict`, `ending`), và `metadata` (`discovery` + `adaptation` + `adaptationHistory`). |
| **`ArtStyle`** (`art_styles`) | `id`, `slug` (Unique) | Lưu bộ quy tắc phong cách vẽ (`basePrompt`, `negativePrompt`, `colorPalette`, `visualRules`). Tự động seed mặc định `hand-drawn-daily-comic`. |
| **`Character`** (`characters`) | `id`, `storyId?`, `artStyleId?` | Hồ sơ nhân vật có cấu trúc (`appearance`, `clothing`, `personality` dạng JSON) để giữ nhất quán ngoại hình xuyên suốt các panel. |
| **`CharacterReference`** (`character_references`) | `id`, `characterId` | Lưu đường dẫn ảnh tham chiếu nhân vật (`storageKey`, `referenceType = CHARACTER_SHEET`, `isPrimary`). |
| **`Comic`** (`comics`) | `id`, `storyId`, `artStyleId` | Đại diện cho 1 sản phẩm comic chuyển thể từ `Story` (1 Story có thể tạo nhiều Comic với số panel khác nhau). |
| **`ComicVersion`** (`comic_versions`) | `id`, `@@unique([comicId, versionNumber])` | Quản lý phiên bản storyboard (`v1`, `v2`...) và kích thước canvas (`1080x1350`, `layoutType`, `outputFormat`). |
| **`Panel`** (`panels`) | `id`, `@@unique([comicVersionId, panelNumber])` | Từng khung tranh trong 1 version: `sceneDescription`, `actionDescription`, `expressionDescription`, `cameraAngle`, `background`, `narration`, `dialogue` (JSON), `imagePrompt`. |
| **`PanelCharacter`** (`panel_characters`) | `@@id([panelId, characterId])` | Bảng nối nhiều-nhiều xác định nhân vật nào xuất hiện ở panel nào kèm hành động/biểu cảm riêng. |
| **`Asset`** (`assets`) | `id`, `panelId?`, `storageKey` (Unique) | Metadata file ảnh lưu trên storage (`CHARACTER_REFERENCE`, `PANEL_IMAGE`, `COMIC_PAGE`, `COMIC_EXPORT`), `width`, `height`, `checksum`, `isSelected`. |
| **`WorkflowRun`** (`workflow_runs`) | `id`, `comicId` | Theo dõi tiến trình bất đồng bộ tạo Comic/Storyboard (`PENDING` → `RUNNING` → `COMPLETED` / `FAILED`). |
| **`GenerationJob`** (`generation_jobs`) | `id`, `panelId`, `workflowRunId?`, `outputAssetId?` | Lưu chi tiết từng lần gọi AI tạo ảnh (`provider`, `modelName`, `prompt`, `attemptNumber`, `estimatedCost`, `actualCost`, `providerRequestId`). |

---

## 3. Enums Trạng Thái Hệ Thống

* **`StoryStatus`:** `DRAFT` → `READY` → `ARCHIVED`
* **`ComicStatus`:** `DRAFT` → `QUEUED` → `GENERATING` → `NEEDS_REVIEW` → `APPROVED` | `FAILED`
* **`WorkflowStatus`:** `PENDING` → `RUNNING` → `COMPLETED` | `FAILED` | `CANCELLED`
* **`PanelStatus`:** `PENDING` → `GENERATING` → `GENERATED` → `APPROVED` | `FAILED`
* **`GenerationJobStatus`:** `PENDING` → `ACTIVE` → `COMPLETED` | `FAILED` | `CANCELLED`
* **`AssetType`:** `CHARACTER_REFERENCE` | `PANEL_IMAGE` | `COMIC_PAGE` | `COMIC_EXPORT`
