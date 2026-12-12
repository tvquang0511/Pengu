# Kiến Trúc Monorepo & Môi Trường Phát Triển

[← Overview](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Cấu Trúc Thư Mục Thực Tế

```text
story-canvas/
├── apps/
│   ├── api/                             # @storycanvas/api (NestJS 12, Port 4000)
│   │   ├── prisma/
│   │   │   ├── schema.prisma            # 11 bảng PostgreSQL + 7 Enums
│   │   │   └── migrations/              # SQL migrations
│   │   ├── prisma.config.ts             # Prisma 7 datasource & migration config
│   │   └── src/
│   │       ├── schemas/                 # Zod Schemas & DTOs (comic, story, discovery, workflow)
│   │       ├── database/                # PrismaModule & PrismaService (@prisma/adapter-pg)
│   │       ├── modules/
│   │       │   ├── ai/                  # AiService + Gemini/OpenAI/Fallback LLM + Prompts
│   │       │   ├── discovery/           # Content Intelligence + engine/ (Readability, Dedup, Collectors)
│   │       │   ├── stories/             # Story CRUD + Adaptation + Approval
│   │       │   ├── comics/              # Comic CRUD + Versioning + Storyboard Editor
│   │       │   ├── images/              # StorageService + PromptBuilder + ImageProviders + Renderer
│   │       │   ├── workflows/           # WorkflowRun status querying
│   │       │   └── health/              # Health check endpoint
│   │       └── queue/                   # BullMQ Queues & Worker Processors (4 queues)
│   └── web/                             # @storycanvas/web (Next.js 16, Port 3000)
│       └── src/
│           ├── app/                     # Next.js routes; feature routes are thin adapters
│           ├── features/                # Domain pages, UI, APIs, and response types
│           ├── shared/                  # Generic API transport, cross-feature types, UI, and layout
│           ├── providers/               # React providers such as Toast
│           └── brand/                   # Pengu visual components and reaction events
├── docs/                                # Engineering Wiki & Planning
├── docker-compose.yml                   # PostgreSQL 17 & Redis 7.4 (name: storycanvas)
├── pnpm-workspace.yaml                  # Workspace mapping (apps/*)
└── package.json                         # Root orchestration scripts
```

---

## 2. Phân Tách Biến Môi Trường (`.env`)

| File | Phạm vi sử dụng | Biến quan trọng |
| :--- | :--- | :--- |
| **Root `.env`** | Docker Compose (`postgres`, `redis`) | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` |
| **`apps/api/.env`** | Backend NestJS & Workers | `PORT=4000`, `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_IMAGE_MODEL`, `OPENAI_API_KEY`, `STORAGE_LOCAL_PATH=./storage` |
| **`apps/web/.env.local`** | Frontend Next.js (Client-safe) | `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1` |

> [!NOTE]
> API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`) chỉ được đọc tại `@storycanvas/api`, tuyệt đối không đưa vào bundle của `@storycanvas/web`.

---

## 3. Dependency Graph Giữa Các Package

```mermaid
flowchart LR
    WEB["@storycanvas/web<br/>(Next.js 16 + feature types)"] -->|REST /api/v1| API["@storycanvas/api<br/>(NestJS 12 ESM + src/schemas)"]
    API --> ENGINE["discovery/engine/<br/>(Readability + Dedup + Collectors)"]
    API --> PRISMA["Prisma 7 Client<br/>(@prisma/adapter-pg)"]
    API --> BULL["BullMQ v6 + ioredis"]
    API --> SHARP["Sharp + SVG"]
```
