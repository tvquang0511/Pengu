# Pipeline — Quy Trình Sản Xuất & Kiểm Duyệt

[← Quay lại Trang chủ Wiki](../README.md)

---

## 1. Sơ Đồ Pipeline Tổng Thể (5 Chặng & 5 Checkpoints)

```mermaid
flowchart TD
    subgraph Stage1["Chặng 1: Content Intelligence (Đầu vào)"]
        direction TB
        N1["Thu thập RSS Feeds / Batch URLs"] --> N2["Làm sạch HTML & Khử trùng lặp (URL + SHA-256)"]
        N2 --> N3["AI Chấm điểm 0–100 (Hook, Visual, Emotion)"]
    end

    CP1(["👤 Checkpoint #1: Duyệt bài viết trong Discovery Inbox"])

    subgraph Stage2["Chặng 2: Story Adaptation Engine"]
        direction TB
        N4["AI Phân tích truyện (Opening Hook, Conflict, Ending)"] --> N5["Trích xuất Emotional Beats & Hồ sơ Nhân vật"]
    end

    CP2(["👤 Checkpoint #2: Sửa kịch bản & Duyệt trạng thái READY"])

    subgraph Stage3["Chặng 3: Storyboard Engine"]
        direction TB
        N6["AI Chia 10–20 Panels (Góc máy, Bối cảnh, Lời dẫn)"] --> N7["Tạo lời thoại tiếng Việt (<=120 ký tự) & Gán nhân vật"]
    end

    CP3(["👤 Checkpoint #3: Sửa thoại trên Editor, Versioning & Chốt Panels"])

    subgraph Stage4["Chặng 4: Image Generation Engine"]
        direction TB
        N8["Tạo Character Reference Sheet"] --> N9["Prompt Builder (Khóa ArtStyle + Nhân vật + No-Text)"]
        N9 --> N10["Sinh ảnh độc lập cho từng Panel"]
    end

    CP4(["👤 Checkpoint #4: Duyệt ảnh / Regenerate riêng từng Panel lỗi"])

    subgraph Stage5["Chặng 5: Comic Rendering & Social Export"]
        direction TB
        N11["Chọn bố cục (Carousel 1080x1350 / Grid 2x2 / Vertical)"] --> N12["SVG + Sharp vẽ khung & Bong bóng thoại tiếng Việt"]
    end

    CP5(["👤 Checkpoint #5: Xem trước, Tải PNG & Duyệt Xuất Bản (APPROVED)"])

    Stage1 --> CP1
    CP1 -->|"Chọn & Chuyển thể"| Stage2
    Stage2 --> CP2
    CP2 -->|"Tạo Comic"| Stage3
    Stage3 --> CP3
    CP3 -->|"Sinh ảnh"| Stage4
    Stage4 --> CP4
    CP4 -->|"Render PNG"| Stage5
    Stage5 --> CP5
```

---

## 2. Chi Tiết 5 Điểm Kiểm Duyệt (Human-in-the-Loop)

| Checkpoint | Giai đoạn | Hành động của con người | Tác động hệ thống |
| :--- | :--- | :--- | :--- |
| **Checkpoint #1** | Discovery Inbox | Lọc điểm AI, chọn bài viết hay hoặc bấm Bỏ qua | `APPROVED` tự đẩy sang Story Adaptation; `REJECTED` chuyển `ARCHIVED` |
| **Checkpoint #2** | Story Adaptation | Sửa `Opening Hook`, `Summary`, `Core Conflict`, `Ending`, `Beats` | Lưu bản sửa tay và chuyển `StoryStatus = READY` |
| **Checkpoint #3** | Storyboard Editor | Sửa mô tả cảnh, góc máy, lời dẫn, câu thoại tiếng Việt | Tạo `ComicVersion` mới hoặc chốt `PanelStatus = APPROVED` |
| **Checkpoint #4** | Image Review | Kiểm tra ảnh nhân vật mẫu & từng panel; bấm `Regenerate` nếu lỗi | Chỉ vẽ lại đúng 1 panel được chọn; chọn asset chuẩn (`isSelected = true`) |
| **Checkpoint #5** | Final Export | Kiểm tra chính tả tiếng Việt & bố cục trên ảnh `1080x1350` | Render lại tức thì (0đ AI), tải file PNG & chuyển `ComicStatus = APPROVED` |

---

## 3. Ba Nguyên Tắc Chất Lượng Cốt Lõi Trong Pipeline

1. **Giữ nhất quán nhân vật (Character Consistency):**
   * Ngoại hình (`hairStyle`, `distinctiveFeatures`) và trang phục (`top`, `bottom`, `colors`) được cấu trúc hóa trong bảng `Character` và tạo ảnh chuẩn `CharacterReference` trước khi vẽ hàng loạt.
   * `PromptBuilderService` luôn tiêm thông số cố định này vào prompt của mọi panel mà nhân vật xuất hiện.
2. **Tách rời chữ tiếng Việt khỏi AI vẽ tranh (Text Rendering Separation):**
   * Mọi prompt vẽ ảnh đều khóa quy tắc `Strictly NO text, NO speech bubbles, NO letters`.
   * Chữ tiếng Việt có dấu được render bằng **SVG + Sharp** ở chặng cuối, đảm bảo không bao giờ bị lỗi font hay sai chính tả.
3. **Cô lập lỗi & Tối ưu chi phí (Per-Panel Isolation):**
   * Khi 1 panel trong bộ 15 panels bị vẽ lỗi, chỉ enqueue lại đúng 1 job cho panel đó (`POST /panels/:id/regenerate`), không chạy lại toàn bộ Comic.
