# Content Intelligence — Thu Thập & Chấm Điểm Nội Dung

[← Features](./README.md) | [Trang chủ Wiki](../README.md) | [Kiến trúc Content Collector chi tiết →](./content-collector-architecture.md)

---

## 1. Mục Tiêu Nghiệp Vụ

Tự động hóa khâu tìm kiếm và sàng lọc ý tưởng câu chuyện từ Internet (RSS Feeds hoặc URLs), khử trùng lặp và dùng AI chấm điểm tiềm năng chuyển thể thành comic trước khi đưa vào **Discovery Inbox (Human Checkpoint #1)**.

---

## 2. Thành Phần Kỹ Thuật (`apps/api/src/modules/discovery/`)

| File | Chức năng |
| :--- | :--- |
| `content-normalizer.util.ts` | • `parseRssOrAtomFeed(xml, limit)`: Parse cả chuẩn **RSS 2.0** (`<item>`) và **Atom** (`<entry>`).<br/>• `extractArticleFromHtml(html, url)`: Bóc tách `<title>`, `<article>`, `<main>`, `<p>`.<br/>• `stripHtmlAndNormalize(raw)`: Loại bỏ `<script>`, `<style>`, tags HTML, giải mã HTML entities.<br/>• `computeContentHash(text)`: Sinh mã băm `SHA-256` để chống trùng lặp nội dung. |
| `discovery.service.ts` | • Kiểm tra trùng `sourceUrl` và `contentHash` với dữ liệu đã có trong bảng `Story`.<br/>• Lưu ứng viên mới với `metadata.discovery` và tự động đẩy job sang queue `story-scoring`.<br/>• Hỗ trợ lọc theo `minScore`, `decision` (`PENDING`, `APPROVED`, `REJECTED`), và từ khóa `search`. |
| `story-scoring.processor.ts` | Worker BullMQ gọi `AiService.scoreStory(...)` với prompt `v1.0.0` để chấm điểm `0–100`. |

---

## 3. Tiêu Chí Chấm Điểm AI (`StoryScoreResultSchema`)

```json
{
  "overallScore": 85,
  "hookScore": 80,
  "visualScore": 88,
  "emotionScore": 86,
  "safetyPassed": true,
  "tags": ["gia đình", "đời thường", "cảm động"],
  "reasoning": "Câu chuyện có tình huống đối thoại gần gũi, dễ minh họa bằng tranh.",
  "recommendedTone": "slice-of-life"
}
```

* **`hookScore`:** Sức hút của mở đầu để giữ chân người xem mạng xã hội.
* **`visualScore`:** Mức độ giàu hình ảnh, hành động, đối thoại (tránh bài viết thuần lý thuyết trừu tượng).
* **`emotionScore`:** Yếu tố hài hước, bất ngờ hoặc cảm động kích thích chia sẻ.
* **`safetyPassed`:** Cờ lọc nội dung nhạy cảm/bạo lực/spam.
