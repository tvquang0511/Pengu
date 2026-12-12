import type { PenguMascotVariant } from "@/brand/components/PenguMascot";

export type PenguEventKey =
  | "COLLECT_RUNNING"
  | "COLLECT_DONE"
  | "SEED_GENERATED"
  | "STORY_APPROVED"
  | "STORY_ADAPTED"
  | "STORYBOARD_READY"
  | "ARTWORK_DONE"
  | "RENDER_DONE"
  | "ZIP_EXPORTED"
  | "SOCIAL_PUBLISHED"
  | "STORAGE_CLEANED"
  | "ACTION_ERROR";

export interface PenguEventScript {
  variant: PenguMascotVariant;
  durationMs?: number;
  lines: string[];
}

export const PENGU_EVENT_SCRIPTS: Record<PenguEventKey, PenguEventScript> = {
  COLLECT_RUNNING: {
    variant: "search",
    durationMs: 4500,
    lines: [
      "Đang soi kính lúp đi săn truyện hay cho bạn...",
      "Chờ xíu nha, mình đang lục tung RSS & Reddit!",
      "Đang đãi cát tìm kịch bản đẫm nước mắt...",
    ],
  },
  COLLECT_DONE: {
    variant: "happy",
    durationMs: 4500,
    lines: [
      "Săn được {{count}} truyện mới rồi! Vào lọc bài đỉnh thôi.",
      "Có {{count}} ứng viên mới toanh trong Inbox nè!",
      "Thu hoạch {{count}} câu chuyện mới, chấm điểm thôi nào!",
    ],
  },
  SEED_GENERATED: {
    variant: "sketch",
    durationMs: 4500,
    lines: [
      "Vừa nặn xong {{count}} cốt truyện từ Ngân hàng Motif!",
      "Đã sáng tạo {{count}} truyện mới tinh, vào đọc thử đi bạn.",
      "Công thức nước mắt đã hoàn tất {{count}} bản thảo!",
    ],
  },
  STORY_APPROVED: {
    variant: "love",
    durationMs: 3800,
    lines: [
      "Chốt đơn truyện này! Cảm xúc quá trời luôn.",
      "Đã duyệt sang Kho truyện, sẵn sàng chuyển thể!",
      "Mình cũng thích truyện này lắm, lên kịch bản thôi!",
    ],
  },
  STORY_ADAPTED: {
    variant: "nod",
    durationMs: 4200,
    lines: [
      "Kịch bản chuyển thể và dàn nhân vật đã vào khuôn!",
      "Chuẩn chỉnh rồi! Bấm tạo Comic chia khung thôi bạn.",
      "Đã lưu trọn bộ nhân vật & mạch truyện cực mượt.",
    ],
  },
  STORYBOARD_READY: {
    variant: "sketch",
    durationMs: 4500,
    lines: [
      "Chia khung Storyboard xong rồi, sẵn sàng lên nét vẽ!",
      "Khởi tạo Comic xong xuôi, qua bước vẽ tranh thôi!",
      "Các khung truyện đã sẵn sàng chờ AI lên màu!",
    ],
  },
  ARTWORK_DONE: {
    variant: "wink",
    durationMs: 4000,
    lines: [
      "Tranh lên màu đẹp quá, soi thử đi bạn!",
      "Xong thêm ảnh mới rồi, nhìn cực kỳ có hồn luôn.",
      "Đẩy ảnh lên Storage mượt mà, chuẩn bị Render nhé!",
    ],
  },
  RENDER_DONE: {
    variant: "render",
    durationMs: 5000,
    lines: [
      "Tách! Hoàn tất {{count}} slide 1080×1350 nét căng!",
      "Render xong {{count}} trang rồi, đẹp chuẩn đăng TikTok!",
      "Bộ {{count}} slide đã ra lò, qua Xuất bản xem ngay!",
    ],
  },
  ZIP_EXPORTED: {
    variant: "export",
    durationMs: 4500,
    lines: [
      "Đóng gói ZIP xong xuôi, mang lên TikTok thôi!",
      "Hộp quà slide + caption đã về máy bạn rồi nè!",
      "Gói ZIP gọn đẹp đã tải xong, chúc bộ này lên xu hướng!",
    ],
  },
  SOCIAL_PUBLISHED: {
    variant: "publish",
    durationMs: 5200,
    lines: [
      "Loa loa! Đã đẩy lệnh đăng tự động lên sóng!",
      "Truyện đã sẵn sàng lên Facebook & Instagram rồi nha!",
      "Lên bài tự động thành công, ngồi chờ tương tác nổ thôi!",
    ],
  },
  STORAGE_CLEANED: {
    variant: "spin",
    durationMs: 4500,
    lines: [
      "Dọn sạch {{mb}} MB ảnh cũ, Storage nhẹ tênh luôn!",
      "Đã quét gọn {{count}} file rác ({{mb}} MB) cho bạn!",
      "Storage thơm tho sạch sẽ rồi nha!",
    ],
  },
  ACTION_ERROR: {
    variant: "fix",
    durationMs: 5000,
    lines: [
      "Ui da, có trục trặc nhỏ rồi. Thử lại phát nhé!",
      "Đợi mình vặn lại con ốc xíu, kiểm tra thông báo góc trên nha.",
      "Hơi vướng nhẹ ở bước này, bạn thử lại xem sao!",
    ],
  },
};

export const BUDDY_RANDOM_MOODS: Array<{
  variant: PenguMascotVariant;
  line: string;
}> = [
  { variant: "wave", line: "Chào bạn! Hôm nay vẽ bộ nào?" },
  { variant: "search", line: "Để mình soi kính lúp tìm truyện hay nhé." },
  { variant: "sketch", line: "Đang phác thảo nét vẽ mới cực mượt!" },
  { variant: "render", line: "Tách! Chuẩn 1080×1350 sắc nét." },
  { variant: "export", line: "Gói ZIP sẵn sàng mang đi đăng!" },
  { variant: "publish", line: "Loa loa! Sắp có tập truyện mới lên sóng!" },
  { variant: "happy", line: "Render xong là lên xu hướng!" },
  { variant: "wink", line: "Kéo mình đi đâu cũng được nha." },
  { variant: "love", line: "Truyện này chạm cảm xúc lắm!" },
  { variant: "think", line: "Đang nghĩ plot twist cho bạn..." },
  { variant: "excited", line: "Xuất ZIP đăng TikTok thôi!" },
  { variant: "walk", line: "Lạch bạch đi săn truyện mới..." },
  { variant: "spin", line: "Xoay một vòng lấy cảm hứng!" },
  { variant: "run", line: "Chạy deadline 10 khung tranh!" },
  { variant: "draw", line: "Thêm một ngôi sao cho đẹp nè." },
  { variant: "nod", line: "Ý tưởng này duyệt luôn!" },
  { variant: "sleep", line: "Khò khò... bấm cái nữa dậy liền." },
  { variant: "fix", line: "Có lỗi gì cứ để mình vặn lại cho!" },
  { variant: "hero", line: "Pengu luôn sẵn sàng!" },
];

export function resolvePenguEventReaction(
  event: PenguEventKey,
  vars?: Record<string, string | number>,
): { variant: PenguMascotVariant; line: string; durationMs: number } {
  const script = PENGU_EVENT_SCRIPTS[event];
  const rawLine =
    script.lines[Math.floor(Math.random() * script.lines.length)] ??
    script.lines[0];

  const line = vars
    ? rawLine.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
        vars[key] !== undefined ? String(vars[key]) : "",
      )
    : rawLine.replace(/\s*\{\{\w+\}\}\s*/g, " ").trim();

  return {
    variant: script.variant,
    line,
    durationMs: script.durationMs ?? 4200,
  };
}
