# Image Generation & Comic Rendering Engine

[← Features](./README.md) | [Trang chủ Wiki](../README.md)

---

## 1. Giữ Nhất Quán Nhân Vật & Sinh Ảnh (`ImagesModule`)

### 1.1. Prompt Builder (`PromptBuilderService`)
* **Character Reference Sheet (`buildCharacterSheetPrompt`):** Ghép `ArtStyle.basePrompt` + `Character.appearance` + `Character.clothing` để tạo ảnh nhân vật chuẩn trên nền trắng.
* **Panel Artwork (`buildPanelPrompt`):** Ghép `ArtStyle.basePrompt` + ngoại hình/trang phục cố định của từng `PanelCharacter` + `Panel.sceneDescription` + `cameraAngle` + khóa quy tắc **`Strictly NO text, NO speech bubbles, NO letters`**.

### 1.2. Image Providers & Fallback (`ImageGenerationService`)
1. **`GeminiImageProvider` (`gemini-2.5-flash-image`):** Gọi native `:generateContent` (hỗ trợ đính kèm `referenceImageBuffers` để tham chiếu nhân vật).
2. **`OpenAiImageProvider` (`gpt-image-1`):** Gọi `/v1/images/generations`.
3. **`FallbackSvgImageProvider` (`0đ`):** Khi API key chưa bật Billing hoặc gặp lỗi mạng/429, tự động tạo bản vẽ nhân vật nét tay tối giản bằng **SVG → PNG (Sharp)** để không làm gián đoạn pipeline.

### 1.3. Per-Panel Regeneration & Cost Tracking
* Mỗi panel được chạy như một job độc lập trong queue `image-generation`.
* Khi 1 panel bị lỗi, gọi `POST /api/v1/panels/:id/regenerate` chỉ vẽ lại đúng panel đó; mọi lịch sử ảnh (`v1`, `v2`...) được giữ lại và có thể chọn lại bằng `POST /api/v1/panels/:id/select-asset`.
* Mỗi lần vẽ đều lưu `GenerationJob` (`provider`, `modelName`, `prompt`, `attemptNumber`, `estimatedCost`, `actualCost`, `providerRequestId`).

---

## 2. Ghép Trang & Chèn Chữ Tiếng Việt (`ComicRendererService`)

```mermaid
flowchart LR
    A["Ảnh Panel PNG (./storage)"] --> B["Resize & Fit vào Slot"]
    P["Narration + Dialogue (Tiếng Việt)"] --> C["Dựng Overlay SVG<br/>(Word-wrap, Khung nét tay, Bong bóng thoại)"]
    B --> D["Sharp Composite<br/>(Canvas 1080x1350 + Footer)"]
    C --> D
    D --> E["Xuất file PNG hoàn chỉnh<br/>(AssetType = COMIC_PAGE)"]
```

### Ba chế độ bố cục (`layoutMode`)
* **`CAROUSEL`:** 1 panel / trang `1080x1350` (tối ưu cho truyện dài **10–20 panels** đăng TikTok / Instagram / Facebook).
* **`GRID`:** 4 panels / trang (lưới 2x2).
* **`VERTICAL`:** 2 panels xếp dọc / trang.

> [!TIP]
> Vì chữ tiếng Việt nằm ở lớp SVG riêng biệt, khi người dùng sửa chính tả câu thoại trên Dashboard và bấm **Render Comic PNG** lại, quá trình chỉ mất **< 2 giây** và tốn **0đ chi phí AI**.
