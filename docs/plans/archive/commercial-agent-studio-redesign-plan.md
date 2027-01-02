# Kế hoạch Thiết kế lại `07 Agent` theo Chuẩn Sản phẩm Thương mại (Commercial Agent Studio & SaaS Plan)

> **Mục tiêu:** Chuyển đổi màn hình `07 Autopilot` (hiện đang mang tính chất *Developer Debug Console*) thành **`07 Agent` — Studio Trợ lý Sản xuất Truyện tranh Thương mại**. Người dùng phổ thông (chủ fanpage, content creator, agency) có thể giao việc bằng ngôn ngữ tự nhiên, theo dõi sản phẩm hình thành trực quan ngay trên màn hình (Live Artifact Preview), chat chỉ đạo sửa từng khung/caption tại chỗ, và vận hành tự động hàng ngày mà **không bao giờ phải chạm vào UUID, JSON, `tool_call` hay biểu thức Cron**.

---

## 1. Chẩn đoán Hiện trạng & Nguyên tắc Thiết kế Thương mại

### 1.1. Bảng chuyển đổi Trải nghiệm (Từ Kỹ thuật → Sản phẩm Thương mại)

| Điểm nghẽn ở bản `Autopilot` hiện tại | Thiết kế mới ở bản `07 Agent` Thương mại |
| :--- | :--- |
| Tên mục **`07 Autopilot`** xa lạ, thiên về kỹ thuật | Đổi thành **`07 Agent`** xuyên suốt `TopNav`, tiêu đề và tài liệu |
| Form khởi tạo bắt chọn `goalType`, dán **`Story ID (UUID)`** | **1 Ô lệnh ngôn ngữ tự nhiên** + **Bộ chọn truyện có tìm kiếm theo tên/điểm** + nhận trực tiếp văn bản/link dán vào ô chat |
| Thuật ngữ nội bộ: `COPILOT_CHECKPOINTS`, `SEMI_AUTO_PUBLISH_GATE`, `WAITING_ASYNC` | Ngôn ngữ đời thường: **`Làm cùng tôi`**, **`Tự làm trọn gói`**, **`Tự động hoàn toàn`**, trạng thái **`Đang vẽ 5/8 khung tranh...`** |
| Cột phải chỉ hiện danh sách `tool_call` & JSON khô khan; muốn xem truyện phải mở tab khác | **Split Studio 2 Cột:** Cột trái là **Hội thoại & Tiến độ**, Cột phải là **Bàn Xem Trước Trực Tiếp** (`Bản thảo` · `Storyboard` · `Slides 1080×1350` · `Mockup Bài đăng MXH`) |
| Giao tiếp 1 chiều: chỉ có nút cứng `Duyệt` hoặc `Từ chối` | **Chat chỉ đạo sửa trực tiếp (Conversational Steering):** Gõ *"Sửa câu kết khung 8 ấm hơn"* hoặc *"Vẽ lại khung 4"* → Agent tự sửa và cập nhật bản xem trước ngay tại chỗ |
| Lịch định kỳ bắt gõ chuỗi `0 8 * * *` | **Bộ chọn lịch trực quan:** Chọn `Mỗi ngày` hoặc thứ `T2..CN` + chọn giờ `08:00` (tự sinh Cron ở hậu trường) |
| Hiển thị `$0.0031` và `14,200 tokens` gây rối cho khách hàng | Hiển thị **`Pengu Credits`** rõ ràng dễ hiểu (VD: *Đã dùng 9 Credits*); chi tiết USD/Token/JSON cất gọn vào ngăn **`Nhật ký Kỹ thuật`** cho Admin |

### 1.2. Giữ vững Ngôn ngữ Thẩm mỹ Độc bản của Pengu
- Tuân thủ 100% hệ màu **Darkroom & Archival Print** (`Paper` / `Darkroom`), khung viền sắc nét `0px`, chữ `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono`, công tắc chữ nhật `sc-switch`, **tuyệt đối không dùng icon hay emoji trang trí**.

---

## 2. Kiến trúc Giao diện `07 Agent` (`/agent`) — 3 Trạng thái Liền mạch

### 2.1. Trạng thái 1: Màn hình Khởi đầu — `Agent Command Center`
Khi mở `/agent` (hoặc bấm `+ Nhiệm vụ mới`), người dùng gặp giao diện trung tâm thoáng, tập trung vào giao việc ngay trong 5 giây:

```text
┌───────────────────┬────────────────────────────────────────────────────────────────┐
│ LỊCH SỬ NHIỆM VỤ  │  07 / AGENT                                                    │
│ [+ Nhiệm vụ mới]  │  Hôm nay bạn muốn Pengu sản xuất bộ truyện nào?                │
│ ───────────────── │                                                                │
│ ● Chờ duyệt đăng  │  ┌──────────────────────────────────────────────────────────┐  │
│   Chiếc khăn đỏ   │  │ Nhập yêu cầu, dán cốt truyện thô, hoặc chọn truyện từ    │  │
│   8 slide · 9 Cr  │  │ Hộp duyệt để Pengu chuyển thể trọn gói...                │  │
│ ───────────────── │  │                                                          │  │
│   Hoàn thành      │  ├──────────────────────────────────────────────────────────┤  │
│   Chuyến tàu Tết  │  │ [Đính kèm truyện...] [Persona: Chữa lành ▾] [Tự làm ▾]   │  │
│   10 slide · 11Cr │  │ [Vẽ AI tự động ▾] [Chất lượng: Cân bằng ▾]   [Giao việc] │  │
│                   │  └──────────────────────────────────────────────────────────┘  │
│ ───────────────── │                                                                │
│ [Lịch hàng ngày]  │  MẪU NHIỆM VỤ NHANH (1-CLICK)                                  │
│   08:00 · Đang bật│  ┌───────────────────────────┐  ┌───────────────────────────┐  │
│                   │  │ 01 / TỪ HỘP DUYỆT         │  │ 02 / TỪ CỐT TRUYỆN THÔ    │  │
│                   │  │ Lấy bài điểm cao nhất hôm │  │ Dán một câu chuyện hoặc   │  │
│                   │  │ nay và làm trọn bộ Comic  │  │ tâm sự để dựng thành tranh│  │
│                   │  └───────────────────────────┘  └───────────────────────────┘  │
│                   │  ┌───────────────────────────┐  ┌───────────────────────────┐  │
│                   │  │ 03 / CHẾ ĐỘ $0 GEMINI WEB │  │ 04 / SĂN & SƠ TUYỂN BÀI   │  │
│                   │  │ Chuẩn bị sẵn Storyboard   │  │ Quét các nguồn miễn phí   │  │
│                   │  │ chuẩn Linter chờ đẩy ảnh  │  │ và lọc Top 5 bài đáng làm │  │
│                   │  └───────────────────────────┘  └───────────────────────────┘  │
└───────────────────┴────────────────────────────────────────────────────────────────┘
```

#### Các thành phần thông minh trên Thanh Ngữ Cảnh (Context Bar):
1. **Bộ chọn Truyện trực quan (`StoryPickerModal`):**
   - Tìm kiếm tức thì theo tiêu đề từ `Hộp duyệt` & `Kho truyện`, hiển thị nhãn điểm AI (`88đ`), ngôn ngữ (`EN`/`VI`) và hướng gợi ý (`SYMBOLIC_ABSTRACT`). Bấm chọn là gắn thẻ `[Truyện: Chiếc khăn đỏ mùa đông ×]` vào ô lệnh — **xóa sổ hoàn toàn việc copy/paste UUID**.
   - Nếu người dùng không đính kèm truyện mà **dán thẳng một đoạn tâm sự / cốt truyện (từ 80 chữ trở lên)** vào ô lệnh → Agent tự hiểu cần tạo truyện mới từ văn bản đó rồi sản xuất luôn!
2. **Bộ chọn Nhân sự AI (`Agent Persona` kết hợp `Brand Kit`):**
   - Cho phép chọn Brand Kit của kênh hoặc chọn nhanh 1 trong **4 Persona định sẵn**:
     - `Biên tập viên Chữa lành` (Hướng `SYMBOLIC_ABSTRACT`, 8 khung, giọng ấm áp, sâu lắng)
     - `Biên tập viên Confession` (Hướng `CHARACTER_COMIC`, 10 khung, mở đầu kịch tính, giữ chân cao)
     - `Người kể chuyện Góc nhìn thứ nhất` (Hướng `POV_FIRST_PERSON`, 8 khung, nhập tâm)
     - `Biên tập viên Đời thường & Bài học` (Hướng `LISTICLE_HEALING`, 6–8 khung, cô đọng dễ lưu/share)
3. **Nút `Chất lượng AI` 3 mức đơn giản (ẩn sự phức tạp của API Routing):**
   - `Tiết kiệm` / `Cân bằng (Mặc định theo Settings)` / `Cao cấp` + nút nhỏ `Tùy chỉnh API nâng cao...` mở bảng ghi đè từng công đoạn khi cần.

---

### 2.2. Trạng thái 2: Không gian Làm việc 2 Cột (`Conversational Split Studio`)
Ngay khi bấm **`Giao việc`** (hoặc chọn 1 phiên trong thanh lịch sử thu gọn), màn hình mở ra **Studio 2 Cột**:

```text
┌────────────────────────────────────────────────────────────────────────────────────┐
│ [≡ Phiên]  07 / AGENT · Chiếc khăn đỏ mùa đông      9 Credits · [Nhật ký Kỹ thuật] │
│ Tiến độ:  [01 Chọn bài ✓]─[02 Kịch bản ✓]─[03 Kiểm định ✓]─[04 Vẽ tranh ●]─[05 Xuất]│
├───────────────────────────────────────┬────────────────────────────────────────────┤
│ HỘI THOẠI & ĐIỀU PHỐI (40%)           │ BÀN XEM TRƯỚC SẢN PHẨM (60%)               │
│                                       │ [01 Bản thảo] [02 Storyboard] [03 Slides ●]│
│ [Bạn · 09:15]                         │ [04 Bài đăng MXH]                          │
│ Làm bộ truyện từ bài "Chiếc khăn đỏ", │ ────────────────────────────────────────── │
│ ưu tiên kết ấm áp không quá bi lụy.   │ BỘ SLIDE 1080×1350 · LINTER 92/100 (ĐẠT)   │
│                                       │ ┌──────────────────┐  ┌──────────────────┐ │
│ [Pengu Agent]                         │ │     SLIDE 01     │  │     SLIDE 02     │ │
│ ✓ Đã áp dụng kênh "Pengu Chữa Lành"   │ │                  │  │                  │ │
│ ✓ Đã dịch & chuyển thể bản thảo (8 ô) │ │  [Ảnh 1080×1350  │  │  [Ảnh 1080×1350  │ │
│ ✓ Đã viết Storyboard & chấm Linter:   │ │   hiển thị thật] │  │   hiển thị thật] │ │
│   Đạt 92/100 (đã tự gọt câu thoại ô 4)│ │                  │  │                  │ │
│ ✓ Đã vẽ & xuất 8 slide PNG 1080×1350  │ │ [Sửa lời] [Vẽ lại]│  │ [Sửa lời] [Vẽ lại]│ │
│ ✓ Đã soạn Caption Facebook & Instagram│ └──────────────────┘  └──────────────────┘ │
│                                       │                                            │
│ ┌─ CẦN BẠN XÁC NHẬN TRƯỚC KHI ĐĂNG ─┐ │                                            │
│ │ Bộ truyện đã hoàn thiện 100%. Bạn │ │                                            │
│ │ kiểm tra slide & bài đăng bên phải│ │                                            │
│ │ [Duyệt & Lên lịch đăng] [Tải ZIP] │ │                                            │
│ └───────────────────────────────────┘ │                                            │
│                                       │                                            │
│ ┌───────────────────────────────────┐ │                                            │
│ │ Nhắn Agent sửa (VD: Sửa câu kết   │ │                                            │
│ │ khung 8 hoặc viết lại caption)... │ │                                            │
│ └──────────────────────────── [Gửi] ┘ │                                            │
└───────────────────────────────────────┴────────────────────────────────────────────┘
```

#### Chi tiết 4 Tab trên `Bàn Xem Trước Sản Phẩm` (Cột Phải):
1. **Tab `01 Bản thảo`:** Xem tiêu đề Việt hóa, Hook mở đầu, Tóm tắt kịch bản, Hướng kể chuyện (`Direction`) và nút mở trang truyện gốc nếu cần.
2. **Tab `02 Storyboard`:**
   - Thanh điểm **Storyboard Linter** (`92/100 · Đạt chuẩn`) + danh sách lưu ý nếu có.
   - Danh sách từng khung (`01..08`) trình bày sạch sẽ như kịch bản phân cảnh: `Lời dẫn / Thoại` (chữ rõ, dễ đọc) + `Mô tả khung hình`.
   - Nút **`Sửa nhanh`** ngay trên từng thẻ khung cho phép người dùng tự gõ sửa 1 câu chữ trong 2 giây mà không cần rời trang!
3. **Tab `03 Tranh & Slides`:**
   - Khi đang vẽ: hiện lưới khung `01..08` với trạng thái trực quan từng khung (`Đã xong` hiện ảnh thật / `Đang vẽ...`).
   - Khi đã render: chuyển sang xem bộ slide hoàn chỉnh `1080×1350` kèm nút **`Tải gói ZIP`** và **`Mở trong Xưởng Comic`** (cho trường hợp muốn can thiệp sâu).
4. **Tab `04 Bài đăng MXH`:**
   - Chuyển đổi xem trước giữa **`Facebook Page`**, **`Instagram Carousel`**, **`TikTok Photo`**.
   - Cho phép chỉnh trực tiếp ô Caption, chọn Page đích, chọn ngày giờ hẹn đăng và bấm **`Duyệt & Lên lịch đăng`** ngay tại tab này.

---

### 2.3. Trạng thái 3: Bộ Lập Lịch Hàng Ngày Trực Quan (`Visual Schedule Drawer`)
Thay hoàn toàn ô nhập `0 8 * * *` bằng giao diện dành cho người làm nội dung:
- **Tần suất:** `Mỗi ngày` | `Ngày làm việc (T2–T6)` | `Chọn thứ cụ thể [T2][T3][T4][T5][T6][T7][CN]`.
- **Khung giờ chạy:** Bộ chọn giờ chuẩn `07:30`, `08:00`, `12:00`, `19:30` (hoặc `input type="time"`).
- **Nhân sự / Kênh áp dụng:** Chọn `Brand Kit` / `Persona`.
- **Hành vi sau khi làm xong:**
  - *Chuẩn bị sẵn trọn bộ và chờ tôi vào bấm Duyệt đăng* (Khuyên dùng)
  - *Tự động đăng luôn nếu điểm Linter đạt chuẩn >= 80*
- *(Ở chế độ nâng cao vẫn có dòng nhỏ hiển thị mã Cron tương ứng cho kỹ thuật viên).*

---

## 3. Nâng cấp Backend Agent để Đáp ứng Tương tác Thương mại

Không đập bỏ kiến trúc `AgentHarnessService` bền vững đã xây — chỉ **mở rộng thêm 4 năng lực cốt lõi** trên nền tảng sẵn có:

### 3.1. Hỗ trợ Chat Chỉ Đạo & Chỉnh Sửa Giữa Chừng (`Conversational Steering`)
- **Endpoint mới:** `POST /api/v1/agent/runs/:id/message`
  - Payload: `{ message: string, aiOverride?: AiRouteOverride }`
  - Hoạt động ở mọi trạng thái dừng (`WAITING_APPROVAL`, `COMPLETED`, `FAILED`):
    1. Lưu 1 bản ghi `AgentStep` đặc biệt (`toolName = "user_message"`, `phase = "CHAT"`, `thought = message`) để luồng hội thoại lưu vết vĩnh viễn trong DB.
    2. Đẩy yêu cầu mới của người dùng vào `stateJson.messages`, chuyển `AgentRun.status` về `"RUNNING"` (tăng thêm hạn mức `+6 steps` nếu phiên trước đó đã gần chạm `maxSteps`), và đẩy tick vào `agent-orchestrator`.
    3. Cập nhật System Prompt: Khi thấy tin nhắn chỉ đạo mới của người dùng sau khi đã có sản phẩm, Agent **chỉ gọi đúng công cụ sửa phần người dùng yêu cầu** (sửa khung, vẽ lại khung lẻ, render lại, hoặc viết lại caption) rồi dừng ở `request_human_approval` để người dùng nghiệm thu!

### 3.2. Bổ sung 3 Tool Tinh Chỉnh Linh Hoạt vào `AgentToolRegistry` (13 → 16 Tools)

| # | Tên Tool Mới | Đầu vào chính | Tác dụng thực tế cho người dùng |
| :-: | :--- | :--- | :--- |
| 14 | `create_story_from_raw_text` | `{ title?: string, rawText: string, sourceUrl?: string }` | Khi người dùng dán thẳng cốt truyện/ý tưởng/URL vào ô chat của Agent mà không chọn truyện có sẵn → tự lưu thành `Story` mới và gán `run.storyId` để sản xuất ngay! |
| 15 | `revise_storyboard_panels` | `{ edits: Array<{ panelNumber: number, narration?: string, dialogueText?: string, sceneDescription?: string, imagePrompt?: string }> }` | Sửa chính xác 1–3 khung theo lời chat của người dùng (*"Đổi câu kết khung 8 ấm hơn"*) mà không làm mất các khung khác. |
| 16 | `regenerate_specific_panels` | `{ panelNumbers: number[], provider?: string }` | Vẽ lại đúng các khung người dùng chưa ưng (*"Vẽ lại khung 3 và khung 5"*) qua `ImageQueueService` rồi trả `yieldState: "WAITING_ASYNC"`. |

### 3.3. Endpoint Gộp Dữ Liệu Xem Trước (`GET /api/v1/agent/runs/:id/workspace`)
Để Cột Phải (Live Artifact Canvas) tải cực nhanh và luôn đồng bộ với Cột Trái chỉ bằng **1 request duy nhất**:
- Trả về đầy đủ:
  - `run`: Thông tin phiên chạy + `creditsUsed` quy đổi + `steps[]` đã kèm `friendlyLabel` & `friendlySummary` tiếng Việt tự nhiên.
  - `story`: `{ id, title, summary, language, openingHook, direction }`.
  - `comic`: `{ id, title, direction, status, artStyleName }`.
  - `version`: `{ id, versionNumber, totalPanels, lintReport }`.
  - `panels[]`: Danh sách từng khung gồm `{ id, panelNumber, narration, dialogue, sceneDescription, imagePrompt, status, panelImageAssetId, renderedSlideAssetId }` (Frontend dùng `/api/v1/assets/:assetId/content` để hiển thị ảnh trực tiếp!).
  - `captions`: Các bản Smart Caption (`FACEBOOK`, `INSTAGRAM`, `TIKTOK`) + danh sách `socialAccounts` khả dụng để lên lịch đăng ngay tại chỗ.

### 3.4. Lớp Quy Đổi `Pengu Credits` & Dịch Ngôn Ngữ Thân Thiện (`agent-presenter.util.ts`)
- **Bảng dịch hoạt động (`humanizeAgentStep`):** Chuyển mọi `toolName` kỹ thuật thành câu thông báo biên tập viên chuyên nghiệp:
  - `get_active_brand_kit` → *"Đọc định hướng kênh & giọng văn thương hiệu"*
  - `select_and_prepare_story` → *"Chuyển ngữ & biên tập cấu trúc bản thảo"*
  - `create_comic_and_storyboard` → *"Phân cảnh kịch bản Storyboard chi tiết"*
  - `lint_storyboard` → *"Kiểm định chất lượng kịch bản (Storyboard Linter)"*
  - `auto_fix_storyboard` → *"Tự động tinh chỉnh các khung chưa đạt chuẩn"*
  - `dispatch_panel_images` → *"Đưa các khung tranh vào xưởng vẽ minh họa"*
  - `render_comic_slides` → *"Chế bản & dàn trang bộ slide 1080×1350"*
  - `generate_platform_captions` → *"Soạn lời dẫn & hashtag đăng mạng xã hội"*
- **Công thức quy đổi `Pengu Credits` hiển thị thống nhất:**
  - Mỗi bước suy luận/biên tập LLM tiêu chuẩn = `1 Credit` (riêng bước viết trọn Storyboard = `2 Credits`); mỗi khung ảnh vẽ AI = `1 Credit` (`$0 Web Extension` = `0 Credit` tiền vẽ). Một bộ truyện 8 khung hoàn chỉnh tiêu tốn trung bình **10–12 Credits** — rất trực quan để đóng gói bảng giá SaaS sau này.

---

## 4. Kiến trúc Mở Rộng Thương Mại Hóa SaaS (Sẵn sàng cho Giai đoạn Thu phí)

Thiết kế lần này cài sẵn các điểm neo (hooks) để khi bạn mở bán công khai không phải sửa lại cấu trúc:

1. **Agent Personas Preset (`agent-personas.catalog.ts`):**
   - Đóng gói 4 Persona thương mại chuẩn (có `id`, `name`, `tagline`, `recommendedDirection`, `defaultPanelCount`, `instructionPreset`) để khách hàng mới vào chưa kịp tạo Brand Kit vẫn bấm dùng thử ra ngay sản phẩm đẹp trong 1 phút đầu tiên (*Time-to-First-Value < 60s*).
2. **Định danh Đa người dùng (`ownerId` Workspace Ready):**
   - Mọi hàm mới trong `AgentController`, `AgentHarnessService`, `AiTaskRoutingService` đều đi qua helper `resolveWorkspaceOwnerId(req)` (hiện mặc định `"default"`, sẵn sàng đọc từ JWT / `x-workspace-id` khi bật Auth).
3. **Điểm neo Duyệt qua Telegram / Webhook (`Notification Hook`):**
   - Khi `AgentRun` chuyển sang `WAITING_APPROVAL` ở bước `PUBLISH`, tách sẵn sự kiện nội bộ `onCheckpointReached(run)` để Giai đoạn SaaS gắn Telegram Bot gửi album ảnh preview + nút `Duyệt đăng` về điện thoại chỉ với ~80 dòng code.

---

## 5. Lộ trình Triển khai 4 Phase Rõ Ràng

| Phase | Hạng mục triển khai | File chính tác động | Ước lượng |
| :--- | :--- | :--- | :---: |
| **Phase 1: Backend Conversational Steering & Workspace API** | Thêm 3 tools mới (`create_story_from_raw_text`, `revise_storyboard_panels`, `regenerate_specific_panels`), `agent-personas.catalog.ts`, `agent-presenter.util.ts` (dịch ngôn ngữ thân thiện + tính `Pengu Credits`), endpoint `POST /agent/runs/:id/message` & `GET /agent/runs/:id/workspace` | `apps/api/src/modules/agent/**` | ~2.5 giờ |
| **Phase 2: Đổi tên `07 Agent` & Màn hình `Agent Command Center`** | Đổi `07 Autopilot` → `07 Agent` trên `TopNav`; xây dựng Composer ngôn ngữ tự nhiên, `StoryPickerModal` (chọn truyện theo tên, bỏ UUID), chọn `Persona`, 4 Thẻ nhiệm vụ mẫu 1-click, và `VisualScheduleDrawer` (chọn giờ/thứ trực quan thay cho Cron) | `TopNav.tsx`, `AgentCommandCenter.tsx`, `StoryPickerModal.tsx`, `VisualScheduleDrawer.tsx` | ~2.5 giờ |
| **Phase 3: `Conversational Split Studio` & `Live Artifact Canvas`** | Xây giao diện 2 cột: Cột trái là Thanh tiến độ 6 chặng + Luồng chat thân thiện + Ô nhắn chỉ đạo sửa trực tiếp; Cột phải là 4 Tab xem trước thật (`Bản thảo`, `Storyboard` có sửa nhanh, `Slides 1080×1350` xem ảnh thật + tải ZIP, `Bài đăng MXH` + hẹn giờ đăng) + Drawer phụ `Nhật ký Kỹ thuật (Debug)` | `AgentStudioWorkspace.tsx`, `AgentArtifactCanvas.tsx`, `AgentDebugDrawer.tsx`, `AgentConsolePage.tsx` | ~3.5 giờ |
| **Phase 4: Kiểm thử Unit Test, Typecheck & Cập nhật Hướng dẫn** | Viết unit test cho `Conversational Steering`, 3 tools sửa lẻ, bộ biên dịch lịch Cron trực quan & quy đổi `Pengu Credits`; chạy `typecheck:api`, `typecheck:web`, cập nhật `/guide` & `manual-test-guide.md` | `apps/api/test/unit/*.spec.ts`, `docs/testing/manual-test-guide.md` | ~1.5 giờ |

---

## 6. Tiêu chí Nghiệm thu (Definition of Done)

- [ ] **Không còn rào cản kỹ thuật:** Người dùng mới hoàn toàn có thể sản xuất 1 bộ truyện từ đầu đến cuối tại `07 Agent` mà không nhìn thấy bất kỳ mã UUID, JSON, tên hàm `tool_call` hay cú pháp `0 8 * * *` nào (trừ khi chủ động bấm mở `Nhật ký Kỹ thuật`).
- [ ] **Giao việc linh hoạt 3 cách:** (1) Bấm 1 trong 4 mẫu nhiệm vụ 1-click, (2) Tìm chọn truyện theo tên từ Hộp duyệt, hoặc (3) Dán thẳng một câu chuyện thô vào ô chat.
- [ ] **Xem sản phẩm trực tiếp trên cùng màn hình:** Xem được ngay kịch bản từng khung, điểm Linter, ảnh slide `1080×1350` đã xuất và bản xem trước bài đăng Facebook/Instagram ở cột bên phải mà không cần mở sang tab khác.
- [ ] **Chat sửa trực tiếp hoạt động mượt:** Gõ yêu cầu sửa lời khung tranh, vẽ lại 1 khung cụ thể, hoặc viết lại caption ngay trong ô chat của phiên chạy → Agent tự cập nhật đúng phần đó và làm mới khung xem trước bên phải.
- [ ] **0 lỗi TypeScript & 100% Unit Tests Pass** trên cả `apps/api` và `apps/web`.
