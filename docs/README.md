# Pengu — Trung tâm Tài liệu Dự án

> Hệ thống tài liệu kỹ thuật và vận hành chính thức của **Pengu** — Nền tảng sản xuất truyện tranh & nội dung đa kênh tự động bằng AI (Hybrid Agent Studio).

---

## 1. Bản đồ Tài liệu (Mở đúng chỗ cần đọc)

| Chuyên mục | Đường dẫn | Mục đích |
| :--- | :--- | :--- |
| **Pengu Agent** *(Trọng tâm)* | **[agent/README.md](./agent/README.md)** | Kiến trúc Hybrid (8 chặng tất định + 5 công cụ tinh chỉnh), Chrome Extension `$0`, API & xử lý sự cố |
| **Tổng quan & Codebase** | [overview/README.md](./overview/README.md) | Kiến trúc Monorepo, Tech Stack, Database Schema ([database-schema.md](./overview/database-schema.md)) & [code-reading-guide.md](./overview/code-reading-guide.md) |
| **Pipeline & Luồng dữ liệu** | [pipeline/README.md](./pipeline/README.md) · [flow/README.md](./flow/README.md) | Quy trình sản xuất đầu–cuối, Human Checkpoints, BullMQ Queues & Sequence Diagrams |
| **Tính năng từng phân hệ** | [features/README.md](./features/README.md) | Săn truyện (`Discovery`), Chuyển thể, Storyboard, Render `1080×1350`, Mascot, Hệ thống |
| **Triển khai (Deploy)** | [deploy/render-upstash-r2-guide.md](./deploy/render-upstash-r2-guide.md) | Hướng dẫn deploy Production lên Render, Upstash Redis, Supabase & Cloudflare R2 |
| **Kiểm thử thủ công (QA)** | [testing/manual-test-guide.md](./testing/manual-test-guide.md) | Checklist test đầy đủ toàn bộ tính năng trên máy Local |
| **Nhật ký sự cố (Issues)** | [issues/](./issues/) | Ghi nhận nguyên nhân & cách khắc phục các lỗi kỹ thuật đã từng gặp |
| **Kế hoạch sắp tới (Plans)** | **[plans/README.md](./plans/README.md)** | Các kế hoạch sắp triển khai (Auth/RBAC/payOS & backlog mở rộng) + kho lưu trữ plan đã xong |

---

## 2. Cấu trúc Thư mục `docs/`

```text
docs/
├── README.md                          # Trang chủ tài liệu Pengu
├── agent/                             # Tài liệu chuyên sâu Pengu Agent
│   ├── README.md                      # Tổng quan, bản đồ code & quy trình 10 giây
│   ├── architecture.md                # Kiến trúc 3 khối, 8 chặng & Guardrails
│   ├── operations-and-troubleshooting.md  # Biến .env, API Reference & Xử lý sự cố
│   └── blueprint.html                 # Sơ đồ kiến trúc tương tác (mở trên trình duyệt)
├── overview/                          # Kiến trúc tổng thể, Database & Hướng dẫn đọc code
├── pipeline/                          # Luồng sản xuất E2E & trạng thái
├── flow/                              # Sequence Diagrams & vòng đời Queue/Worker
├── features/                          # Chi tiết từng phân hệ nghiệp vụ
├── deploy/                            # Tài liệu triển khai Production
├── testing/                           # Hướng dẫn kiểm thử thủ công
├── issues/                            # Post-mortem các sự cố kỹ thuật đã xử lý
├── assets/                            # Hình ảnh & banner tài liệu
└── plans/                             # Kế hoạch sắp triển khai
    ├── README.md                      # Phân loại Plan đang chờ vs Đã hoàn thành
    ├── auth-rbac-monetization-plan.md # Kế hoạch Auth, RBAC & gói trả phí (payOS)
    ├── pengu-improvement-proposals.md # Đề xuất nâng cấp dài hạn
    └── archive/                       # Lưu trữ toàn bộ plan & roadmap đã hoàn tất
```
