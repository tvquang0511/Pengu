# Issue #002 — Tranh sau khi Render bị thừa khoảng trắng kép ở phía trên và khung tranh bị thu nhỏ

- **Trạng thái:** Đã sửa (`Fixed`)
- **Mức độ:** Cao (ảnh hưởng trực tiếp đến bố cục ảnh thành phẩm 1080×1350)
- **Phạm vi ảnh hưởng:** `apps/api` (Renderer Post-process + Gemini / Web AI Prompt Builder)

---

## 1. Hiện tượng người dùng gặp phải

1. Ảnh gốc do **Gemini / Extension** sinh ra đã tự chừa sẵn khoảng **22%–25% nền trắng ở phía trên** (kèm viền khung đen bao quanh tranh).
2. Khi chạy **Render Comic PNG**, ảnh thành phẩm lại bị **đẩy lùi xuống sâu hơn nữa**, tạo ra một khoảng trắng rất lớn ở giữa hộp chữ lời dẫn và đỉnh tranh, đồng thời khung tranh bị thu nhỏ đáng kể so với chiều ngang slide.

---

## 2. Nguyên nhân gốc rễ (Root Cause — Double Top Whitespace)

Cả **2 bước** trong pipeline đều tự trừ ~22% khoảng trắng phía trên mà không biết bước kia đã trừ rồi:

```mermaid
flowchart TD
    A["1. Prompt sinh ảnh (panel-upload / gemini-image)"] --> B["Yêu cầu AI: Leave ~22% empty white space at TOP"]
    B --> C["Ảnh gốc từ Gemini đã có sẵn ~25% trắng ở đầu"]
    C --> D["2. ComicRendererService.renderPanelSlot()"]
    D --> E["Trừ thêm reserveTopPx = slotHeight × 0.22 cho Box chữ"]
    E --> F["fit: contain ép cả ảnh (gồm 25% trắng cũ) vào phần dưới"]
    F --> G["Hậu quả: Trống kép ~45% phía trên + Tranh bị thu nhỏ"]
```

| # | Vị trí code | Nguyên nhân | Hậu quả |
|---|---|---|---|
| **1** | `apps/api/src/modules/images/panel-upload.service.ts` (dòng 149, 248, 261) & `gemini-image.provider.ts` (dòng 127) | Prompt ép Gemini phải tự chừa `~22% clean empty white space at the TOP of the frame`. | Ảnh gốc bị lãng phí ~25% chiều cao cho nền trắng phía trên. |
| **2** | `apps/api/src/modules/renderer/comic-renderer.service.ts` (dòng 54–84) | Renderer cũng trừ `reserveTopPx = Math.round(slotHeight * style.topReserveRatio)` (~22%) và dùng `sharp().resize(..., { fit: "contain" })` trực tiếp trên ảnh gốc mà không cắt bỏ viền trắng dư thừa bên ngoài. | Khoảng trắng của Gemini + khoảng trắng của Renderer cộng dồn thành ~45% trống phía trên; `fit: "contain"` kéo co cả 2 bên làm khung tranh nhỏ hẳn lại. |

---

## 3. Giải pháp đã triển khai (Sửa cả 2 lớp)

1. **Tự động cắt viền trắng/nền thừa trước khi ghép (`apps/api/src/modules/renderer/image-postprocess.util.ts` & `comic-renderer.service.ts`):**
   - Thêm hàm `trimOuterCanvasMargin(buffer, style.canvasBg)` sử dụng `sharp(buffer).trim({ background, threshold: 22 })` với ngưỡng an toàn (`width >= 35%`, `height >= 35%`, chỉ cắt khi thực sự có viền dư `>= 2%`).
   - Gọi tự động trước bước `resize(..., { fit: "contain" })` trong `renderPanelSlot()`.
   - **Lợi ích:** Mọi ảnh cũ **đã sinh sẵn từ trước** (vốn đã lỡ có 25% trắng trên đầu) chỉ cần bấm **Render Comic PNG** lại là tự động cắt gọn phần trắng thừa và lấp đầy khung tranh sắc nét.
2. **Sửa Prompt sinh ảnh mới (`panel-upload.service.ts` & `gemini-image.provider.ts`):**
   - Bỏ yêu cầu *"Leave ~22% empty white space at the TOP"*, đổi sang yêu cầu vẽ **tràn khung (full-bleed edge-to-edge illustration, không vẽ viền trắng thừa)** vì Renderer đã tự chừa vùng đặt Box chữ lời dẫn.
   - **Lợi ích:** Các ảnh sinh mới tận dụng 100% độ phân giải cho tranh vẽ, không lãng phí pixel vào khoảng trắng.

---

## 4. Cách kiểm chứng lại
- Với bộ truyện đã có ảnh từ Gemini trước đó: vào bước **`03 Render & Soi slide`** → bấm **Render Comic PNG** lại → khoảng trắng kép biến mất, khung tranh căng rộng sát lề dưới hộp lời dẫn.
- Unit test tự động: `pnpm --filter @storycanvas/api test -- image-postprocess.spec.ts`.
