# StoryCanvas AI — Engineering Wiki

> Trung tâm tài liệu kỹ thuật và nghiệp vụ chính thức của dự án **StoryCanvas AI** (Hybrid AI Comic Generation & Content Intelligence Platform).

---

## Mục Lục Wiki (Navigation)

### 1. Tài Liệu Cốt Lõi (Core Documentation)
| Chuyên mục | Đường dẫn | Nội dung chính |
| :--- | :--- | :--- |
| **Overview** | [overview/README.md](./overview/README.md) | Tổng quan sản phẩm, kiến trúc Monorepo, Tech Stack, Database ERD (10 bảng) |
| **Pipeline** | [pipeline/README.md](./pipeline/README.md) | Pipeline sản xuất 5 chặng, 5 Human Checkpoints, chiến lược giữ nhất quán nhân vật & tách chữ |
| **Flow** | [flow/README.md](./flow/README.md) | Sequence Diagrams chi tiết cho từng luồng xử lý bất đồng bộ (BullMQ, Redis, Polling, Fallback) |
| **Features** | [features/README.md](./features/README.md) | Chi tiết tính năng từng module, Provider Modes, Google Pro Bridge & REST API Reference |

### 2. Kế Hoạch, Vận Hành & Kiểm Thử (Planning & QA)
| Tài liệu | Đường dẫn | Mô tả |
| :--- | :--- | :--- |
| **Roadmap (Sprints 1–6)** | [ROADMAP.md](./ROADMAP.md) | Lộ trình 6 Sprint nền tảng (đã hoàn thành 100%) |
| **Upgrade Roadmap (Sprints 7–9)** | [UPGRADE_ROADMAP.md](./UPGRADE_ROADMAP.md) | Lộ trình nâng cấp: n8n Automation Hub, Playwright Google Pro Image (0đ API), Publish Package & Cost Guard |
| **Kế hoạch Công đoạn 1 (Discovery)** | [plans/stage-1-content-discovery-plan.md](./plans/stage-1-content-discovery-plan.md) | Kế hoạch chi tiết nâng cấp Tìm kiếm & Thu thập nội dung (Sources, Reddit/News, n8n Ingest, Pre-Filter, AI Scoring v2) |
| **Sprint 1 Setup & DoD** | [SETUP_AND_SPRINT1_REVIEW.md](./SETUP_AND_SPRINT1_REVIEW.md) | Hướng dẫn cài đặt Docker, Prisma migration, chạy local & checklist Sprint 1 |
| **Sprint 2 Plan** | [SPRINT_2_PLAN.md](./SPRINT_2_PLAN.md) | Đặc tả kỹ thuật chi tiết cho Story Adaptation Engine |
| **E2E Test Scenario** | [E2E_TEST_SCENARIO_SPRINT1_TO_3.md](./E2E_TEST_SCENARIO_SPRINT1_TO_3.md) | Kịch bản kiểm thử tự động & kiểm thử thủ công trên trình duyệt |
| **Benchmark & Upgrade Plan** | [AI_VIDEO_FACTORY_ANALYSIS_AND_UPGRADE_PLAN.md](./AI_VIDEO_FACTORY_ANALYSIS_AND_UPGRADE_PLAN.md) | Phân tích chi tiết `AI-Video-Factory`, so sánh & đề xuất cải tiến cho `StoryCanvas AI` |
| **ADRs** | [ADR/](./ADR/) | Thư mục lưu các Architecture Decision Records trong tương lai |

---

## Cấu Trúc Thư Mục `docs/`

```text
docs/
├── README.md                              # Trang chủ Wiki (Mục lục điều hướng)
├── overview/
│   ├── README.md                          # Tổng quan sản phẩm & Tech Stack
│   ├── architecture-and-monorepo.md       # Cấu trúc Monorepo, .env & Dependency Graph
│   ├── database-schema.md                 # Chi tiết 10 bảng PostgreSQL, Enums & ERD
│   └── code-reading-guide.md              # Hướng dẫn đọc code từng file, hàm & Input/Output
├── pipeline/
│   └── README.md                          # Pipeline nghiệp vụ 5 chặng & 5 Human Checkpoints
├── flow/
│   ├── README.md                          # Sequence Diagrams cho 4 luồng chính
│   └── queue-and-worker-lifecycle.md      # Chi tiết 4 BullMQ Queues, Retry & Idempotency
├── features/
│   ├── README.md                          # Tổng hợp tính năng & REST API Reference
│   ├── story-input-and-management.md      # Nhập truyện thủ công, Validation & Quản lý Story
│   ├── content-intelligence.md            # RSS/URL Collectors, Deduplication & AI Scoring
│   ├── content-collector-architecture.md  # Kiến trúc chi tiết @storycanvas/content-collector & /collector UI
│   ├── story-adaptation.md                # LLM Adaptation, Dual-Mode & Google Pro Bridge
│   ├── storyboard-engine.md               # Chia 4–24 Panels, Character Links & Versioning
│   ├── image-generation-and-rendering.md  # Prompt Builder, Image Providers & SVG/Sharp Export
│   └── dashboard-and-system.md            # Health Check, Auto-Polling, ArtStyle Seed & Swagger
├── ADR/                                   # Architecture Decision Records
├── ROADMAP.md                             # Lộ trình cơ bản Sprints 1–6 (Đã hoàn thành)
├── UPGRADE_ROADMAP.md                     # Lộ trình nâng cấp Sprints 7–9 (n8n, Playwright, Cost Guard)
├── SPRINT_2_PLAN.md                       # Kế hoạch chi tiết Sprint 2
├── SETUP_AND_SPRINT1_REVIEW.md            # Hướng dẫn setup & nghiệm thu Sprint 1
├── E2E_TEST_SCENARIO_SPRINT1_TO_3.md      # Kịch bản test End-to-End
└── AI_VIDEO_FACTORY_ANALYSIS_AND_UPGRADE_PLAN.md # Phân tích AI-Video-Factory & Đề xuất nâng cấp
```
