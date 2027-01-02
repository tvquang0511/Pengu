# Pengu Agent — Tài liệu Tổng quan & Bản đồ Quản lý

> **Pengu Agent** là động cơ sản xuất truyện tranh tự động hóa đầu–cuối của Pengu: nhận chỉ đạo tự nhiên từ người dùng → thu thập hoặc chuyển thể truyện → viết kịch bản Storyboard → tự kiểm định & tự sửa lỗi → điều phối vẽ minh họa (AI API hoặc Chrome Extension `$0`) → chế bản slide `1080×1350` → soạn lời dẫn & lên lịch đăng đa kênh.

---

## 1. Cấu trúc Bộ Tài liệu Agent

| Tài liệu | Nội dung cốt lõi | Khi nào cần mở |
| :--- | :--- | :--- |
| **[architecture.md](./architecture.md)** | Kiến trúc Hybrid (Intent Compiler + 8 chặng tất định + 5 công cụ tinh chỉnh), Extension Bridge, Cô lập Queue & Guardrails | Khi cần hiểu luồng chạy, thêm chặng mới hoặc chỉnh sửa logic điều phối |
| **[operations-and-troubleshooting.md](./operations-and-troubleshooting.md)** | Biến môi trường, AI Routing theo công đoạn, Chrome Extension, API Reference & bảng xử lý sự cố thực chiến | Khi cấu hình hệ thống, test local hoặc xử lý lỗi khi vận hành |
| **[blueprint.html](./blueprint.html)** | Bản vẽ sơ đồ kiến trúc trực quan (mở trực tiếp trên Chrome) | Khi cần nhìn nhanh toàn bộ luồng dữ liệu & tương tác |

---

## 2. Bản đồ Mã nguồn (Code Map)

Chỉ cần nắm **6 file cốt lõi** này là quản lý được toàn bộ phân hệ Agent:

| Thành phần | Đường dẫn | Vai trò |
| :--- | :--- | :--- |
| **Bộ biên dịch ý định** | `apps/api/src/modules/agent/engine/agent-intent.compiler.ts` | Đọc yêu cầu người dùng (`0ms`), khóa cứng số khung, hướng truyện & nguồn lấy bài theo luật `User > Persona > Brand Kit` |
| **Xương sống 8 chặng** | `apps/api/src/modules/agent/engine/deterministic-pipeline.runner.ts` | Chạy tuần tự 8 chặng sản xuất, tự động chạy Linter + Auto-Fix tối đa 2 vòng, lưu `activeTask` & `failedAtStage` |
| **Bộ điều phối chính** | `apps/api/src/modules/agent/agent-harness.service.ts` | Khởi tạo phiên (`startRun`), điều hướng giữa luồng 8 chặng tất định và nhánh tinh chỉnh (`REVISION_LOOP`), xử lý duyệt Checkpoint & Resume |
| **Cầu nối Extension** | `apps/api/src/modules/agent/extension-bridge.service.ts` | SSE stream (`/extension/stream`) + pull fallback (`/extension/pending-job`), theo dõi `ONLINE/OFFLINE`, tự đánh thức Agent khi đủ `N/N` ảnh |
| **Kho công cụ (Tools)** | `apps/api/src/modules/agent/tools/*.ts` | 17 công cụ chuẩn hóa Zod (`discovery`, `production`, `publish-and-control`, `refinement`) |
| **Giao diện `07 Agent`** | `apps/web/src/features/agent/` | `AgentCommandCenter` (giao việc + đèn Extension), `AgentStudioWorkspace` (chat + đếm giây + đổi API 1-click), `AgentArtifactCanvas` (xem & sửa trực tiếp) |

---

## 3. Tóm tắt Quy trình Vận hành (10 giây)

```text
[Lệnh người dùng + Persona + Brand Kit]
          │
          ▼  (0ms — khóa cứng số khung & hướng truyện)
  AgentIntentCompiler ──► CompiledExecutionPlan
          │
          ▼  (8 chặng tất định, 0 lần gọi LLM điều phối thừa)
  01 Tìm nguồn ──► 02 Chuyển thể ──► 03 Storyboard ──► 04 Linter & Tự sửa
          │                                                    │
          │         ┌─────────── (nếu COPILOT) ◄───────────────┘
          │         ▼
          │   [Duyệt kịch bản]
          │         │
          ▼         ▼
  05 Vẽ minh họa (AI API hoặc Chrome Extension $0)
          │
          ▼  (tự thức dậy khi đủ N/N ảnh)
  06 Chế bản PNG 1080×1350 ──► 07 Smart Caption ──► [Duyệt xuất bản] ──► 08 Đăng đa kênh & Hoàn tất
```

Khi người dùng nhắn yêu cầu sửa ở ô Chat bên trái, Agent tự chuyển sang **Nhánh Tinh chỉnh (`REVISION_LOOP`)** chỉ nạp **5 công cụ sửa chuyên biệt** để phản hồi nhanh và chính xác.
