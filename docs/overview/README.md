# Overview — Tổng Quan Hệ Thống StoryCanvas AI

[← Quay lại Trang chủ Wiki](../README.md)

### Tài liệu chuyên sâu trong mục Overview
* [Kiến Trúc Monorepo & Phân Tách Biến Môi Trường](./architecture-and-monorepo.md)
* [Thiết Kế Cơ Sở Dữ Liệu (Prisma 7 & 10 Bảng PostgreSQL)](./database-schema.md)
* [Hướng Dẫn Đọc Code Theo Luồng Chính (Code Reading Guide)](./code-reading-guide.md)

---

## 1. Mục tiêu sản phẩm

**StoryCanvas AI** là nền tảng tự động hóa chuyển thể câu chuyện đời thường (từ nguồn tự nhập hoặc thu thập tự động từ Internet) thành **truyện tranh ngắn (Comic 10–20 panels)** chuẩn mạng xã hội (`1080x1350`), giữ nét vẽ nhân vật nhất quán và hiển thị lời thoại tiếng Việt sắc nét.

### Định hướng cốt lõi
* **Social-first:** Tối ưu cho bài đăng Carousel / cuộn dọc trên TikTok, Facebook, Instagram.
* **Hybrid Automation:** AI xử lý các tác vụ nặng (thu thập, chấm điểm, chuyển thể, chia cảnh, vẽ tranh); con người giữ quyền kiểm duyệt tại **5 Checkpoints**.
* **Text & Artwork Separation:** AI chỉ vẽ tranh không chữ; lời dẫn và bong bóng thoại tiếng Việt được ghép bằng **SVG + Sharp** để đảm bảo 100% đúng dấu tiếng Việt và sửa chữ không tốn phí AI.

---

## 2. Kiến Trúc Tổng Thể (Monorepo Architecture)

```mermaid
flowchart TB
    subgraph Client["Frontend (Port 3000)"]
        WEB["@storycanvas/web<br/>(Next.js + Tailwind CSS)"]
    end

    subgraph Shared["Shared Workspace"]
        CTR["@storycanvas/contracts<br/>(Zod Schemas, DTOs, Enums)"]
    end

    subgraph Backend["Backend & Workers (Port 4000)"]
        API["@storycanvas/api<br/>(NestJS REST /api/v1)"]
        AI["AiService & ImageService<br/>(Gemini / OpenAI / SVG Fallback)"]
        RENDER["ComicRendererService<br/>(SVG + Sharp PNG Compositor)"]
        WORKERS["BullMQ Workers<br/>(4 Background Queues)"]
    end

    subgraph Infra["Infrastructure (Docker & Storage)"]
        PG[("PostgreSQL 17<br/>(Prisma 7 ORM)")]
        RD[("Redis 7.4<br/>(BullMQ State)")]
        FS[("Local Storage ./storage<br/>(PNG Assets)")]
    end

    WEB --> CTR
    API --> CTR
    WEB -->|HTTP JSON & Polling| API
    API --> PG
    API --> RD
    RD --> WORKERS
    WORKERS --> PG
    WORKERS --> AI
    WORKERS --> FS
    API --> RENDER
    RENDER --> FS
```

---

## 3. Tech Stack

| Tầng (Layer) | Công nghệ sử dụng | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Monorepo** | `pnpm workspaces` | Quản lý đa package (`apps/*`, `packages/*`) |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS v4 | Studio Dashboard cho 5 Human Checkpoints |
| **Backend** | NestJS 12, TypeScript (ESM), Swagger, Helmet | REST API `/api/v1`, Business Logic, Validation |
| **Contracts** | Zod v4 (`@storycanvas/contracts`) | Chia sẻ validation schemas & types giữa Web và API |
| **Database** | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`) | Lưu dữ liệu nghiệp vụ, trạng thái workflow & chi phí AI |
| **Queue** | Redis 7.4 + BullMQ v6 (`ioredis`) | Xử lý tác vụ AI bất đồng bộ có retry & backoff |
| **Graphics** | `Sharp` + SVG | Xử lý ảnh, tạo bản nháp SVG, ghép trang & chèn chữ tiếng Việt |
| **Testing** | Vitest + Supertest | Unit test & Integration test end-to-end |

---

## 4. Database Schema & ERD (10 Bảng Cốt Lõi)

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

### Nguyên tắc thiết kế dữ liệu
1. **Tách biệt `Story` và `Comic`:** Một câu chuyện có thể chuyển thể thành nhiều Comic (VD: bản 10 panels, bản 15 panels).
2. **Versioning không ghi đè (`ComicVersion`):** Chỉnh sửa hoặc sinh lại storyboard tạo phiên bản mới (`v1`, `v2`...) thay vì xóa bản cũ.
3. **Không lưu ảnh BLOB trong PostgreSQL:** File ảnh binary lưu ở `./storage`, PostgreSQL chỉ lưu `storageKey`, `checksum`, kích thước và `isSelected`.
4. **Truy vết chi phí AI (`GenerationJob`):** Mỗi lần vẽ hoặc regenerate panel lưu riêng `provider`, `modelName`, `prompt`, `attemptNumber`, `estimatedCost`, `actualCost`.
