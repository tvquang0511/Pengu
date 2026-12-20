# Kế Hoạch Nâng Cấp Hệ Thống Prompt AI (Prompt Quality Upgrade Plan)

> **Trạng thái:**
> - **Giai đoạn A (Nâng cấp 7 prompt hiện có + `direction-registry`): ✅ Đã hoàn tất** (commit `c6d04fc`).
> - **Giai đoạn B (Bộ prompt mới đề xuất): ⬜ Chờ triển khai.**
>
> **Mục tiêu:** Tối đa hóa chất lượng đầu ra của AI (truyện, kịch bản, storyboard, prompt ảnh). Chi phí token **không phải ràng buộc** ở giai đoạn này.
> **Phạm vi:** `apps/api/src/modules/ai/prompts/`, `apps/api/src/modules/comics/directions/direction-registry.ts`, và các builder prompt ảnh (`prompt-builder.service.ts`, `panel-upload.service.ts`).

---

## 1. Hiện trạng: các vấn đề đã xác định

| # | Vấn đề | Hệ quả |
|---|--------|--------|
| 1 | Mô tả thị giác (`sceneDescription`, `appearance`, `clothing`) viết bằng tiếng Việt nhưng được ghép thẳng vào image prompt tiếng Anh | Model vẽ ảnh hiểu sai hoặc thiếu nhất quán |
| 2 | Không có luật chống lặp góc máy / tư thế giữa các khung liền kề | 3–4 khung liên tiếp cùng một cảnh |
| 3 | Chấm điểm không có thang mốc | Điểm dồn quanh 80–86, không phân biệt được bài tốt và bài trung bình |
| 4 | Hook và truyện sinh ra mang "mùi AI" (câu sáo rỗng, kết bằng bài học đạo lý) | Nội dung nhàm, khó viral |
| 5 | Phân tích xu hướng chỉ hiểu 2 hướng đi cũ | Không khai thác được 4 hướng đi mới |
| 6 | Hướng đi tối giản dễ vẽ lặp một hình người đứng thẳng ở mọi khung; hướng "Một vật thể" không khóa hình dạng vật | Ảnh thiếu đa dạng hoặc vật thể bị đổi hình giữa các khung |
| 7 | Hướng POV chưa cấm rõ góc nhìn thứ ba và phản chiếu gương | Ảnh bị trượt sang góc nhìn khác |

---

## 2. Giai đoạn A — Đã hoàn tất

### 2.1. Nguyên tắc chung áp dụng cho mọi prompt
1. **Tách ngôn ngữ theo mục đích:** trường dành cho model vẽ ảnh viết bằng tiếng Anh ngắn gọn, cụ thể; trường dành cho người đọc (lời dẫn, tóm tắt, hook, kết) giữ ngôn ngữ của truyện.
2. **Show, Don't Tell:** cảm xúc đi qua hành động và vật thể cụ thể, không nói chung chung.
3. **Danh sách cấm (Anti-Cliché):** cấm câu sáo rỗng và cấm kết truyện bằng đoạn đúc kết đạo lý.
4. **Ràng buộc đầu ra:** luôn đặt yêu cầu "chỉ trả về JSON hợp lệ" ở cuối phần hướng dẫn, kèm ví dụ cấu trúc đầy đủ.

### 2.2. Thay đổi theo từng prompt

| Prompt | Phiên bản | Cải tiến chính |
|--------|-----------|----------------|
| `story-scoring` | v3.0.0 | Thang neo 4 mức (0–49 / 50–69 / 70–84 / 85–100). Đề xuất Top 2 hướng đi kèm `fitScore`, `recommendedPanels`, lý do gắn với chi tiết trong bài |
| `story-adaptation` | v3.0.0 | `openingHook` 10–18 từ; mỗi nhịp cảm xúc gắn một hình ảnh; cấm kết đạo lý; `appearance` và `clothing` viết bằng tiếng Anh ngắn |
| `storyboard` | v3.0.0 | Mô tả thị giác bằng tiếng Anh; `narration` 45–82 ký tự (tối đa 95); cấm lặp `cameraAngle` ở hai khung liền kề; nhịp mở – lắng – chốt |
| `viral-trend-synthesis` | v2.0.0 | Nhận đủ 6 hướng đi; danh sách cấm câu sáo rỗng; hook dưới 75 ký tự phải gắn tình huống, con số hoặc vật cụ thể |
| `story-seed` | v2.0 | Cấm kết bằng bài học; bắt buộc kết bằng hình ảnh hoặc hành động nhỏ; vật kỷ niệm xuất hiện lặp lại đối chiếu |
| `trend-story-remix` | v2.0.0 | Câu đầu gây khựng; Show-Don't-Tell; cấm câu kiểu "Hóa ra cuộc đời là thế…" |
| `story-localization` | v2.1 | Giữ nhịp câu ngắn của bản gốc, không gộp thành câu ghép dài |
| `direction-registry` | — | `SYMBOLIC_ABSTRACT` luân phiên chủ thể; `SINGLE_OBJECT_TIMELINE` khóa một cụm tiếng Anh mô tả vật mỏ neo và lặp ở mọi khung; `POV_FIRST_PERSON` cấm góc thứ ba và phản chiếu gương |

### 2.3. Đồng bộ giao diện đi kèm
- `ViralTrendRadarPanel.tsx`: bộ lọc và nhãn dùng đủ 6 hướng đi thay vì 2 giá trị cũ.

---

## 3. Giai đoạn B — Bộ prompt mới đề xuất

Mỗi mục gồm: mục đích, đầu vào, đầu ra, điểm tích hợp, và tiêu chí nghiệm thu.

### B1. Sinh Caption & Hashtag theo từng nền tảng
- **Mục đích:** thay caption mặc định bằng caption viết riêng cho TikTok, Instagram và Facebook.
- **Đầu vào:** tiêu đề, `openingHook`, tóm tắt, hướng đi, tag của bài, nền tảng đích.
- **Đầu ra (JSON):** `{ platform, caption, hashtags[], cta }` cho từng nền tảng.
  - TikTok: ngắn, hook ở dòng đầu, 3–5 hashtag.
  - Instagram: có xuống dòng, 8–12 hashtag, CTA kêu gọi Save.
  - Facebook: giọng kể dài hơn, kêu gọi bình luận.
- **Luật riêng:** câu đầu caption không lặp nguyên văn `openingHook`; không dùng hashtag chung chung kiểu `#fyp` làm hashtag duy nhất.
- **Tích hợp:** endpoint tạo caption ở bước **Xuất bản**; nối vào ô Caption & Hashtags hiện có, người dùng vẫn sửa tay được.
- **Nghiệm thu:** mỗi nền tảng trả đúng giới hạn độ dài và số hashtag; JSON hợp lệ.

### B2. Đại tu bản thảo yếu (Story Rewrite Coach)
- **Mục đích:** nâng một bản thảo điểm thấp thành bản mạnh hơn mà không đổi sự kiện cốt lõi.
- **Đầu vào:** bản thảo gốc, điểm và `reasoning` từ bước chấm điểm, hướng đi đang chọn.
- **Đầu ra (JSON):** `{ rewrittenTitle, rewrittenText, changeSummary[] }`; `changeSummary` liệt kê từng thay đổi để người dùng đối chiếu.
- **Luật riêng:** giữ nguyên sự kiện, quan hệ và kết cục; chỉ sửa mở đầu, nhịp và chi tiết thị giác; không thêm tình tiết mới.
- **Tích hợp:** nút **Đại tu bản thảo** trong Hộp duyệt; kết quả lưu như một phiên bản riêng, không ghi đè bản gốc (cùng cơ chế với bản dịch).
- **Nghiệm thu:** bản mới giữ đủ sự kiện chính; người dùng chọn dùng hoặc bỏ.

### B3. Kiểm tra nhất quán Storyboard (Storyboard Linter)
- **Mục đích:** bắt lỗi trước khi tốn lượt vẽ ảnh.
- **Đầu vào:** toàn bộ storyboard (`panels[]`), danh sách nhân vật, hướng đi.
- **Đầu ra (JSON):** `{ issues: [{ panelNumber, severity, type, message, suggestion }] }`.
- **Các loại lỗi kiểm tra:**
  - Lặp góc máy hoặc tư thế ở khung liền kề.
  - Nhân vật đổi trang phục hoặc ngoại hình giữa các khung.
  - `narration` quá dài (> 95 ký tự) hoặc rỗng.
  - Hướng `SINGLE_OBJECT_TIMELINE`: vật mỏ neo bị đổi mô tả.
  - Hướng `POV_FIRST_PERSON`: có khung lộ mặt người kể.
  - Khung cuối thiếu cú chốt, hoặc khung đầu không đủ sức dừng lướt.
- **Tích hợp:** nút **Kiểm tra storyboard** ở bước Storyboard, hiển thị cảnh báo theo từng khung; chỉ gợi ý, không chặn duyệt.
- **Nghiệm thu:** liệt kê đúng khung có lỗi; không báo lỗi giả với storyboard hợp lệ.

### B4. Biến thể Hook để A/B test
- **Mục đích:** sinh nhiều phương án câu mở đầu cho cùng một truyện.
- **Đầu vào:** bản thảo, hướng đi, nền tảng đích.
- **Đầu ra (JSON):** `{ hooks: [{ style, text, why }] }` với 3 phong cách: **tình huống cụ thể**, **nghịch lý / con số**, **lời thoại trực tiếp**.
- **Luật riêng:** mỗi hook dưới 75 ký tự; áp dụng cùng danh sách cấm câu sáo rỗng của Giai đoạn A.
- **Tích hợp:** panel gợi ý hook ở bước Storyboard, bấm để chép vào `narration` khung 1.
- **Nghiệm thu:** 3 hook khác nhau rõ về cấu trúc; không trùng lặp ý.

---

## 4. Cách đo chất lượng (áp dụng cho cả hai giai đoạn)

1. **Bộ mẫu đối chứng:** chọn 10–15 bản thảo đa dạng (tâm sự, thư chưa gửi, hội thoại nhiều, độc thoại). Lưu đầu ra trước và sau khi đổi prompt để so sánh.
2. **Danh sách kiểm tra thủ công cho mỗi bộ đầu ra:**
   - Hook có khiến người xem khựng lại không?
   - Cái kết có dừng ở hình ảnh thay vì lời dạy đời không?
   - Có cụm sáo rỗng nào trong danh sách cấm xuất hiện không?
   - Ảnh các khung liền kề có đủ khác nhau về bố cục không?
   - Với `SINGLE_OBJECT_TIMELINE`: vật mỏ neo có giữ nguyên hình dạng không?
3. **Kiểm thử tự động:** thêm test kiểm tra mỗi prompt chứa đủ các ràng buộc then chốt (thang chấm, danh sách cấm, đủ 6 hướng đi, yêu cầu JSON) và phiên bản prompt được tăng khi nội dung đổi.
4. **Quy tắc phiên bản:** mỗi lần đổi tiêu chí ảnh hưởng đầu ra phải tăng hằng số `*_PROMPT_VERSION` tương ứng.

---

## 5. Rủi ro và cách giảm thiểu

| Rủi ro | Giảm thiểu |
|--------|-----------|
| Prompt dài hơn khiến model nhỏ (Qwen-27B) bỏ sót ràng buộc | Đặt quy tắc quan trọng nhất ở đầu và nhắc lại yêu cầu JSON ở cuối; so sánh đầu ra trên bộ mẫu đối chứng |
| Ép tiếng Anh cho trường thị giác làm UI khó đọc với người dùng | Giữ `narration` và các trường hiển thị chính bằng tiếng Việt; chỉ trường dành cho model vẽ dùng tiếng Anh |
| Danh sách cấm làm model né sang cụm sáo rỗng khác | Bổ sung danh sách theo các mẫu thực tế phát hiện được qua bộ mẫu đối chứng |
| Prompt mới (B1–B4) tăng số lần gọi AI | Mỗi tính năng là nút bấm chủ động, không tự chạy; vẫn hỗ trợ Copy Prompt để dán sang ChatGPT / Gemini Web |

---

## 6. Lộ trình triển khai Giai đoạn B

Mỗi bước là một commit riêng, theo thứ tự ưu tiên:

1. **B3 — Storyboard Linter** (bắt lỗi sớm, giá trị cao nhất vì tiết kiệm lượt vẽ ảnh).
2. **B1 — Caption & Hashtag theo nền tảng** (khép kín bước Xuất bản).
3. **B4 — Biến thể Hook A/B**.
4. **B2 — Đại tu bản thảo yếu** (cần thêm cơ chế lưu phiên bản bản thảo).

Mỗi bước gồm: file prompt mới có schema Zod, hàm trong `AiService` kèm fallback provider, endpoint, giao diện, unit test, và chạy `pnpm --filter @storycanvas/api test -- test/unit`, `pnpm typecheck:api`, `pnpm typecheck:web` đều đạt 0 lỗi.
