import type {
  DirectionRecommendationItemDto,
  StoryDirectionId,
} from "./story-direction.types.js";

function countMatches(text: string, regex: RegExp): number {
  return (text.match(regex) ?? []).length;
}

/**
 * Estimate an optimal TikTok/IG Carousel panel count (4-20) based on story length
 * and the chosen storytelling direction's pacing.
 */
export function computeRecommendedPanelCount(
  originalText: string | null | undefined,
  direction: StoryDirectionId,
): number {
  const len = (originalText ?? "").trim().length;

  const isCompactDirection =
    direction === "SYMBOLIC_ABSTRACT" ||
    direction === "TEXT_MESSAGE_DIARY" ||
    direction === "LISTICLE_HEALING" ||
    direction === "SINGLE_OBJECT_TIMELINE";

  if (len <= 350) return isCompactDirection ? 6 : 8;
  if (len <= 700) return isCompactDirection ? 8 : 10;
  if (len <= 1300) return isCompactDirection ? 10 : 12;
  if (len <= 2200) return isCompactDirection ? 10 : 14;
  return isCompactDirection ? 12 : 16;
}

/**
 * Deterministic 0ms heuristic direction recommender used when a story does not
 * yet have LLM-generated directionRecommendations (e.g. legacy scored stories
 * or freshly pasted drafts). Purely advisory — the creator always chooses.
 */
export function computeHeuristicDirectionRecommendations(input: {
  title?: string | null;
  originalText?: string | null;
  sourceName?: string | null;
}): DirectionRecommendationItemDto[] {
  const title = (input.title ?? "").trim();
  const body = (input.originalText ?? "").trim();
  const source = (input.sourceName ?? "").toLowerCase();
  const full = `${title}\n${body}`.toLowerCase();

  const scores: Record<StoryDirectionId, { score: number; reason: string }> = {
    CHARACTER_COMIC: {
      score: 68,
      reason:
        "Truyện có tình tiết rõ ràng và nhân vật tương tác, phù hợp dựng mạch truyện khóa nhân vật.",
    },
    SYMBOLIC_ABSTRACT: {
      score: 64,
      reason:
        "Giọng kể giàu cảm xúc nội tâm, dễ chắt lọc thành ẩn dụ tối giản nhiều khoảng trắng.",
    },
    POV_FIRST_PERSON: {
      score: 62,
      reason:
        "Kể theo ngôi thứ nhất giúp người xem nhập vai trực tiếp mà không lo lệch mặt nhân vật.",
    },
    SINGLE_OBJECT_TIMELINE: {
      score: 54,
      reason:
        "Có thể lấy một vật kỷ niệm trung tâm để kể sự thay đổi theo thời gian.",
    },
    TEXT_MESSAGE_DIARY: {
      score: 50,
      reason:
        "Phù hợp trình bày như những dòng nhật ký hoặc tin nhắn ngắn đọc lúc khuya.",
    },
    LISTICLE_HEALING: {
      score: 48,
      reason:
        "Có thể đúc kết thành các lát cắt bài học chữa lành dễ lưu lại.",
    },
  };

  // Dialogue & multi-character cues -> CHARACTER_COMIC
  const dialogueMarks = countMatches(
    body,
    /[""“”]|(?:^|\n)\s*[-–—]\s+/gm,
  );
  const relationMentions = countMatches(
    full,
    /\b(anh ấy|cô ấy|mẹ tôi|bố tôi|bạn gái|bạn trai|chồng|vợ|gia đình|sếp|đồng nghiệp|ông nội|bà nội)\b/gi,
  );
  if (dialogueMarks >= 3 || (relationMentions >= 4 && body.length >= 650)) {
    scores.CHARACTER_COMIC.score += 20;
    scores.CHARACTER_COMIC.reason =
      "Có nhiều đối thoại và tương tác nhân vật rõ nét, rất hợp kể theo tuyến nhân vật cố định.";
  }

  // First-person introspective cues -> POV_FIRST_PERSON & SYMBOLIC_ABSTRACT
  const firstPersonCount = countMatches(
    full,
    /\b(tôi|mình|em|anh)\b/gi,
  );
  if (firstPersonCount >= 6) {
    scores.POV_FIRST_PERSON.score += 18;
    scores.POV_FIRST_PERSON.reason =
      "Lời tự sự ngôi thứ nhất đậm nét, dựng góc nhìn POV (đôi tay, khung cửa, ghế đối diện) rất điện ảnh.";
  }

  // Short poetic / low-dialogue introspective -> SYMBOLIC_ABSTRACT
  if (body.length > 0 && body.length <= 950 && dialogueMarks <= 2) {
    scores.SYMBOLIC_ABSTRACT.score += 22;
    scores.SYMBOLIC_ABSTRACT.reason =
      "Độ dài cô đọng và thiên về độc thoại nội tâm — kể bằng ẩn dụ tối giản + 1 màu điểm nhấn sẽ rất chạm.";
  }

  // Unsent letter / chat / midnight message cues -> TEXT_MESSAGE_DIARY
  const chatDiaryHits = countMatches(
    full,
    /\b(tin nhắn|nhắn tin|chưa gửi|gửi em|gửi anh|thư gửi|nhật ký|2 giờ sáng|3 giờ sáng|đêm khuya|cuộc gọi nhỡ|seen|block|unsent)\b/gi,
  );
  if (chatDiaryHits >= 2 || source.includes("unsent")) {
    scores.TEXT_MESSAGE_DIARY.score += 42;
    scores.TEXT_MESSAGE_DIARY.reason =
      "Nội dung mang hơi hướng thư chưa gửi / tin nhắn đêm khuya, kể dạng màn hình tin nhắn & nhật ký rất bắt mắt.";
  }

  // Anchor object + timeline jump cues -> SINGLE_OBJECT_TIMELINE
  const objectHits = countMatches(
    full,
    /\b(chiếc nhẫn|chiếc khăn|chiếc ô|cây dù|hộp cơm|đôi giày|đôi dép|ghế đá|lá thư|tấm ảnh|chìa khóa|tờ giấy|bức thư|mùa đông|năm ấy|năm sau|nhiều năm)\b/gi,
  );
  if (objectHits >= 2) {
    scores.SINGLE_OBJECT_TIMELINE.score += 28;
    scores.SINGLE_OBJECT_TIMELINE.reason =
      "Có vật kỷ niệm và bước nhảy thời gian rõ rệt — xoay quanh đúng 1 vật thể biến đổi sẽ tạo cú chốt cực mạnh.";
  }

  // Listicle / healing takeaway cues -> LISTICLE_HEALING
  const listicleHits = countMatches(
    full,
    /\b(dấu hiệu|bài học|điều tôi học được|trưởng thành|chữa lành|học cách|buông bỏ|đừng bao giờ|những điều|\d+\s+điều|\d+\s+cách)\b/gi,
  );
  if (listicleHits >= 2) {
    scores.LISTICLE_HEALING.score += 42;
    scores.LISTICLE_HEALING.reason =
      "Giàu thông điệp đúc kết và chữa lành, chia thành từng slide bài học độc lập sẽ kéo lượt Lưu (Save) rất cao.";
  }

  return (Object.entries(scores) as Array<[StoryDirectionId, { score: number; reason: string }]>)
    .map(([direction, entry]) => ({
      direction,
      fitScore: Math.max(40, Math.min(96, Math.round(entry.score))),
      recommendedPanels: computeRecommendedPanelCount(body, direction),
      reason: entry.reason,
    }))
    .sort((a, b) => b.fitScore - a.fitScore)
    .slice(0, 2);
}
