<div align="center">

![Pengu — AI Comic & Visual Storytelling Studio](./docs/assets/pengu-readme-banner.jpg)

# Pengu. — AI Comic & Visual Storytelling Studio

**Từ tín hiệu viral đa nền tảng đến bộ truyện tranh `1080×1350` sẵn sàng đăng tải trên Facebook, Instagram & TikTok.**

[![Live Demo](https://img.shields.io/badge/Live-pengu.io.vn-D9381E?style=flat-square)](https://pengu.io.vn)
[![Next.js 16](https://img.shields.io/badge/Frontend-Next.js_16_%2B_React_19-111111?style=flat-square&logo=next.js)](https://nextjs.org)
[![NestJS 12](https://img.shields.io/badge/Backend-NestJS_12_%2B_TypeScript-111111?style=flat-square&logo=nestjs)](https://nestjs.com)
[![Prisma 7](https://img.shields.io/badge/Database-PostgreSQL_17_%2B_Prisma_7-111111?style=flat-square&logo=prisma)](https://www.prisma.io)
[![BullMQ](https://img.shields.io/badge/Queue-BullMQ_%2B_Redis-111111?style=flat-square&logo=redis)](https://bullmq.io)
[![Status](https://img.shields.io/badge/Stage-Production_Core_Ready_(95%25)-2E7D32?style=flat-square)](#8-roadmap--b%C6%B0%E1%BB%9Bc-ti%E1%BA%BFp-theo-agent-harness--tool_call)

[Tổng quan](#-1-tổng-quan--giá-trị-cốt-lõi) •
[Pipeline E2E](#-2-end-to-end-production-pipeline) •
[Tính năng nổi bật](#-3-các-tính-năng-nổi-bật) •
[Kiến trúc & Tech Stack](#-4-kiến-trúc-hệ-thống--tech-stack) •
[Cài đặt nhanh](#-6-cài-đặt--chạy-local) •
[Roadmap](#-8-roadmap--bước-tiếp-theo-agent-harness--tool_call)

</div>

---

## 🎯 1. Tổng quan & Giá trị cốt lõi

**Pengu** (*StoryCanvas*) là một nền tảng sản xuất **truyện tranh ngắn & visual carousel** ứng dụng AI theo kiến trúc **Human-in-the-Loop (Hybrid Automation)**.

Thay vì phải làm thủ công qua 6–7 công cụ rời rạc (tìm ý tưởng → dịch & biên tập → chia khung kịch bản → viết prompt vẽ từng khung → ghép chữ tiếng Việt → xuất file & đăng bài), Pengu gom toàn bộ dây chuyền sản xuất nội dung vào **một phòng làm việc đồng nhất** theo phong cách thiết kế **Warm Archival Print / Editorial Darkroom**:

- **Cho nhà sáng tạo nội dung & đội ngũ media:** Rút ngắn thời gian làm một bộ truyện 6–12 slide từ hàng giờ xuống còn vài phút, hỗ trợ cả luồng **API tự động** lẫn luồng **$0 Web AI (Chrome Extension + Prompt Bridge)** không tốn chi phí sinh ảnh.
- **Cho đội ngũ kỹ thuật & nhà tuyển dụng:** Minh họa trọn vẹn kiến trúc **Modular Monolith (NestJS)** kết hợp **Event-Driven Queue (BullMQ/Redis)**, **Plugin Registry Pattern** (tách biệt hướng kể chuyện và phong cách vẽ), **Multi-Provider AI Fallback Cascade**, **Server-side Sharp + SVG Rendering** chuẩn dấu tiếng Việt, và **Meta Graph API Auto-Publishing** với token mã hóa **AES-256-GCM**.

> **Trạng thái dự án:** Toàn bộ 6 chặng sản xuất cốt lõi từ **Săn truyện → Chấm điểm & Dịch song ngữ → Chuyển thể 6 hướng kể chuyện → Sinh ảnh Hybrid → Render 1080×1350 → Tự động đăng Facebook/Instagram** đã hoàn thiện và chạy thực tế. Chặng cuối duy nhất đang nằm trên roadmap là lớp **Autonomous Agent Harness & `tool_call`** để tự động hóa hoàn toàn không cần chạm tay.

<!-- 📸 SCREENSHOT 01: Toàn cảnh Dashboard (01 Tổng quan) -->
> **📸 [CHỖ CHÈN ẢNH 01 — Dashboard Tổng quan]**
> Chụp toàn màn hình trang **01 Tổng quan** (nền Paper sáng hoặc Dark Ink, có linh vật Pengu nổi ở góc và các thẻ thống kê pipeline) → lưu tại `docs/assets/01-dashboard-overview.png` rồi thay dòng dưới thành:
> `![Pengu Dashboard Overview](./docs/assets/01-dashboard-overview.png)`

---

## 🔄 2. End-to-End Production Pipeline

Mỗi bộ truyện trong Pengu đi qua **6 chặng sản xuất có kiểm soát**, kết hợp xử lý bất đồng bộ qua **BullMQ** và các điểm duyệt biên tập linh hoạt:

```mermaid
flowchart LR
    A["01. Săn truyện đa kênh<br/>RSS · Reddit · YouTube<br/>Apify · Telegram · Webhook"] --> B["02. Chấm điểm & Dịch<br/>Hook / Visual / Emotion<br/>Đề xuất Direction + Số khung"]
    B --> C["03. Chuyển thể 6 Hướng<br/>6 Story Directions<br/>× ArtStyle Registry"]
    C --> D["04. Storyboard & Vẽ tranh<br/>Multi-Provider Image API<br/>hoặc Chrome Ext ($0 Web AI)"]
    D --> E["05. Render 1080×1350<br/>Sharp + SVG + Patrick Hand<br/>Borderless / Speech Bubble"]
    E --> F["06. Xuất bản đa kênh<br/>ZIP Export<br/>Meta FB/IG Auto-Publish"]

    style A fill:#FAF7F2,stroke:#111111,stroke-width:1.5px,color:#111111
    style B fill:#FAF7F2,stroke:#111111,stroke-width:1.5px,color:#111111
    style C fill:#FAF7F2,stroke:#D9381E,stroke-width:2px,color:#111111
    style D fill:#FAF7F2,stroke:#111111,stroke-width:1.5px,color:#111111
    style E fill:#FAF7F2,stroke:#111111,stroke-width:1.5px,color:#111111
    style F fill:#111111,stroke:#111111,stroke-width:1.5px,color:#FAF7F2
```

| Chặng | Đầu vào | Xử lý cốt lõi | Đầu ra |
| :--- | :--- | :--- | :--- |
| **01. Săn truyện** | RSS, Reddit, YouTube, Apify, Telegram, Webhook | Thu thập bất đồng bộ, lọc trùng 3 lớp (URL sạch + SHA-256 + Jaccard) | Ứng viên trong Hộp duyệt (`PENDING`) |
| **02. Đánh giá & Dịch** | Ứng viên thô (tiếng Anh / Việt) | AI chấm điểm `0–100`, gợi ý Top-2 hướng kể chuyện & số khung tối ưu, dịch song ngữ chia chunk | Truyện chuẩn hóa trong Kho truyện |
| **03. Thiết lập sáng tạo** | Truyện gốc đã duyệt | Chọn **Hướng kể chuyện (Direction)** độc lập với **Phong cách vẽ (ArtStyle)** | Cấu hình chuyển thể chuẩn format |
| **04. Kịch bản & Vẽ tranh** | Bản thảo + Direction + ArtStyle | Sinh Storyboard (API hoặc Copy Prompt + Nhập JSON), tạo ảnh qua API Cascade hoặc Chrome Extension | Bộ ảnh gốc cho từng khung tranh |
| **05. Render chữ & Bố cục** | Ảnh từng khung + Lời thoại / Dẫn chuyện | Sharp + SVG ép chữ tiếng Việt không lỗi dấu (`Patrick Hand`), hỗ trợ chế độ Doodle không viền | Bộ slide `1080×1350` (4:5) sắc nét |
| **06. Xuất bản** | Bộ slide hoàn chỉnh + Caption | Tải gói `.zip` hoặc đăng/lên lịch trực tiếp lên Facebook Page & Instagram Business | Bài đăng đã xuất bản + lịch sử audit |

---

## ✨ 3. Các tính năng nổi bật

### 3.1. Săn truyện đa kênh & Trend Radar (`02 Săn truyện`)
Hệ thống thu thập tín hiệu nội dung thông minh, tổ chức gọn gàng thành 3 không gian: **Hộp duyệt (Inbox)**, **Trend Radar** và **Kho nguồn (Sources)**:
- **Đa dạng nguồn dữ liệu:**
  - **RSS & Blog:** Tự động bóc tách bài viết sạch bằng Mozilla Readability / Jina Reader.
  - **Reddit Collector:** Đọc JSON API kèm cơ chế tự động fallback sang **Arctic Shift** khi Reddit chặn IP/404.
  - **YouTube Intelligence:** Săn top bình luận giàu cảm xúc dưới các MV nhạc buồn (*YouTube Data API v3*) và bóc tách lời kể từ video Radio/Podcast (*pure-fetch CC transcript*).
  - **Apify Async Viral Discovery:** Chạy Actor bất đồng bộ (Webhook + Polling) cho 3 kịch bản: *Facebook Confession*, *TikTok/Instagram Trend & Hook Radar*, và *Competitor Outlier Radar* (phát hiện bài nổ view `>= 2.5×` mức trung vị).
  - **Cổng Ingest mở rộng:** Webhook API-Key (`n8n`, iOS Shortcuts) và **Telegram Bot trực tiếp** (gửi link/tin nhắn vào chat để đẩy thẳng về Hộp duyệt).
  - **Story Seed Matrix Studio:** Sinh ý tưởng gốc theo ma trận chủ đề × bối cảnh × cảm xúc.
- **Lọc trùng 3 lớp (3-Layer Deduplication):** Chuẩn hóa URL → Hash nội dung SHA-256 → So khớp độ tương đồng tiêu đề Jaccard, đảm bảo Hộp duyệt không bao giờ bị rác.

<!-- 📸 SCREENSHOT 02: Hộp duyệt Săn truyện & Trend Radar -->
> **📸 [CHỖ CHÈN ẢNH 02 — Săn truyện: Hộp duyệt & Trend Radar]**
> Chụp 1 ảnh tab **Hộp duyệt** (hiển thị danh sách ứng viên + điểm AI + đề xuất hướng kể chuyện) và 1 ảnh tab **Trend Radar** (giao diện 2 cột danh sách Run bên trái + thẻ phân tích View/Share/Hook bên phải) → lưu tại:
> - `docs/assets/02-discovery-inbox.png`
> - `docs/assets/03-trend-radar.png`

---

### 3.2. Chấm điểm AI, Đề xuất Hướng kể chuyện & Dịch song ngữ có kiểm soát
- **AI Scoring hiệu chuẩn (`0–100`):** Đánh giá 3 trục *Hook (Độ cuốn mở đầu)*, *Visual (Tiềm năng hình ảnh)*, *Emotion (Chiều sâu cảm xúc)* kèm lý do ngắn gọn.
- **Advisory Direction & Panel Recommendation:** Tự động chấm `fitScore` và đề xuất Top-2 hướng kể chuyện kèm số khung tranh lý tưởng (`recommendedPanels`), có cơ chế heuristic `0ms` dự phòng nếu chưa gọi LLM. Người dùng luôn là người ra quyết định cuối cùng.
- **Bàn duyệt dịch song ngữ (Side-by-Side Bilingual Review):** Dịch các truyện tiếng Anh dài bằng kỹ thuật chia chunk giữ nguyên mạch cảm xúc; lưu bản dịch tách biệt hoàn toàn với bản gốc và yêu cầu xác nhận bản quyền trước khi đưa vào sản xuất.

<!-- 📸 SCREENSHOT 03: Bàn duyệt dịch song ngữ & Đề xuất Direction -->
> **📸 [CHỖ CHÈN ẢNH 03 — Bàn duyệt dịch song ngữ]**
> Chụp màn hình chi tiết một ứng viên tiếng Anh đã dịch xong (hiển thị 2 cột Gốc ↔ Bản dịch tiếng Việt + badge gợi ý Direction & số khung) → lưu tại `docs/assets/04-bilingual-review.png`.

---

### 3.3. Kiến trúc Sáng tạo 2 Lớp: `6 Story Directions × ArtStyles`
Một điểm nhấn kiến trúc quan trọng của Pengu là **tách biệt hoàn toàn (decouple)** giữa **Cách kể chuyện (Direction)** và **Phong cách mỹ thuật (ArtStyle)** thông qua `DirectionRegistry` dạng plugin:

| Story Direction | Đặc trưng kể chuyện | Phong cách vẽ tiêu biểu |
| :--- | :--- | :--- |
| **1. `CHARACTER_COMIC`** | Giữ nhất quán ngoại hình nhân vật qua nhiều khung thoại | Nét vẽ tay đời thường, Màu nước loang, Anime/Slice-of-life |
| **2. `SYMBOLIC_ABSTRACT`** | Mỗi khung là một ẩn dụ thị giác tối giản, không cần khóa nhân vật | **Doodle 1 Màu Điểm Nhấn** (nét mực đen + 1 màu nhấn đỏ/vàng trên nền trắng), Chì than giấy nhám |
| **3. `POV_FIRST_PERSON`** | Góc nhìn thứ nhất nhập vai (đôi tay, màn hình điện thoại, khung cửa sổ) | Nét vẽ tay đời thường, Chì than, Màu nước |
| **4. `SINGLE_OBJECT_TIMELINE`** | Kể chuyện qua sự thay đổi của một vật kỷ niệm theo thời gian | Màu nước loang, Doodle tối giản |
| **5. `TEXT_MESSAGE_DIARY`** | Nhật ký tin nhắn / lá thư chưa gửi xen kẽ khung minh họa tâm trạng | Doodle tối giản, Chì than giấy nhám |
| **6. `LISTICLE_HEALING`** | Chuỗi bài học / điều chữa lành theo nhịp liệt kê ngắn gọn | Doodle 1 Màu Điểm Nhấn, Màu nước loang |

Mỗi `ArtStyle` khai báo danh sách `supportedDirections` nên việc mở rộng hướng kể chuyện thứ 7, thứ 8 sau này chỉ cần đăng ký thêm một plugin mới mà không phải sửa lõi hệ thống.

<!-- 📸 SCREENSHOT 04: Chọn Hướng kể chuyện & Phong cách trong Chi tiết Truyện -->
> **📸 [CHỖ CHÈN ẢNH 04 — Bộ chọn 6 Hướng kể chuyện × Phong cách]**
> Chụp màn hình tạo Comic từ Kho truyện (có thẻ 6 Direction, badge AI gợi ý `fitScore` + số khung đề xuất, và danh sách ArtStyle tự lọc theo Direction) → lưu tại `docs/assets/05-direction-style-picker.png`.

---

### 3.4. Điều phối AI Hybrid: API Cascade + `$0` Web AI Bridge (Chrome Extension)
Pengu được thiết kế thực dụng để tối ưu chi phí vận hành mà vẫn linh hoạt tối đa:
- **Multi-Provider LLM Router:** Hỗ trợ chuyển đổi mượt giữa **Google Gemini**, **OpenAI-compatible API** (như `FIT-AI Qwen-27B` nội bộ), và bộ Fallback nội sinh.
- **Không ép gọi API tự động ở Storyboard:** Người dùng chọn giữa **Gọi API trực tiếp** hoặc **Copy Prompt → dán vào ChatGPT/Gemini Web → Nhập JSON Storyboard** (tích hợp bộ parse JSON chịu lỗi + Zod coercion chống hỏng format từ LLM).
- **Multi-Provider Image API Cascade:** Tự động thử lần lượt Cloudflare Flux → HuggingFace → Together → Pollinations → Gemini / OpenAI khi một nhà cung cấp hết hạn mức.
- **Chrome Extension Bridge (`tools/web-ai-assistant-extension`):** Tiện ích trình duyệt tự động kết nối giữa giao diện Pengu và tab Gemini/ChatGPT Web để nạp prompt, nhận ảnh AI sinh ra và **đẩy ngược thẳng về đúng khung tranh trên Pengu với chi phí $0**.
- **2 chế độ xử lý chữ:** Cho phép chỉnh sửa lời thoại trực tiếp ở bước Vẽ tranh, hoặc bật tùy chọn nhúng chữ thẳng vào prompt để AI vẽ luôn chữ (bỏ qua bước render hậu kỳ).

<!-- 📸 SCREENSHOT 05: Xưởng Comic (Storyboard / Vẽ tranh / Extension Bridge) -->
> **📸 [CHỖ CHÈN ẢNH 05 — Xưởng Comic & Chrome Extension Bridge]**
> Chụp giao diện **04 Xưởng Comic** hiển thị danh sách khung tranh, nút Sửa lời, nút Copy Prompt / Nhập JSON, và thanh điều khiển kết nối Chrome Extension → lưu tại `docs/assets/06-comic-workspace.png`.

---

### 3.5. Server-Side Comic Renderer (`Sharp + SVG`) & Chuẩn tiếng Việt
- **Xuất ảnh chuẩn mạng xã hội:** Tự động dàn trang ở độ phân giải `1080×1350` (tỷ lệ 4:5 tối ưu hiển thị dọc trên Facebook, Instagram, TikTok Carousel), hỗ trợ thêm bố cục cuộn dọc (Vertical Strip) và lưới `2×2`.
- **Chữ viết tay tiếng Việt chuẩn dấu:** Đóng gói sẵn font `PatrickHand-Regular.ttf` ngay trong Docker image (`fontconfig`), loại bỏ hoàn toàn lỗi vỡ dấu tiếng Việt trên Linux container.
- **Chế độ Borderless Whitespace-Preserving (cho Symbolic Doodle):** Tự động đặt chữ vào vùng trắng (`TEXT_TOP` / `TEXT_CENTER` / `TEXT_BOTTOM`) không đóng khung cứng, không phóng nhỏ méo tranh.
- **Quản lý phiên bản & dọn rác thông minh:** Tự đồng bộ ảnh bìa khi re-render phiên bản mới và dọn dẹp file mồ côi trên Object Storage (S3/MinIO/R2).

<!-- 📸 SCREENSHOT 06: Thành phẩm thực tế 1080x1350 (Character Comic & Symbolic Doodle) -->
> **📸 [CHỖ CHÈN ẢNH 06 — Bộ slide thành phẩm `1080×1350`]**
> Ghép hoặc chèn 2–3 slide thành phẩm thực tế đẹp nhất của bạn (1 bộ **Character Comic** và 1 bộ **Symbolic Abstract Doodle** có chữ tiếng Việt viết tay) → lưu tại:
> - `docs/assets/07-sample-output-character.png`
> - `docs/assets/08-sample-output-doodle.png`

---

### 3.6. Xuất bản đa kênh (ZIP + Meta Graph API) & Linh vật Pengu tương tác
- **Meta Auto-Publish & Native Scheduling:** Kết nối trực tiếp **Facebook Page** (đăng bài nhiều ảnh) và **Instagram Business** (Carousel tối đa 10 ảnh) qua Meta Graph API v21+, hỗ trợ đăng ngay hoặc hẹn giờ native, theo dõi trạng thái qua BullMQ và mã hóa toàn bộ Access Token bằng **AES-256-GCM**.
- **Event-Driven Pengu Mascot:** Linh vật chim cánh cụt Pengu có thể kéo-thả tự do trên màn hình, tự động đổi biểu cảm và lời thoại theo từng sự kiện hoàn thành trong pipeline (săn truyện xong, dịch xong, render xong, đăng bài thành công...).

<!-- 📸 SCREENSHOT 07: Bảng Xuất bản Meta FB/IG & Linh vật Pengu -->
> **📸 [CHỖ CHÈN ẢNH 07 — Xuất bản Facebook/Instagram & Mascot Pengu]**
> Chụp màn hình modal/panel **Xuất bản** (hiển thị tài khoản FB/IG đã kết nối, preview caption + lịch sử đăng) và góc màn hình có linh vật Pengu đang hiện lời thoại → lưu tại `docs/assets/09-publish-and-mascot.png`.

---

## 🏗️ 4. Kiến trúc hệ thống & Tech Stack

### Sơ đồ triển khai (Production Topology)

```mermaid
flowchart TB
    subgraph Client["Frontend & Browser"]
        WEB["Next.js 16 + React 19 + Tailwind v4<br/>(Vercel — pengu.io.vn)"]
        EXT["Chrome Extension Bridge<br/>(Gemini / ChatGPT Web $0 Art)"]
    end

    subgraph Core["Backend Modular Monolith (Render Docker)"]
        API["NestJS 12 REST API + Swagger<br/>(Prisma 7 + Sharp/SVG Renderer)"]
        WORKER["BullMQ Workers<br/>(Discovery · Adapt · Render · Publish)"]
    end

    subgraph Data["Data & External Services"]
        PG[("PostgreSQL 17<br/>(Supabase)")]
        REDIS[("Redis<br/>(Upstash)")]
        S3[("Object Storage<br/>(Supabase S3 / R2 / MinIO)")]
        AI["AI Providers<br/>(Gemini · FIT-AI Qwen · Flux/HF)"]
        META["Meta Graph API<br/>(Facebook Page & Instagram)"]
        APIFY["Apify Cloud Actors<br/>(TikTok · IG · FB Viral)"]
    end

    WEB <-->|REST / JSON| API
    EXT <-->|Direct Upload / Sync| API
    API <--> PG
    API <--> REDIS
    API <--> S3
    WORKER <--> REDIS
    WORKER <--> PG
    WORKER <--> S3
    WORKER --> AI
    WORKER --> META
    WORKER <-->|Async Run + Webhook| APIFY
```

### Tech Stack chi tiết

| Lớp | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 | Giao diện Editorial Darkroom/Paper, quản lý state & polling pipeline |
| **Backend** | NestJS 12, TypeScript, Zod, Class-Validator, Swagger/OpenAPI | Modular Monolith API (`/api/v1/*`), validation, bảo mật & orchestration |
| **Database** | PostgreSQL 17, Prisma 7 ORM | Lưu trữ nguồn săn, ứng viên, bản dịch, truyện, phiên bản comic, publish logs |
| **Async Queue** | BullMQ + Redis (Upstash / Local Docker) | Xử lý tác vụ nặng không nghẽn request (crawl, dịch, vẽ, render, đăng bài) |
| **Media & Render** | Sharp, SVG Compositing, `PatrickHand-Regular.ttf`, Archiver (ZIP) | Dàn trang `1080×1350`, nhúng chữ tiếng Việt, nén gói xuất bản |
| **Storage** | Pluggable Storage Driver (`Local`, `MinIO`, `Supabase S3`, `Cloudflare R2`) | Lưu trữ ảnh gốc, ảnh render, style reference và file xuất |
| **Automation Bridge** | Chrome Extension (Manifest V3) | Cầu nối tương tác với Gemini / ChatGPT Web cho luồng sinh ảnh `$0` |
| **Testing & Quality** | Vitest (37 unit tests), Strict TypeScript (`tsc --noEmit`) | Kiểm thử collector, renderer, storage, social publisher & core ops |

---

## 📁 5. Cấu trúc Monorepo

```text
story-canvas/
├── apps/
│   ├── web/                          # Next.js 16 Frontend (App Router, Editorial UI, Mascot System)
│   └── api/                          # NestJS 12 Backend
│       ├── prisma/                   # Prisma 7 schema & migrations
│       └── src/
│           ├── core/                 # Config, Logger, Prisma, Storage (Local/S3/R2), Crypto (AES-256-GCM)
│           └── modules/
│               ├── ai/               # Multi-provider LLM & Image Router + Prompt Engineering
│               ├── discovery/        # RSS, Reddit, YouTube, Apify, Telegram, Webhook, Scoring, Translate
│               ├── stories/          # Kho truyện & quản lý bản thảo
│               ├── comics/           # 6-Direction Registry, Adaptation, Storyboard, Versioning
│               ├── art-styles/       # Quản lý phong cách vẽ & mapping supportedDirections
│               ├── renderer/         # Sharp + SVG 1080x1350 Renderer + Bundled Vietnamese Fonts
│               ├── export/           # Đóng gói ZIP & tải xuống
│               └── publish/          # Meta OAuth, Facebook Page & Instagram Carousel Auto-Publish
├── tools/
│   └── web-ai-assistant-extension/   # Chrome Extension (MV3) cầu nối Gemini / ChatGPT Web
├── docs/                             # Tài liệu kiến trúc, pipeline, plans, issues & assets
├── docker-compose.yml                # Hạ tầng local: PostgreSQL 17 + Redis + MinIO
└── Dockerfile                        # Multi-stage Docker build (node:22-bookworm-slim + fontconfig)
```

---

## 🚀 6. Cài đặt & Chạy Local

### Yêu cầu môi trường
- **Node.js** `>= 22.12`
- **pnpm** `10.x` (`corepack enable`)
- **Docker Desktop** (để chạy PostgreSQL, Redis, MinIO ở local)

### Các bước khởi chạy

```bash
# 1. Cài đặt dependencies toàn monorepo
pnpm install

# 2. Khởi động hạ tầng local (PostgreSQL, Redis, MinIO)
pnpm infra:up

# 3. Cấu hình biến môi trường
# Sao chép file mẫu và điền các key cần thiết (DATABASE_URL, REDIS_URL, AI keys...)
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# 4. Generate Prisma Client và chạy database migrations
pnpm db:generate
pnpm db:migrate

# 5. Chạy đồng thời Backend (cổng 4000) và Frontend (cổng 3000) trên 2 terminal
pnpm dev:api
pnpm dev:web
```

- **Web Studio:** `http://localhost:3000`
- **API & Swagger Docs:** `http://localhost:4000/api/docs`

### Kiểm thử & Typecheck

```bash
# Chạy unit tests backend (37 tests — Discovery, Renderer, Storage, Publish, Core)
pnpm test:unit:api

# Kiểm tra kiểu dữ liệu toàn dự án
pnpm typecheck:api
pnpm typecheck:web
```

<details>
<summary><strong>🔑 Danh sách biến môi trường chính (nhấn để mở rộng)</strong></summary>

| Nhóm | Biến môi trường tiêu biểu | Ghi chú |
| :--- | :--- | :--- |
| **Core & DB** | `DATABASE_URL`, `REDIS_URL`, `PORT` | PostgreSQL & Redis (hỗ trợ Supabase / Upstash) |
| **Storage** | `STORAGE_DRIVER` (`local` \| `s3`), `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Mặc định `local` khi dev, `s3` cho Supabase/R2/MinIO |
| **AI Text & Image** | `GEMINI_API_KEY`, `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_MODEL`, `CF_ACCOUNT_ID`, `CF_API_TOKEN` | Hỗ trợ chạy hoàn toàn miễn phí qua FIT-AI / Chrome Extension |
| **Discovery** | `YOUTUBE_API_KEY`, `APIFY_API_TOKEN`, `APIFY_WEBHOOK_SECRET`, `TELEGRAM_BOT_TOKEN`, `INGEST_API_KEY` | Chỉ cần điền cho các kênh bạn bật sử dụng |
| **Meta Publish** | `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY` | Dùng cho tính năng tự động đăng Facebook/Instagram |

</details>

---

## 📸 7. Checklist ảnh chụp màn hình cần bổ sung

> 💡 *Ghi chú dành cho chủ dự án:* Khi chụp màn hình xong, bạn chỉ cần lưu ảnh vào thư mục `docs/assets/` theo đúng tên file dưới đây và thay thế các khối blockquote `📸 [CHỖ CHÈN ẢNH ...]` ở trên thành cú pháp `![Mô tả](./docs/assets/<tên-file>)`, sau đó có thể xóa mục 7 này trước khi public portfolio.

| STT | Tên file trong `docs/assets/` | Nội dung nên chụp | Tỷ lệ gợi ý |
| :---: | :--- | :--- | :---: |
| 01 | `pengu-readme-banner.jpg` | ✅ **Đã tạo sẵn** — Banner tổng quan kiến trúc & pipeline | `16:9` |
| 02 | `01-dashboard-overview.png` | Trang `01 Tổng quan` (Paper theme + Mascot Pengu) | `16:9` |
| 03 | `02-discovery-inbox.png` | Trang `02 Săn truyện` → Tab Hộp duyệt (có điểm AI & badge) | `16:9` |
| 04 | `03-trend-radar.png` | Trang `02 Săn truyện` → Tab Trend Radar (layout 2 cột) | `16:9` |
| 05 | `04-bilingual-review.png` | Bàn duyệt dịch song ngữ (Gốc ↔ Tiếng Việt) | `16:9` |
| 06 | `05-direction-style-picker.png` | Bộ chọn 6 Story Directions × ArtStyle (có gợi ý AI) | `16:9` |
| 07 | `06-comic-workspace.png` | Trang `04 Xưởng Comic` (Storyboard + ảnh vẽ + Extension) | `16:9` |
| 08 | `07-sample-output-character.png` | 2–3 slide thành phẩm `1080×1350` hướng Character Comic | `16:9` (ghép ngang) |
| 09 | `08-sample-output-doodle.png` | 2–3 slide thành phẩm `1080×1350` hướng Symbolic Doodle | `16:9` (ghép ngang) |
| 10 | `09-publish-and-mascot.png` | Panel xuất bản Meta FB/IG + linh vật Pengu đang thoại | `16:9` |

---

## 🗺️ 8. Roadmap — Bước tiếp theo: Agent Harness & `tool_call`

Hiện tại toàn bộ nền tảng sản xuất (Discovery, Scoring, Translation, 6-Direction Engine, Hybrid Art, Sharp Renderer, Meta Auto-Publish) đã sẵn sàng vận hành. Giai đoạn tiếp theo tập trung vào **lớp tự động hóa hoàn toàn (Full Autonomy)**:

- [ ] **Autonomous Agent Harness & `tool_call` Orchestrator:**
  - Xây dựng Agent Loop có khả năng tự gọi các tool nội bộ (`run_discovery`, `score_and_select_candidate`, `translate_story`, `pick_direction_and_style`, `generate_storyboard`, `dispatch_art_generation`, `render_slides`, `schedule_meta_publish`).
  - Hỗ trợ chế độ chạy **Unattended Daily Pipeline** (tự săn tin → chọn bài điểm cao nhất → sản xuất trọn bộ → xếp hàng chờ duyệt 1-click hoặc tự động lên lịch đăng) kèm guardrail kiểm soát ngân sách API và chất lượng đầu ra.
- [ ] **AI Prompt Quality Phase B:**
  - `Storyboard Linter` (tự phát hiện lỗi lặp nhịp, câu thoại quá dài, thiếu khoảng thở trước khi vẽ).
  - `Platform-Specific Caption & Hook A/B Generator` (tối ưu caption riêng cho Facebook, Instagram và TikTok).
  - `Story Rewrite Coach` (tự động nâng cấp hook mở đầu cho bản thảo điểm trung bình).
- [ ] **Multi-Tenant & Workspace RBAC:** Phân quyền nhiều tài khoản creator và quản lý quota theo workspace.

---

## 📚 9. Tài liệu kỹ thuật liên quan

- **Kiến trúc & Schema:** [Architecture & Monorepo](./docs/overview/architecture-and-monorepo.md) • [Database Schema](./docs/overview/database-schema.md) • [Queue & Worker Lifecycle](./docs/flow/queue-and-worker-lifecycle.md)
- **Pipeline & Tính năng:** [E2E Flow & Status](./docs/pipeline/e2e-flow-and-status.md) • [Pengu Mascot System](./docs/features/pengu-mascot-system.md)
- **Các bản thiết kế lớn (Plans):**
  - [Multi-Direction Storytelling Architecture](./docs/plans/multi-direction-storytelling-architecture-plan.md)
  - [Apify Viral Discovery & Trend Remix](./docs/plans/stage-1-apify-viral-discovery-and-trend-remix-plan.md)
  - [Meta Auto-Publish Plan](./docs/plans/phase-1-meta-auto-publish-plan.md)
  - [AI Prompt Quality Upgrade Plan](./docs/plans/ai-prompt-quality-upgrade-plan.md)
- **Triển khai Production:** [Render + Upstash + R2/Supabase Guide](./docs/deploy/render-upstash-r2-guide.md)
