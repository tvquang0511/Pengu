export type CaptionPlatform = "FACEBOOK" | "INSTAGRAM" | "TIKTOK";

export interface SmartCaptionPromptInput {
  platform: CaptionPlatform;
  comicTitle: string;
  direction: string;
  openingHook?: string;
  panelLines: string[];
  brandName?: string;
  toneOfVoice?: string;
  targetAudience?: string;
  hashtagBank?: string[];
  watermarkText?: string | null;
  customNote?: string;
}

export interface SmartCaptionResult {
  platform: CaptionPlatform;
  hook: string;
  body: string;
  cta: string;
  hashtags: string[];
  fullCaption: string;
}

export function buildSmartCaptionPrompt(input: SmartCaptionPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const platformRules: Record<CaptionPlatform, string> = {
    FACEBOOK: `NỀN TẢNG FACEBOOK PAGE (Bài nhiều ảnh):
- hook: 1–2 dòng mở đầu thật cuốn để hiện rõ trước nút "Xem thêm" (tối đa 120 ký tự).
- body: 2–4 câu dẫn cảm xúc, tuyệt đối KHÔNG spoil kết truyện ở slide cuối để người đọc lướt hết bộ ảnh.
- cta: 1 câu hỏi mở đời thường kích thích người đọc bình luận chia sẻ trải nghiệm.
- hashtags: 3–5 hashtag tiếng Việt sạch, không spam.`,
    INSTAGRAM: `NỀN TẢNG INSTAGRAM CAROUSEL:
- hook: 1 dòng mở đầu tinh tế, đánh thẳng tâm trạng.
- body: 2–3 dòng ngắn, nhịp xuống dòng thoáng, giàu dư âm.
- cta: 1 câu kêu gọi nhẹ nhàng "Lưu lại để đọc khi cần" hoặc "Gửi cho một người bạn đang nghĩ tới".
- hashtags: 8–12 hashtag kết hợp tag lớn và tag ngách tiếng Việt.`,
    TIKTOK: `NỀN TẢNG TIKTOK PHOTO MODE:
- hook: 1 câu cực ngắn (dưới 75 ký tự) đánh thẳng vào cảm xúc để dừng ngón tay.
- body: tối đa 1 câu ngắn (hoặc để trống nếu hook đã đủ mạnh).
- cta: 1 câu ngắn hỏi cảm nhận ở phần bình luận.
- hashtags: 5–7 hashtag ngắn gọn dễ lên xu hướng (#tiktokcomic, #truyentranh...).`,
  };

  const systemInstruction = `Bạn là Social Media Copywriter chuyên viết caption cho kênh truyện tranh ngắn Việt Nam "${input.brandName || "Pengu Truyện Tranh"}".
Giọng văn thương hiệu: ${input.toneOfVoice || "Ấm áp, đồng cảm, đời thường, sâu sắc nhưng không giáo điều"}.
Đối tượng đọc: ${input.targetAudience || "Người trẻ 18–30 tuổi tại Việt Nam"}.

${platformRules[input.platform]}

TRẢ VỀ DUY NHẤT 1 JSON HỢP LỆ (không giải thích thêm):
{
  "hook": "...",
  "body": "...",
  "cta": "...",
  "hashtags": ["#tag1", "#tag2"]
}`;

  const excerpt = input.panelLines.slice(0, 6).join("\n");
  const userPrompt = `Tiêu đề truyện: ${input.comicTitle}
Hướng kể chuyện: ${input.direction}
${input.openingHook ? `Hook gốc: ${input.openingHook}\n` : ""}Trích lời các khung đầu (KHÔNG spoil kết):
${excerpt}
${input.hashtagBank?.length ? `\nKho hashtag thương hiệu ưu tiên dùng: ${input.hashtagBank.join(" ")}` : ""}
${input.customNote ? `\nYêu cầu thêm của biên tập viên: ${input.customNote}` : ""}`;

  return { systemInstruction, userPrompt };
}

export function buildFallbackSmartCaption(
  input: SmartCaptionPromptInput,
): SmartCaptionResult {
  const hook = (input.openingHook || input.comicTitle).trim();
  const baseTags =
    input.hashtagBank && input.hashtagBank.length > 0
      ? input.hashtagBank
      : ["#pengu", "#truyentranh", "#tamsu", "#chualanh"];

  const platformExtras: Record<CaptionPlatform, string[]> = {
    FACEBOOK: ["#chuyenngan", "#truyentranhngan"],
    INSTAGRAM: [
      "#truyentranhngan",
      "#camxuc",
      "#chuyenngan",
      "#saigon",
      "#tuoithanhxuan",
      "#doodle",
    ],
    TIKTOK: ["#tiktokcomic", "#xuhuong", "#truyentranhtiktok"],
  };

  const maxTags =
    input.platform === "FACEBOOK" ? 5 : input.platform === "TIKTOK" ? 6 : 10;
  const hashtags = Array.from(
    new Set([...baseTags, ...platformExtras[input.platform]]),
  ).slice(0, maxTags);

  const body =
    input.platform === "TIKTOK"
      ? "Lướt hết để xem cái kết nhé."
      : `Có những câu chuyện nhìn tưởng bình thường, nhưng đọc đến khung cuối mới thấy chạnh lòng.${input.watermarkText ? `\n— ${input.watermarkText}` : ""}`;

  const cta =
    input.platform === "INSTAGRAM"
      ? "Lưu lại để đọc khi cần, hoặc gửi cho người bạn đang nghĩ tới."
      : "Bạn đã từng trải qua cảm giác này chưa? Chia sẻ ở phần bình luận nhé.";

  const fullCaption = [hook, body, cta, hashtags.join(" ")]
    .filter((part) => part && part.trim().length > 0)
    .join("\n\n");

  return {
    platform: input.platform,
    hook,
    body,
    cta,
    hashtags,
    fullCaption,
  };
}
