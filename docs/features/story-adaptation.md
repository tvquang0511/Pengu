# Story Adaptation Engine — Chuyển Thể Kịch Bản & Nhân Vật

[← Features](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Mục Tiêu Nghiệp Vụ

Biến câu chuyện văn bản thô (`Story.originalText`) thành một **kịch bản comic có cấu trúc (Structured Comic Script)** gồm: câu mở đầu thu hút (`openingHook`), tóm tắt (`summary`), xung đột chính (`coreConflict`), cái kết (`ending`), chuỗi nhịp cảm xúc (`emotionalBeats`) và hồ sơ nhân vật (`Character`).

---

## 2. Cấu Trúc Kịch Bản Đầu Ra (`StoryAdaptationResultSchema`)

1. **Thông tin cốt truyện (lưu trên `Story` & `Story.metadata.adaptation`):**
   * `openingHook`: Câu dẫn mở đầu ở khung tranh số 1.
   * `summary`: Tóm tắt súc tích 2–3 câu.
   * `coreConflict`: Nút thắt/xung đột trung tâm.
   * `ending`: Cú chốt (punchline / thông điệp) ở khung cuối.
   * `tone`: `slice-of-life` | `humorous` | `heartwarming` | `dramatic`.
   * `recommendedPanelCount`: Số lượng panel gợi ý (1–30, mặc định 12).
   * `emotionalBeats`: Mảng các nhịp cảm xúc theo thứ tự (`HOOK` → `SETUP` → `ESCALATION` → `CLIMAX` → `PUNCHLINE`).
2. **Nhân vật tự động trích xuất (lưu vào bảng `Character`):**
   * `appearance`: `{ gender, ageGroup, hairStyle, distinctiveFeatures }`
   * `clothing`: `{ top, bottom, accessories, colors }`
   * `personality`: `{ traits, defaultExpression }`

---

## 3. Dual-Mode & Google Pro Bridge

* **Chế độ Tự động (API Mode):** `POST /api/v1/stories/:id/adapt` đẩy job vào queue `story-adaptation` → Worker gọi `AiService.adaptStory()` theo thứ tự ưu tiên: **Gemini (`gemini-2.5-flash`)** → **OpenAI (`gpt-4o-mini`)** → **Fallback Offline**.
* **Chế độ Google Pro Bridge (`0đ` API):**
  1. Bấm **Copy Prompt** (`GET /api/v1/stories/:id/adaptation-prompt`).
  2. Dán vào **Google Pro** trên web và copy JSON trả về.
  3. Dán vào ô **Nạp JSON Kịch Bản** (`PATCH /api/v1/stories/:id/adaptation`).
* **Bảo toàn dữ liệu (`adaptationHistory`):** Khi chạy lại AI trên câu chuyện đã từng chuyển thể, bản cũ tự động được lưu vào `metadata.adaptationHistory` (tối đa 5 bản gần nhất).
