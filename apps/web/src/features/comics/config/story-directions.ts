export type StoryDirectionId =
  | "CHARACTER_COMIC"
  | "SYMBOLIC_ABSTRACT"
  | "POV_FIRST_PERSON"
  | "SINGLE_OBJECT_TIMELINE"
  | "TEXT_MESSAGE_DIARY"
  | "LISTICLE_HEALING";

export interface StoryDirectionMeta {
  id: StoryDirectionId;
  name: string;
  shortLabel: string;
  tagline: string;
  bestFor: string;
  requiresCharacters: boolean;
  slotOptions: Array<{ value: string; label: string }>;
  defaultSlotValue: string;
}

export const STORY_DIRECTIONS: StoryDirectionMeta[] = [
  {
    id: "CHARACTER_COMIC",
    name: "Bám sát nhân vật",
    shortLabel: "Khóa nhân vật",
    tagline: "Khóa ngoại hình & trang phục nhân vật xuyên suốt 10–16 khung.",
    bestFor: "Truyện dài có đối thoại, hành động và xung đột giữa 2–3 nhân vật.",
    requiresCharacters: true,
    slotOptions: [
      { value: "WIDE_SHOT", label: "WIDE_SHOT (Toàn cảnh)" },
      { value: "MEDIUM_SHOT", label: "MEDIUM_SHOT (Trung cảnh)" },
      { value: "CLOSE_UP", label: "CLOSE_UP (Cận mặt)" },
      { value: "OVER_SHOULDER", label: "OVER_SHOULDER (Qua vai)" },
      { value: "TOP_DOWN", label: "TOP_DOWN (Từ trên xuống)" },
    ],
    defaultSlotValue: "MEDIUM_SHOT",
  },
  {
    id: "SYMBOLIC_ABSTRACT",
    name: "Ẩn dụ & Trừu tượng",
    shortLabel: "Ẩn dụ trừu tượng",
    tagline: "Mỗi khung 1 biểu tượng tối giản + khoảng trắng lớn + 1 màu điểm nhấn.",
    bestFor: "Tản văn buồn, độc thoại nội tâm, chiêm nghiệm giàu sức gợi.",
    requiresCharacters: false,
    slotOptions: [
      { value: "TEXT_TOP", label: "TEXT_TOP (Chữ ở trên · Hình bên dưới)" },
      {
        value: "TEXT_CENTER",
        label: "TEXT_CENTER (Chữ chính giữa · Hình tối giản ở đáy)",
      },
      {
        value: "TEXT_BOTTOM",
        label: "TEXT_BOTTOM (Hình ở trên · Chữ chốt bên dưới)",
      },
    ],
    defaultSlotValue: "TEXT_TOP",
  },
  {
    id: "POV_FIRST_PERSON",
    name: "Góc nhìn thứ nhất (POV)",
    shortLabel: "Góc nhìn POV",
    tagline: "Nhìn từ đôi mắt người kể — không lộ mặt, không lo AI vẽ lệch mặt.",
    bestFor: "Tự sự ngôi thứ nhất ('Tôi...'), hồi ức hẹn hò hoặc chia ly.",
    requiresCharacters: false,
    slotOptions: [
      { value: "POV_HANDS", label: "POV_HANDS (Đôi tay cầm vật / hành động)" },
      {
        value: "POV_ACROSS_TABLE",
        label: "POV_ACROSS_TABLE (Nhìn đối diện / ghế trống)",
      },
      { value: "POV_WINDOW", label: "POV_WINDOW (Nhìn qua cửa kính / hiên mưa)" },
      { value: "POV_WALKING", label: "POV_WALKING (Góc nhìn bước đi)" },
      {
        value: "POV_CLOSE_OBJECT",
        label: "POV_CLOSE_OBJECT (Cận vật kỷ niệm trên tay)",
      },
    ],
    defaultSlotValue: "POV_HANDS",
  },
  {
    id: "SINGLE_OBJECT_TIMELINE",
    name: "Một vật thể qua thời gian",
    shortLabel: "Một vật thể",
    tagline: "Cả bộ truyện xoay quanh 1 vật kỷ niệm biến đổi theo thời gian.",
    bestFor: "Truyện có vật kỷ niệm rõ nét & bước nhảy thời gian tạo cú chốt.",
    requiresCharacters: false,
    slotOptions: [
      { value: "TEXT_TOP", label: "TEXT_TOP (Chữ ở trên · Vật thể bên dưới)" },
      {
        value: "TEXT_CENTER",
        label: "TEXT_CENTER (Chữ chính giữa · Chi tiết ở đáy)",
      },
      {
        value: "TEXT_BOTTOM",
        label: "TEXT_BOTTOM (Vật thể ở trên · Chữ chốt bên dưới)",
      },
    ],
    defaultSlotValue: "TEXT_TOP",
  },
  {
    id: "TEXT_MESSAGE_DIARY",
    name: "Tin nhắn & Nhật ký",
    shortLabel: "Tin nhắn / Nhật ký",
    tagline: "Thư chưa gửi, dòng tin nhắn nửa đêm xen kẽ khung tranh tâm trạng.",
    bestFor: "Thư chưa gửi (unsentletters), đoạn chat chia tay, tâm sự đêm khuya.",
    requiresCharacters: false,
    slotOptions: [
      { value: "UNSENT_NOTE", label: "UNSENT_NOTE (Ghi chú / thư chưa gửi)" },
      { value: "CHAT_SCREEN", label: "CHAT_SCREEN (Khung tin nhắn)" },
      { value: "MOOD_ARTWORK", label: "MOOD_ARTWORK (Tranh tâm trạng xen kẽ)" },
    ],
    defaultSlotValue: "UNSENT_NOTE",
  },
  {
    id: "LISTICLE_HEALING",
    name: "Lát cắt & Chữa lành",
    shortLabel: "Cẩm nang chữa lành",
    tagline: "Mỗi khung 1 thông điệp đúc kết độc lập — cực dễ kéo lượt Lưu.",
    bestFor: "Bài học trưởng thành, dấu hiệu tâm lý, lời nhắn chữa lành.",
    requiresCharacters: false,
    slotOptions: [
      { value: "TEXT_TOP", label: "TEXT_TOP (Ý chính ở trên · Minh họa dưới)" },
      {
        value: "TEXT_CENTER",
        label: "TEXT_CENTER (Câu nhấn chính giữa khoảng trắng)",
      },
      {
        value: "TEXT_BOTTOM",
        label: "TEXT_BOTTOM (Minh họa ở trên · Câu chốt dưới)",
      },
    ],
    defaultSlotValue: "TEXT_TOP",
  },
];

export const STORY_DIRECTION_MAP: Record<StoryDirectionId, StoryDirectionMeta> =
  Object.fromEntries(STORY_DIRECTIONS.map((d) => [d.id, d])) as Record<
    StoryDirectionId,
    StoryDirectionMeta
  >;

export function getStoryDirectionMeta(raw?: string | null): StoryDirectionMeta {
  const key = (raw ?? "CHARACTER_COMIC").toUpperCase() as StoryDirectionId;
  return STORY_DIRECTION_MAP[key] ?? STORY_DIRECTION_MAP.CHARACTER_COMIC;
}

export function isArtStyleCompatibleWithDirection(
  artStyle: { visualRules?: Record<string, unknown> | null },
  direction: StoryDirectionId,
): boolean {
  const rules = artStyle.visualRules ?? {};
  const supported = rules.supportedDirections;
  if (Array.isArray(supported) && supported.length > 0) {
    return supported.includes(direction) || supported.includes("ALL");
  }
  // Legacy fallback
  if (rules.visualMode === "SYMBOLIC_ABSTRACT") {
    return (
      direction === "SYMBOLIC_ABSTRACT" ||
      direction === "SINGLE_OBJECT_TIMELINE" ||
      direction === "LISTICLE_HEALING"
    );
  }
  return direction === "CHARACTER_COMIC" || direction === "POV_FIRST_PERSON";
}

export function estimateRecommendedPanels(
  originalText: string | null | undefined,
  direction: StoryDirectionId,
): number {
  const len = (originalText ?? "").trim().length;
  const isCompact =
    direction === "SYMBOLIC_ABSTRACT" ||
    direction === "TEXT_MESSAGE_DIARY" ||
    direction === "LISTICLE_HEALING" ||
    direction === "SINGLE_OBJECT_TIMELINE";

  if (len <= 350) return isCompact ? 6 : 8;
  if (len <= 700) return isCompact ? 8 : 10;
  if (len <= 1300) return isCompact ? 10 : 12;
  if (len <= 2200) return isCompact ? 10 : 14;
  return isCompact ? 12 : 16;
}
