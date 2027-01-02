# Kế Hoạch Tính Năng: AI Chuyển Ngữ Giữ Chất Truyện

> **Trạng thái:** ✅ Đã hoàn tất triển khai MVP  
> **Phạm vi MVP:** Chuyển ngữ truyện tiếng Anh sang tiếng Việt có kiểm duyệt, giữ riêng bản gốc và bản dịch.  
> **Ước lượng:** Khoảng 3–4 ngày công, chưa tính thời gian chờ duyệt nội dung và đánh giá chất lượng.

## 1. Mục Tiêu

Cho phép biên tập viên chuyển ngữ truyện tiếng Anh thành tiếng Việt tự nhiên, giữ giọng kể, nhịp cảm xúc, tình tiết và chi tiết quan trọng. Người dùng được xem song song, chỉnh sửa và quyết định bản nào sẽ được chấm điểm hoặc chuyển thể thành comic.

Đây là **chuyển ngữ**, không phải viết lại hoặc bản địa hóa tùy ý:

- Được phép đổi cấu trúc câu, thành ngữ và cách diễn đạt để tiếng Việt tự nhiên.
- Không được tự đổi sự kiện, quan hệ nhân vật, bối cảnh, danh tính, chi tiết thị giác, thông điệp hoặc kết thúc.
- Không tự rút gọn truyện. Nếu nội dung vượt giới hạn xử lý, phải chia đoạn hoặc báo lỗi rõ ràng.

### Ngoài phạm vi MVP

- Dịch hàng loạt hoặc tự động công khai bản dịch.
- Dịch sang nhiều ngôn ngữ đích.
- Tự thay đổi bối cảnh/văn hóa của truyện.
- Huấn luyện model riêng hoặc xây hệ thống chấm điểm dịch tự động phức tạp.

## 2. Hiện Trạng Cần Tính Đến

- Reddit collector hiện bật `localizeToVi` mặc định trong [SourcesManager.tsx](../../apps/web/src/features/discovery/components/SourcesManager.tsx).
- Prompt chuyển ngữ đã có tại [story-localization.prompt.ts](../../apps/api/src/modules/ai/prompts/story-localization.prompt.ts), nhưng hiện hướng tới “Việt hóa”, cho phép tóm lược nhẹ và cắt nội dung đầu vào ở 6.000 ký tự.
- [discovery-ingest.service.ts](../../apps/api/src/modules/discovery/discovery-ingest.service.ts) lưu nội dung nguồn vào `Story.originalText` và một bản sao trong `metadata.discovery.rawOriginalText`.
- [story-scoring.processor.ts](../../apps/api/src/queue/story-scoring.processor.ts) gọi localization trong luồng chấm điểm rồi ghi đè `Story.title`, `originalText`, `language`. Vì vậy bản gốc không còn là nội dung chính và người dùng chưa có bước duyệt bản dịch trước khi dùng.
- [CandidateDetailPane.tsx](../../apps/web/src/features/discovery/components/CandidateDetailPane.tsx) đã có vùng xem bản gốc tiếng Anh và sửa nhanh, là điểm bắt đầu phù hợp cho giao diện đối chiếu.
- `Story.metadata` là JSON; MVP có thể lưu phiên bản dịch tại đây mà chưa cần migration database. Các bước scoring/adaptation hiện dùng trường nội dung chính của Story.

## 3. Quyết Định Sản Phẩm Và Dữ Liệu

### 3.1. Quyền sử dụng nội dung

Chỉ cho phép tạo bản dịch khi người dùng có quyền sử dụng nội dung, nội dung được cấp phép/phạm vi sử dụng cho phép, hoặc người dùng xác nhận có sự cho phép cần thiết. Bài đăng công khai trên Reddit tự nó không đồng nghĩa với quyền dịch và tái sử dụng.

- Hiển thị nguồn, tác giả nếu có, URL và trạng thái quyền sử dụng.
- Nội dung có trạng thái quyền `UNKNOWN` hoặc `NOT_ALLOWED` không được đưa vào hàng đợi dịch/chuyển thể.
- Bắt đầu với bước xác nhận rõ ràng của người dùng trên từng candidate; thiết kế để sau này có thể thêm cấu hình quyền ở cấp nguồn.
- Tuân thủ điều khoản nền tảng và quy trình gỡ nội dung khi có yêu cầu.

### 3.2. Bản gốc, bản dịch và nội dung đang sử dụng

Không ghi đè bản gốc khi dịch.

Đề xuất lưu trong `metadata.discovery.localization`:

```ts
{
  status: "NOT_STARTED" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED",
  source: { title: string, text: string, language: string },
  translation: {
    title: string,
    text: string,
    language: "vi",
    culturalNotes?: string,
    provider: string,
    model?: string,
    promptVersion: string,
    sourceHash: string,
    translatedAt: string,
    editedAt?: string
  },
  activeVersion: "source" | "translation",
  rightsStatus: "UNKNOWN" | "AUTHORIZED" | "NOT_ALLOWED"
}
```

- `Story.title`, `Story.originalText` và `Story.language` tiếp tục là nội dung **đang được chọn**; các luồng hiện hữu có thể dùng chúng mà không cần hiểu cấu trúc localization.
- Khi mới thu thập, active version là `source`. Khi người dùng chọn **Dùng bản dịch**, cập nhật nội dung đang dùng sang bản dịch.
- Chỉnh sửa bản dịch cập nhật phiên bản dịch, không sửa nguồn.
- Tương thích dữ liệu cũ: đọc `rawOriginalTitle`/`rawOriginalText` hiện có như source; không thực hiện chuyển đổi phá hủy. Có thể chuẩn hóa lười khi đọc hoặc trong một script kiểm tra riêng.
- MVP chỉ giữ bản dịch hiện tại và tối đa 3 bản dịch trước trong lịch sử; không lưu toàn bộ prompt hoặc nội dung dư thừa.

## 4. Trải Nghiệm Người Dùng

Trong **Discovery Inbox → chi tiết candidate**:

1. Với nội dung đã đủ điều kiện quyền sử dụng, hiển thị nút **Dịch sang tiếng Việt**.
2. Khi đang chạy, hiển thị trạng thái và cho phép người dùng tiếp tục làm việc với candidate khác.
3. Khi hoàn tất, hiển thị chế độ **So sánh**:
   - Hai cột Anh–Việt trên màn hình rộng; chuyển thành hai tab trên màn hình hẹp.
   - Tiêu đề, nội dung theo đoạn, trạng thái và ghi chú văn hóa.
   - Đánh dấu bản dịch AI tạo và cho biết nguồn/provider.
4. Cho phép **Sửa bản dịch**, **Dịch lại**, **Dùng bản dịch** và **Giữ bản gốc**.
5. Khi sửa bản dịch đã được chọn làm active, hiển thị cảnh báo rằng điểm chấm hiện tại có thể không còn phù hợp; nút **Chấm lại** dùng lại luồng hiện có.
6. Trước khi duyệt/chuyển thể, hiển thị rõ phiên bản đang được dùng và trạng thái quyền nội dung.

Không tự chọn bản dịch làm nội dung active chỉ vì tác vụ dịch hoàn tất.

## 5. Thiết Kế Kỹ Thuật

### 5.1. Prompt và hợp đồng AI

Tái sử dụng `AiService.localizeStory()` và provider hiện có; cải tiến prompt/schema thay vì thêm SDK hoặc model mới.

Prompt cần:

- Nhận diện giọng kể (ví dụ: tâm sự chân thật, hài khô, châm biếm, căng thẳng, dịu dàng) rồi giữ giọng đó xuyên suốt.
- Dịch theo ý nghĩa và sắc thái; ưu tiên tiếng Việt tự nhiên, tránh bám thứ tự từ tiếng Anh.
- Giữ xưng hô theo quan hệ và ngữ cảnh; không mặc định mọi truyện thành “anh–em”.
- Giữ nguyên tên, đại từ, thời gian, địa điểm, con số, lời thoại, chi tiết lặp lại và kết thúc.
- Chỉ chuyển thành ngữ/tiếng lóng sang cách nói tương đương nếu không làm mất sắc thái; không tự đổi bối cảnh văn hóa.
- Không thêm tình tiết, lời khuyên, diễn giải hoặc nhận xét vào phần truyện.
- Không tóm lược. Ghi chú giải thích lựa chọn dịch phải nằm riêng khỏi nội dung truyện.

Schema kết quả tiếp tục dùng Zod và nên bao gồm `title`, `localizedText`, `culturalNotes?`; giới hạn độ dài phải dựa trên nội dung đầu vào hợp lệ, không ép truyện dài thành một số chữ cố định.

Xử lý giới hạn đầu vào:

- Không cắt chuỗi bằng `slice()` mà không báo cho người dùng.
- Với độ dài trong giới hạn provider, gửi đầy đủ nội dung.
- Nếu quá giới hạn, chia theo ranh giới đoạn, truyền tiêu đề và ngữ cảnh cần thiết cho từng phần, sau đó ghép theo đúng thứ tự.
- Nếu không thể đảm bảo xử lý đủ nội dung, trả lỗi có thể thử lại; không trả bản dịch thiếu phần như thành công.

Tăng `STORY_LOCALIZATION_PROMPT_VERSION` mỗi khi thay đổi tiêu chí dịch ảnh hưởng kết quả.

### 5.2. API và xử lý nền

Thêm endpoint đề xuất:

- `POST /api/v1/discovery/candidates/:id/localization`
  - Body: `{ targetLanguage: "vi", provider?: "auto" | "gemini" | "openai" }`.
  - Trả `202 Accepted` với `{ storyId, status: "QUEUED" }`.
  - Trả lỗi rõ ràng nếu candidate không tồn tại, không phải nguồn cần dịch, quyền chưa xác nhận/không cho phép hoặc tác vụ đang chạy.
- `PATCH /api/v1/discovery/candidates/:id/localization`
  - Body có thể cập nhật `{ title, text, activeVersion?: "source" | "translation" }`.
  - Validate giới hạn kích thước; chỉ cập nhật phiên bản tương ứng.

Thông tin trạng thái và dữ liệu dịch được trả cùng candidate hiện có; chưa cần endpoint polling riêng vì trang Inbox đã cập nhật danh sách định kỳ.

Tạo queue `story-localization` riêng thay vì dùng `story-scoring`:

1. Enqueue với job ID có kiểm soát để tránh bấm liên tục tạo nhiều job cùng nội dung.
2. Worker đọc phiên bản nguồn, cập nhật `QUEUED → RUNNING`.
3. Gọi `AiService.localizeStory()` với provider fallback hiện có.
4. Validate kết quả bằng schema; ghi translation, telemetry, prompt version, source hash và thời điểm.
5. Cập nhật `COMPLETED` chỉ khi provider trả kết quả hợp lệ; nếu tất cả provider thất bại, ghi `FAILED` và lỗi có thể hiển thị/thử lại.
6. Không cập nhật `Story.title/originalText/language` ở bước dịch.

Tách worker dịch khỏi scoring để người dùng chủ động kiểm duyệt. Khi chọn **Dùng bản dịch**, cập nhật nội dung active và để người dùng bấm chấm lại hoặc duyệt/chuyển thể theo luồng hiện tại.

### 5.3. Tính nhất quán và tương thích

- Các cập nhật metadata phải đọc metadata mới nhất trước khi ghi để không làm mất thay đổi từ scoring, bookmark hoặc biên tập.
- Dùng `sourceHash + targetLanguage + promptVersion` để nhận biết bản dịch còn hợp lệ. Nếu bản gốc đổi, đánh dấu bản dịch cũ là lỗi thời và yêu cầu dịch lại.
- Nếu nội dung dịch được sửa thủ công, lưu `editedAt` và không ghi đè bằng retry tự động.
- Khi active version đổi, cập nhật đồng bộ `title`, `originalText`, `language`; không thay đổi `sourceTitle`, `sourceUrl` hoặc nguồn gốc.
- Tác vụ dịch thất bại không được biến thành nội dung mặc định giả hoặc đánh dấu hoàn tất.
- Các truyện đã được localize theo cơ chế cũ vẫn hiển thị được bản gốc từ `rawOriginal*`; không ghi đè lại hoặc tự kích hoạt thêm bản dịch.

### 5.4. Sửa luồng Reddit tự động hiện tại

Hiện `localizeToVi` đang nối localization vào worker scoring và có thể ghi đè nội dung chính. Trong quá trình rollout:

- Giữ tùy chọn cấu hình cũ để không làm vỡ cấu hình nguồn đã lưu, nhưng không tiếp tục dùng nó để tự ghi đè nguồn.
- Mặc định candidate mới bắt đầu ở `activeVersion: "source"`; dịch chỉ được enqueue khi quyền sử dụng đã xác nhận và chính sách nguồn cho phép.
- Nếu bật auto-score, chấm điểm nội dung active hiện tại; đổi active version sẽ yêu cầu chấm lại.
- Bổ sung log/metric để nhận biết candidate cũ có `localizeToVi` nhưng chưa có cấu trúc phiên bản mới.

## 6. Lộ Trình Triển Khai

### Giai đoạn 0 — Chốt quy tắc và tập đánh giá (0.5 ngày)

- Chốt đối tượng được phép dịch và cách người dùng xác nhận quyền sử dụng.
- Chuẩn bị 15–20 mẫu được phép sử dụng, gồm nhiều giọng kể và độ dài.
- Tạo rubric chấm: đúng nghĩa, tự nhiên, giữ giọng, giữ cảm xúc, đủ nội dung.
- Ghi lại kết quả prompt hiện tại làm baseline.

**Hoàn tất khi:** có rubric, mẫu đánh giá và quyết định rõ về quyền sử dụng.

### Giai đoạn 1 — Lưu phiên bản và tương thích dữ liệu (0.5 ngày)

- Chốt kiểu metadata localization và quy tắc active version.
- Viết helper đọc dữ liệu mới và legacy `rawOriginal*`.
- Không cần Prisma migration cho MVP; bổ sung type/schema nội bộ thay cho `any` nếu phạm vi cho phép.
- Thêm kiểm tra quyền nội dung trước khi enqueue.

**Hoàn tất khi:** truyện mới và candidate cũ đều đọc được source/active version mà không mất dữ liệu.

### Giai đoạn 2 — Prompt và AI contract (0.5–1 ngày)

- Cập nhật prompt từ “Việt hóa/tóm lược nhẹ” sang “chuyển ngữ đầy đủ, giữ giọng”.
- Không cắt ngầm nội dung; xử lý giới hạn và lỗi vượt giới hạn.
- Validate schema, metadata prompt version, source hash và telemetry.
- Chạy tập mẫu; chỉnh prompt đến khi đạt tiêu chí chất lượng ban đầu.

**Hoàn tất khi:** đầu vào được xử lý đầy đủ hoặc lỗi minh bạch; đầu ra hợp lệ và không tự tóm lược.

### Giai đoạn 3 — API và localization worker (0.75–1 ngày)

- Đăng ký queue, queue service và processor mới trong `QueueModule`.
- Thêm endpoint enqueue và lưu trạng thái.
- Hỗ trợ retry an toàn, chống job trùng, provider fallback và lỗi hiển thị.
- Tách logic localization khỏi bước scoring; bảo đảm worker không ghi đè source.

**Hoàn tất khi:** có thể enqueue, theo dõi, hoàn tất, retry và xử lý lỗi qua integration test.

### Giai đoạn 4 — Inbox UI và biên tập (0.75–1 ngày)

- Thêm xác nhận quyền sử dụng trước nút dịch.
- Thêm trạng thái đang dịch/thành công/thất bại và nút thử lại.
- Thêm giao diện đối chiếu, sửa bản dịch, chọn active version và quay lại bản gốc.
- Khi chọn bản dịch, cập nhật Story và thông báo rõ rằng scoring cũ cần được tính lại.
- Giữ giao diện hoạt động tốt trên màn hình nhỏ và nội dung dài.

**Hoàn tất khi:** người dùng có thể dịch → đọc đối chiếu → sửa → chọn bản dùng mà không mất nguồn.

### Giai đoạn 5 — Kiểm thử, rollout và theo dõi (0.5–1 ngày)

- Chạy unit/integration tests và build API/web.
- Kiểm tra với mẫu đánh giá đã duyệt.
- Rollout theo feature flag hoặc bật trước cho nguồn/candidate đã xác nhận quyền.
- Theo dõi tỷ lệ lỗi provider, thời gian xử lý, số lần thử lại, tỷ lệ sửa nhiều và phản hồi biên tập.

**Hoàn tất khi:** không có lỗi ghi đè nguồn, task lỗi hiển thị đúng, và chất lượng đạt ngưỡng đã thống nhất.

## 7. Kiểm Thử

### Backend

- Prompt giữ nội dung cuối truyện, phủ định, tên riêng, đại từ, lời thoại và xuống đoạn.
- Input dài trong giới hạn được gửi đầy đủ; nội dung vượt giới hạn không bị cắt âm thầm.
- Schema từ chối output sai/thiếu; provider thất bại không tạo trạng thái `COMPLETED`.
- Candidate không có quyền không enqueue được; quyền đã xác nhận mới được phép dịch.
- Dịch thành công không thay đổi source fields hoặc active content.
- Chọn bản dịch cập nhật đồng bộ nội dung active; chọn source khôi phục đúng bản gốc.
- Source hash đổi làm bản dịch cũ hết hiệu lực; job trùng/retry không ghi đè chỉnh sửa tay.
- Cập nhật localization không làm mất metadata scoring/bookmark/ghi chú.
- Legacy candidate có `rawOriginal*` vẫn render đúng và không bị migration phá hủy.

### Frontend

- Nút dịch bị vô hiệu hóa/ẩn đúng khi quyền chưa xác nhận hoặc không cho phép.
- Trạng thái queue, lỗi, thử lại và kết quả được hiển thị đúng.
- Sửa bản dịch không làm đổi source; chuyển active version cập nhật đúng nội dung.
- Bản dịch dài, source thiếu hoặc metadata cũ không làm UI crash.
- Người dùng được cảnh báo khi chuyển bản active khiến điểm chấm có thể lỗi thời.

### Đánh giá chất lượng

Ít nhất hai người đọc đánh giá độc lập 15–20 truyện được phép sử dụng theo thang 1–5. Mục tiêu khởi đầu:

- Điểm trung vị **từ 4/5 trở lên** ở độ tự nhiên và giữ giọng.
- Không có lỗi nghiêm trọng về cốt truyện, phủ định, quan hệ nhân vật hoặc kết thúc.
- Không bỏ đoạn/chi tiết quan trọng và không tự thêm sự kiện.
- Mọi mẫu không đạt được ghi lại để bổ sung vào prompt regression set.

## 8. Tiêu Chí Nghiệm Thu

- Người dùng có thể tạo bản dịch tiếng Việt từ một candidate đủ điều kiện và xem song song với nguồn.
- Bản dịch nghe tự nhiên, giữ giọng và cảm xúc; không dịch máy từng chữ, không tự viết lại cốt truyện.
- Bản gốc luôn còn nguyên và có thể khôi phục làm nội dung active.
- Dịch xong không tự động thay nội dung đang dùng; người dùng chủ động chọn.
- Scoring và adaptation dùng đúng phiên bản active.
- Lỗi provider, lỗi schema, giới hạn nội dung và quyền không hợp lệ đều được thông báo rõ.
- Không cài thêm thư viện/model mới nếu provider hiện tại đáp ứng được.

## 9. Rủi Ro Và Cách Giảm Thiểu

| Rủi ro | Giảm thiểu |
| --- | --- |
| Prompt “hay” nhưng làm đổi tình tiết hoặc bối cảnh | Tách chuyển ngữ khỏi adaptation; prompt có invariant rõ; yêu cầu duyệt song ngữ |
| Truyện dài bị mất phần cuối | Không cắt ngầm; chia đoạn hoặc báo lỗi; test nội dung cuối |
| Retry ghi đè bản dịch đã biên tập | Lưu source hash, khóa theo trạng thái, không retry tự động sau khi có chỉnh sửa tay |
| Scoring/adaptation dùng nhầm phiên bản | Dùng active version làm hợp đồng duy nhất cho pipeline hiện có |
| Metadata bị ghi đè bởi worker chạy song song | Đọc metadata mới nhất và merge có kiểm soát; kiểm thử race giữa scoring và localization |
| Dịch nội dung không có quyền sử dụng | Chặn trước khi enqueue, yêu cầu xác nhận, lưu nguồn/ghi công và hỗ trợ xử lý yêu cầu gỡ |
| Chất lượng thay đổi theo model/provider | Lưu provider/model/prompt version và regression set; cho phép sửa thủ công |

## 10. Các File Dự Kiến Thay Đổi

**API**

- `apps/api/src/modules/ai/prompts/story-localization.prompt.ts`
- `apps/api/src/modules/ai/llm-provider.interface.ts`
- `apps/api/src/modules/ai/providers/*-llm.provider.ts`
- `apps/api/src/modules/discovery/discovery-candidates.service.ts`
- `apps/api/src/modules/discovery/discovery.controller.ts` hoặc controller candidate chuyên biệt
- `apps/api/src/queue/queue.module.ts`
- Thêm localization queue service và processor trong `apps/api/src/queue/`
- Tests prompt, service, processor và discovery integration

**Web**

- `apps/web/src/features/discovery/components/CandidateDetailPane.tsx`
- `apps/web/src/features/discovery/api/discovery.api.ts`
- `apps/web/src/shared/types/story.ts`
- Tests/component checks liên quan nếu đã có test harness phù hợp

**Không dự kiến ở MVP:** Prisma schema/migration hoặc dependency mới.
