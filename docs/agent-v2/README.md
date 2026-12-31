# Bộ Tài liệu Kiểm toán, Thiết kế & Kế hoạch Nâng cấp `Pengu Agent v2`

Bộ tài liệu này được tách riêng theo từng mục đích độc lập để bạn dễ đọc, đánh giá từng phần và ghi chú đề xuất chỉnh sửa trước khi triển khai code.

---

## Cấu trúc Bộ Tài liệu

| Thứ tự | Tài liệu | Mục đích chính | Khi nào cần đọc |
| :-: | :--- | :--- | :--- |
| **01** | [01-audit-report.md](file:///d:/projects/story-canvas/docs/agent-v2/01-audit-report.md) | **Báo cáo Kiểm toán Kỹ thuật (`Agent v1`)** | Để hiểu rõ **10 nguyên nhân gốc rễ** gây timeout, gọi lặp, sai số khung và kẹt Extension (kèm vị trí dòng code & bằng chứng từ log chạy thật). |
| **02** | [02-system-architecture.md](file:///d:/projects/story-canvas/docs/agent-v2/02-system-architecture.md) | **Thiết kế Kiến trúc `Pengu Agent v2`** | Để đánh giá mô hình **Hybrid (Deterministic Spine + Agentic Loop)**, Bộ biên dịch ý định, Cầu nối Extension v2, Cô lập Redis Queue và UX thời gian thực. |
| **03** | [03-implementation-roadmap.md](file:///d:/projects/story-canvas/docs/agent-v2/03-implementation-roadmap.md) | **Kế hoạch Triển khai & Nghiệm thu** | Để xem lộ trình 4 Phase, danh sách file tác động, kịch bản kiểm thử và **3 câu hỏi chốt thiết kế** trước khi code. |
| **04** | [04-visual-blueprint.html](file:///d:/projects/story-canvas/docs/agent-v2/04-visual-blueprint.html) | **Bản vẽ Sơ đồ Kiến trúc Tương tác (HTML)** | Mở trực tiếp bằng trình duyệt Chrome để xem trực quan 4 sơ đồ luồng hoạt động (có công tắc đổi giao diện Paper / Darkroom). |

---

## Tóm tắt Điều hành (30 giây)

- **Vấn đề cốt lõi của `Agent v1`:** Bắt LLM (`Qwen-27B`) phải suy nghĩ chọn hàm ở **mọi bước chuyển tiếp cố định** (tốn 9–12 lần gọi LLM thừa → chậm 3–5 phút & dễ dính Timeout), cộng với **2 lỗi hạ tầng nghiêm trọng**: (1) Local và Server dùng chung tên queue `"agent-orchestrator"` trên Redis dẫn tới cướp job ngầm; (2) `ExtensionBridgeService` gọi nhầm `getVersionBatchPrompt` thay vì `getVersionExtensionJob` khiến gói `panels[]` gửi sang Chrome Extension bị rỗng.
- **Giải pháp của `Agent v2`:** Chuyển sang mô hình **Hybrid**:
  1. **1 lượt `Intent Compiler` ở đầu phiên** (khóa cứng yêu cầu của bạn như `4 khung` > `Persona` > `Brand Kit`).
  2. **Xương sống Tất định (`Deterministic Spine`)** tự chuyển bước bằng code TypeScript (`0ms` độ trễ điều phối, `0%` gọi nhầm tool, nhanh gấp 3–4 lần, lỗi ở bước nào bấm chạy tiếp đúng từ bước đó).
  3. **Vòng lặp `tool_call` Linh hoạt (`Agentic Loop`)** chỉ kích hoạt khi cần tự chọn bài theo gu hoặc khi bạn **Chat yêu cầu sửa từng khung / vẽ lại / viết lại caption**.
