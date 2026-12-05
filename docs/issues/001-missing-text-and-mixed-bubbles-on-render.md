# Issue #001 — Tranh render thiếu chữ ở các trang lẻ (3, 5, 7, 9), xuất hiện chữ "Nhân vật chính" và lộn xộn box vuông/tròn

- **Trạng thái:** Đã sửa (`Fixed`)
- **Mức độ:** Cao (ảnh hưởng trực tiếp đến chất lượng ảnh thành phẩm TikTok 1080×1350)
- **Phạm vi ảnh hưởng:** `apps/api` (Storyboard Fallback + Prompt + Renderer) và `apps/web` (ArtStyle Form)

---

## 1. Hiện tượng người dùng gặp phải
1. Khi bấm **Render Comic PNG**, các trang lẻ ở giữa (**trang 3, 5, 7, 9**) bị **trắng trơn, không có chữ**.
2. Các trang chẵn (**trang 2, 4, 6, 8**) bị chèn thêm cụm **`Nhân vật chính:`** ở đầu câu.
3. Trong cùng 1 bộ truyện, lúc thì chữ nằm trong **box vuông ở trên cùng**, lúc thì nằm trong **bong bóng tròn ở giữa/dưới tranh** (che mất nhân vật).

---

## 2. Nguyên nhân gốc rễ (Root Cause)

Hệ thống chia kịch bản thành các khung tranh qua 2 lớp: **Gemini LLM** (ưu tiên) → nếu Gemini bận/hết quota/chưa có key thì tự chuyển sang **FallbackLlmProvider** (bộ chia câu cục bộ không cần API).

```mermaid
flowchart TD
    A["Tạo Comic / Chia 10 khung"] --> B{"Gemini LLM thành công?"}
    B -- "Không (lỗi / 429 / 404)" --> C["FallbackLlmProvider.generateStoryboard()"]
    C --> D["Trang 1 & Trang cuối: có narration -> Box vuông"]
    C --> E["Trang chẵn 2,4,6,8: narration = null, dialogue = 'Nhân vật chính' -> Box tròn"]
    C --> F["Trang lẻ 3,5,7,9: narration = null VÀ dialogue = [] -> MẤT SẠCH CHỮ"]
    B -- "Có" --> G["Prompt cũ cho phép narration = null -> lúc vuông lúc tròn"]
```

Cụ thể có **3 lỗi cộng hưởng**:

| # | Vị trí code | Logic cũ bị lỗi | Hậu quả thực tế |
|---|---|---|---|
| **1** | `apps/api/src/modules/ai/providers/fallback-llm.provider.ts` | Chỉ gán `narration` cho trang 1 & trang cuối; các trang giữa để `narration: null`. Chỉ gán `dialogue` cho trang chẵn (`panelNumber % 2 === 0`) với `speaker: "Nhân vật chính"`. | Trang **3, 5, 7, 9** không có cả `narration` lẫn `dialogue` → **mất sạch chữ**. Trang **2, 4, 6, 8** dính chữ `"Nhân vật chính"`. |
| **2** | `apps/api/src/modules/ai/prompts/storyboard.prompt.ts` | Prompt cũ ghi *"hoặc `null` nếu không cần"* cho `narration` và khuyến khích sinh thêm `dialogue`. | Ngay cả khi Gemini chạy thật, AI vẫn chia lẫn lộn khung có box vuông, khung chỉ có box tròn. |
| **3** | `apps/api/src/modules/renderer/sketchy-svg.builder.ts` | Render song song cả box vuông (`narration`) và bong bóng tròn (`<ellipse>` cho `dialogue`), không có fallback lấy chữ từ `dialogue` lên box vuông. | Tròn vuông lộn xộn; bong bóng tròn dễ đè vào mặt nhân vật; truyện cũ lưu `dialogue` sẽ hiện thêm `speaker:`. |

---

## 3. Giải pháp đã triển khai (Phương án 1 — 100% Box Vuông)

1. **Sửa `FallbackLlmProvider.generateStoryboard()`** (`apps/api/src/modules/ai/providers/fallback-llm.provider.ts`):
   - Phân bổ đều các câu trong truyện vào trường **`narration` cho tất cả mọi khung (1 → N)**, không bao giờ để `null`.
   - Luôn trả về `dialogue: []`, loại bỏ hoàn toàn nhãn thừa `"Nhân vật chính"`.
2. **Nâng cấp `STORYBOARD_PROMPT_VERSION` lên `v1.1.0`** (`apps/api/src/modules/ai/prompts/storyboard.prompt.ts`):
   - Bắt buộc **100% các khung đều phải có `narration` (55–95 ký tự)**, lồng câu thoại trích dẫn ngắn trực tiếp vào `narration` và luôn để `dialogue: []`.
3. **Chuẩn hóa Renderer về 100% Box Vuông** (`apps/api/src/modules/renderer/sketchy-svg.builder.ts`, `comic-renderer.service.ts`):
   - Bỏ hoàn toàn phần vẽ bong bóng tròn (`<ellipse>`).
   - Thêm hàm `resolveEffectiveNarration(narration, dialogue)`: với các bộ truyện cũ đã lỡ lưu chữ trong `dialogue`, renderer tự lấy phần nội dung chữ sạch (bỏ `speaker`) đưa lên Box Vuông ở vùng trắng `22%` phía trên.
4. **Đồng bộ `ArtStyleFormModal.tsx`**:
   - Khớp đúng các giá trị `sketchy-ink`, `sketchy-rect`, `top-center` với backend renderer.

---

## 4. Lưu ý kiểm tra lại
- **Truyện tạo mới** (hoặc bấm **+ Version mới** trong `01 Kịch bản`): tất cả trang `01 → 10` đều có đủ chữ trong Box Vuông phía trên.
- **Truyện cũ đã tạo trước bản sửa:**
  - Các trang chẵn (2, 4, 6, 8) chỉ cần bấm **Render Comic PNG** lại là tự sạch chữ `"Nhân vật chính"` và chuyển thành Box Vuông.
  - Các trang lẻ (3, 5, 7, 9) của truyện cũ vốn đã bị lưu rỗng trong database — cần bấm **+ Version mới** ở bước `01 Kịch bản` (hoặc gõ bổ sung lời dẫn vào khung 3, 5, 7) rồi Render lại.
