import {
  StoryDirectionEnum,
  type DirectionPanelPromptContext,
  type StoryDirectionDefinition,
  type StoryDirectionId,
  type StoryDirectionPublicDto,
} from "./story-direction.types.js";

const CAMERA_SLOT_OPTIONS = [
  { value: "WIDE_SHOT", label: "WIDE_SHOT (Toàn cảnh)" },
  { value: "MEDIUM_SHOT", label: "MEDIUM_SHOT (Trung cảnh)" },
  { value: "CLOSE_UP", label: "CLOSE_UP (Cận mặt)" },
  { value: "OVER_SHOULDER", label: "OVER_SHOULDER (Qua vai)" },
  { value: "TOP_DOWN", label: "TOP_DOWN (Từ trên xuống)" },
];

const TEXT_PLACEMENT_SLOT_OPTIONS = [
  { value: "TEXT_TOP", label: "TEXT_TOP (Chữ ở trên · Hình bên dưới)" },
  {
    value: "TEXT_CENTER",
    label: "TEXT_CENTER (Chữ chính giữa · Hình tối giản ở đáy)",
  },
  { value: "TEXT_BOTTOM", label: "TEXT_BOTTOM (Hình ở trên · Chữ chốt bên dưới)" },
];

const POV_SLOT_OPTIONS = [
  { value: "POV_HANDS", label: "POV_HANDS (Đôi tay cầm vật / hành động)" },
  {
    value: "POV_ACROSS_TABLE",
    label: "POV_ACROSS_TABLE (Nhìn sang đối diện / ghế trống)",
  },
  {
    value: "POV_WINDOW",
    label: "POV_WINDOW (Nhìn qua cửa kính / hiên mưa)",
  },
  { value: "POV_WALKING", label: "POV_WALKING (Góc nhìn bước đi / con đường)" },
  {
    value: "POV_CLOSE_OBJECT",
    label: "POV_CLOSE_OBJECT (Cận vật kỷ niệm trên tay)",
  },
];

const DIARY_SLOT_OPTIONS = [
  { value: "CHAT_SCREEN", label: "CHAT_SCREEN (Khung tin nhắn / đoạn chat)" },
  {
    value: "UNSENT_NOTE",
    label: "UNSENT_NOTE (Ghi chú nửa đêm / thư chưa gửi)",
  },
  {
    value: "MOOD_ARTWORK",
    label: "MOOD_ARTWORK (Tranh minh họa tâm trạng xen kẽ)",
  },
];

function placementGuidance(cameraAngle?: string | null): string {
  if (cameraAngle === "TEXT_BOTTOM") {
    return "Place the minimalist illustration in the upper 60% of the pure white canvas, leaving open empty space at the bottom for the closing caption.";
  }
  if (cameraAngle === "TEXT_CENTER") {
    return "Place only tiny minimalist symbolic details near the bottom 35% of the pure white canvas, leaving generous open empty space in the middle for centered narration.";
  }
  return "Place the illustration in the lower 65% of the pure white canvas, leaving generous empty space at the top third for narration.";
}

const DIRECTION_DEFINITIONS: Record<StoryDirectionId, StoryDirectionDefinition> =
  {
    CHARACTER_COMIC: {
      id: "CHARACTER_COMIC",
      name: "Bám sát nhân vật",
      shortLabel: "Khóa nhân vật",
      tagline: "Khóa ngoại hình & trang phục nhân vật xuyên suốt 10–16 khung.",
      description:
        "Kể chuyện có tuyến nhân vật rõ ràng, hành động, biểu cảm và bối cảnh cụ thể qua từng khung tranh.",
      bestFor:
        "Truyện tâm sự dài, drama tình cảm, gia đình có đối thoại và cao trào giữa 2–3 nhân vật.",
      requiresCharacters: true,
      panelSlotMode: "CAMERA_ANGLE",
      slotOptions: CAMERA_SLOT_OPTIONS,
      defaultSlotValue: "MEDIUM_SHOT",
      defaultRenderRules: {},
      buildAdaptationInstruction: () =>
        "HƯỚNG ĐI: CHARACTER_COMIC (Bám sát nhân vật). Trích xuất đầy đủ 1–3 nhân vật chính kèm ngoại hình cố định (kiểu tóc, đặc điểm nhận dạng) và trang phục nhất quán để AI vẽ giống nhau xuyên suốt truyện.",
      buildStoryboardSystemPrompt: ({ targetPanelCount, language }) =>
        `Bạn là Đạo diễn Phân cảnh Truyện Tranh (Storyboard Director) chuyên dựng truyện tranh đọc lướt mạng xã hội (TikTok Photo Mode, Instagram Carousel).
Hãy chia câu chuyện thành ĐÚNG ${targetPanelCount} khung tranh (panels) theo đúng thứ tự panelNumber từ 1 đến ${targetPanelCount} và trả về DUY NHẤT một JSON object hợp lệ (không bọc markdown code fence):
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Mô tả trực quan bối cảnh + nhân vật xuất hiện bằng tiếng Anh ngắn gọn (để làm image prompt)",
      "actionDescription": "Hành động chính của nhân vật bằng tiếng Anh ngắn gọn",
      "expressionDescription": "Biểu cảm khuôn mặt bằng tiếng Anh ngắn gọn",
      "cameraAngle": "WIDE_SHOT | MEDIUM_SHOT | CLOSE_UP | OVER_SHOULDER | TOP_DOWN",
      "background": "Mô tả ngắn phông nền tối giản",
      "narration": "Lời dẫn bằng ngôn ngữ ${language}, NGẮN GỌN dưới 90 ký tự (1-2 câu súc tích)",
      "dialogue": [],
      "characters": [{ "characterName": "Tên nhân vật", "action": "...", "expression": "..." }]
    }
  ]
}
Quy tắc bắt buộc:
- Khung 1 là HOOK mạnh; khung cuối là cao trào hoặc cú chốt cảm xúc.
- Mỗi khung CHỈ dùng "narration" (để "dialogue": []).
- Giữ trang phục, kiểu tóc nhân vật thống nhất xuyên suốt.`,
      buildPanelImageGuidance: (panel: DirectionPanelPromptContext) =>
        [
          panel.cameraAngle ? `Camera angle: ${panel.cameraAngle}.` : "",
          panel.background ? `Background: ${panel.background}.` : "",
        ]
          .filter(Boolean)
          .join(" "),
    },

    SYMBOLIC_ABSTRACT: {
      id: "SYMBOLIC_ABSTRACT",
      name: "Ẩn dụ & Trừu tượng tối giản",
      shortLabel: "Ẩn dụ trừu tượng",
      tagline: "Mỗi khung 1 ẩn dụ thị giác + khoảng trắng lớn + 1 màu điểm nhấn.",
      description:
        "Không khóa nhân vật chi tiết; ưu tiên biểu tượng cô đọng, tối giản, chữ viết tay không khung viền giàu chất thơ.",
      bestFor:
        "Tản văn buồn, độc thoại nội tâm, chiêm nghiệm, truyện ngắn ít đối thoại nhưng giàu sức gợi.",
      requiresCharacters: false,
      panelSlotMode: "TEXT_PLACEMENT",
      slotOptions: TEXT_PLACEMENT_SLOT_OPTIONS,
      defaultSlotValue: "TEXT_TOP",
      defaultRenderRules: {
        borderStyle: "none",
        boxStyle: "none",
        preserveWhitespace: true,
        fontSize: 44,
      },
      buildAdaptationInstruction: () =>
        `HƯỚNG ĐI: SYMBOLIC_ABSTRACT (Ẩn dụ & Trừu tượng tối giản).
- KHÔNG cần tạo bảng nhân vật chi tiết (để "characters": []).
- Thay vì mô tả quần áo nhân vật, hãy tập trung vào chuỗi biểu tượng/vật thể ẩn dụ giàu cảm xúc trong "emotionalBeats" và chọn 1 vật thể điểm nhấn xuyên suốt.`,
      buildStoryboardSystemPrompt: ({
        targetPanelCount,
        language,
        accentColorName,
      }) =>
        `Bạn là Đạo diễn Nghệ thuật chuyên kể chuyện bằng TRUYỆN TRANH ẨN DỤ TỐI GIẢN (SYMBOLIC_ABSTRACT) cực viral trên TikTok/Instagram.
Hãy chuyển hóa câu chuyện thành ĐÚNG ${targetPanelCount} khung (panelNumber từ 1 đến ${targetPanelCount}) và trả về DUY NHẤT JSON hợp lệ:
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "English minimalist symbolic visual metaphor on pure white background with 60-70% empty negative space, ONE single ${accentColorName} accent motif only",
      "actionDescription": "Short minimalist visual detail in English",
      "expressionDescription": "Simple dot-eye mood or 'none'",
      "cameraAngle": "TEXT_TOP | TEXT_CENTER | TEXT_BOTTOM",
      "textPlacement": "top | center | bottom",
      "background": "pure solid white negative space",
      "narration": "Lời dẫn giàu chất thơ bằng ${language} (10-18 từ, dưới 85 ký tự)",
      "dialogue": [],
      "characters": []
    }
  ]
}
QUY TẮC BẮT BUỘC:
1. KHÔNG khóa ngoại hình nhân vật chi tiết (luôn để "characters": []). Nếu có hình người, chỉ là hình que đầu tròn mắt chấm tối giản.
2. ĐA DẠNG HÓA CHỦ THỂ (CHỐNG LẶP): KHÔNG vẽ mãi 1 hình người đứng thẳng ở mọi khung! Luân phiên tự nhiên giữa: (a) cận đôi tay đưa/cầm vật, (b) hình người nhỏ lọt thỏm giữa khoảng trắng, (c) chỉ có 1 vật thể biểu tượng duy nhất không có người.
3. Mỗi khung chỉ 1 hình ảnh biểu tượng đắt giá, chừa 60–70% nền trắng trống, dùng tối đa 1 màu điểm nhấn (${accentColorName}) cho đúng 1 sợi chỉ cảm xúc xuyên suốt từ khung 1 đến khung cuối.
4. Đan xen nhịp bố cục: ~70% TEXT_TOP, 1–2 khung lắng sâu TEXT_CENTER, 1 khung chốt TEXT_BOTTOM.
5. Mọi khung có "narration" giàu chất thơ (40–80 ký tự) và tuyệt đối để "dialogue": [].`,
      buildPanelImageGuidance: (panel: DirectionPanelPromptContext) =>
        [
          placementGuidance(panel.cameraAngle),
          "Minimalist symbolic metaphor with 60-70% open negative space. NO panel borders, NO frames, NO cluttered scenery.",
        ].join(" "),
    },

    POV_FIRST_PERSON: {
      id: "POV_FIRST_PERSON",
      name: "Góc nhìn thứ nhất (POV)",
      shortLabel: "Góc nhìn POV",
      tagline: "Toàn bộ khung nhìn từ đôi mắt người kể — không lo lệch mặt.",
      description:
        "Tất cả khung tranh thể hiện từ góc nhìn thứ nhất (đôi bàn tay cầm lá thư, ghế đối diện trống, cửa kính mưa rơi), tạo cảm giác nhập vai điện ảnh.",
      bestFor:
        "Truyện tự sự ngôi thứ nhất ('Tôi...'), hồi ức hẹn hò, chia ly hoặc tâm sự đêm khuya.",
      requiresCharacters: false,
      panelSlotMode: "POV_FRAMING",
      slotOptions: POV_SLOT_OPTIONS,
      defaultSlotValue: "POV_HANDS",
      defaultRenderRules: {},
      buildAdaptationInstruction: () =>
        `HƯỚNG ĐI: POV_FIRST_PERSON (Góc nhìn thứ nhất — đôi mắt người kể).
- Người kể (nhân vật "Tôi") KHÔNG bao giờ lộ khuôn mặt, chỉ xuất hiện qua đôi bàn tay, bước chân hoặc góc nhìn trước mắt.
- Chỉ đưa vào "characters" nhân vật đối diện (nếu thật sự cần) hoặc để "characters": [] nếu truyện tập trung vào không gian và đạo cụ.`,
      buildStoryboardSystemPrompt: ({ targetPanelCount, language }) =>
        `Bạn là Đạo diễn Phân cảnh chuyên thể loại GÓC NHÌN THỨ NHẤT (POV_FIRST_PERSON) cho TikTok/Instagram Carousel.
Hãy chia câu chuyện thành ĐÚNG ${targetPanelCount} khung (panelNumber 1..${targetPanelCount}) và trả về DUY NHẤT JSON hợp lệ:
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "First-person POV shot from the narrator's eyes (e.g. narrator's hands holding a folded bus ticket, or looking across a cafe table at an empty chair), NEVER showing the narrator's own face",
      "actionDescription": "Subtle first-person gesture or visual focus in English",
      "expressionDescription": "Atmospheric mood in English",
      "cameraAngle": "POV_HANDS | POV_ACROSS_TABLE | POV_WINDOW | POV_WALKING | POV_CLOSE_OBJECT",
      "background": "Intimate environmental backdrop in English",
      "narration": "Lời tự sự ngôi thứ nhất bằng ${language} dưới 90 ký tự",
      "dialogue": [],
      "characters": []
    }
  ]
}
QUY TẮC BẮT BUỘC:
- MỌI KHUNG ĐỀU LÀ FIRST-PERSON POV: tuyệt đối KHÔNG vẽ khuôn mặt nhân vật chính ("Tôi").
- Tập trung vào đôi bàn tay, vật cầm trên tay, bóng lưng người kia, ghế trống đối diện, khung cửa mưa.
- Luôn để "dialogue": [].`,
      buildPanelImageGuidance: (panel: DirectionPanelPromptContext) => {
        const framingMap: Record<string, string> = {
          POV_HANDS:
            "First-person POV looking down at the narrator's hands interacting with the key object.",
          POV_ACROSS_TABLE:
            "First-person POV seated looking across a table or room toward the subject or empty seat.",
          POV_WINDOW:
            "First-person POV gazing through a window or doorway with emotional lighting.",
          POV_WALKING:
            "First-person POV walking forward down a street or hallway.",
          POV_CLOSE_OBJECT:
            "Intimate first-person close-up of a meaningful personal object held or resting in front of the viewer.",
        };
        const framing =
          (panel.cameraAngle && framingMap[panel.cameraAngle]) ||
          "First-person POV from the narrator's eyes.";
        return `${framing} Strictly NEVER show the narrator's own face, NO third-person view of the narrator, NO mirror reflection showing the narrator's face; keep the viewer 100% immersed in first-person perspective.`;
      },
    },

    SINGLE_OBJECT_TIMELINE: {
      id: "SINGLE_OBJECT_TIMELINE",
      name: "Một vật thể qua thời gian",
      shortLabel: "Một vật thể",
      tagline: "Cả bộ truyện xoay quanh đúng 1 vật kỷ niệm biến đổi theo thời gian.",
      description:
        "Khóa chặt 1 vật thể hoặc 1 góc không gian cố định xuyên suốt các khung (VD: 2 đôi dép trước cửa → 1 đôi; ghế đá qua 4 mùa) tạo cú chốt cảm xúc cực mạnh.",
      bestFor:
        "Truyện có vật kỷ niệm rõ nét, bước nhảy thời gian dài, chia ly lặng lẽ hoặc hoài niệm.",
      requiresCharacters: false,
      panelSlotMode: "TEXT_PLACEMENT",
      slotOptions: TEXT_PLACEMENT_SLOT_OPTIONS,
      defaultSlotValue: "TEXT_TOP",
      defaultRenderRules: {
        borderStyle: "none",
        boxStyle: "none",
        preserveWhitespace: true,
        fontSize: 42,
      },
      buildAdaptationInstruction: () =>
        `HƯỚNG ĐI: SINGLE_OBJECT_TIMELINE (Một vật thể qua dòng thời gian).
- Không cần khóa nhân vật ("characters": []).
- Hãy chọn ra ĐÚNG 1 VẬT THỂ / KHÔNG GIAN MỎ NEO (Anchor Object, VD: chiếc ghế đá, đôi dép trước cửa, hộp cơm, chiếc nhẫn) làm trung tâm cho toàn bộ "emotionalBeats", mô tả cách vật đó thay đổi trạng thái theo từng mốc thời gian của câu chuyện.`,
      buildStoryboardSystemPrompt: ({
        targetPanelCount,
        language,
        accentColorName,
      }) =>
        `Bạn là Đạo diễn Nghệ thuật chuyên dòng truyện MỘT VẬT THỂ QUA THỜI GIAN (SINGLE_OBJECT_TIMELINE).
Hãy chọn ĐÚNG 1 vật thể / góc không gian mỏ neo đại diện cho cả câu chuyện và dựng thành ĐÚNG ${targetPanelCount} khung (panelNumber 1..${targetPanelCount}), trả về DUY NHẤT JSON hợp lệ:
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "The EXACT SAME central anchor object/spot seen from a consistent static angle, showing its state at this stage of the timeline (English)",
      "actionDescription": "What changed on/around the anchor object (weather, wear, missing item, light, single ${accentColorName} detail)",
      "expressionDescription": "Emotional atmosphere",
      "cameraAngle": "TEXT_TOP | TEXT_CENTER | TEXT_BOTTOM",
      "textPlacement": "top | center | bottom",
      "background": "clean minimalist canvas highlighting the anchor object",
      "narration": "Lời dẫn súc tích bằng ${language} dưới 85 ký tự",
      "dialogue": [],
      "characters": []
    }
  ]
}
QUY TẮC BẮT BUỘC:
- ĐỊNH NGHĨA 1 CỤM [ANCHOR OBJECT] CỐ ĐỊNH bằng tiếng Anh (VD: "worn wooden park bench under a single streetlamp") và LẶP LẠI NGUYÊN VĂN cụm vật thể đó ở đầu MỌI "sceneDescription" để AI vẽ ảnh giữ đúng 1 hình dáng vật thể duy nhất qua cả ${targetPanelCount} khung.
- Chỉ thay đổi trạng thái xung quanh vật thể theo thời gian (ánh sáng, thời tiết, đồ vật đặt cạnh, dấu vết cũ mòn, vật còn/mất).
- Khung cuối tạo cú chạm cảm xúc mạnh nhất qua sự thay đổi nhỏ nhưng đau nhói của vật thể đó.
- Luôn để "characters": [] và "dialogue": [].`,
      buildPanelImageGuidance: (panel: DirectionPanelPromptContext) =>
        [
          placementGuidance(panel.cameraAngle),
          "Keep the SAME central anchor object at a consistent static framing and scale so viewers feel time passing across slides. Clean minimal background, NO cluttered scenery.",
        ].join(" "),
    },

    TEXT_MESSAGE_DIARY: {
      id: "TEXT_MESSAGE_DIARY",
      name: "Tin nhắn & Nhật ký màn hình",
      shortLabel: "Tin nhắn / Nhật ký",
      tagline: "Thư chưa gửi, dòng tin nhắn nửa đêm xen kẽ minh họa cảm xúc.",
      description:
        "Kể chuyện bằng nhịp tin nhắn bỏ dở, ghi chú nửa đêm (Notes) kết hợp khung tranh tâm trạng cô đọng.",
      bestFor:
        "Thư chưa gửi (r/unsentletters), đoạn chat chia tay, độc thoại lúc 2 giờ sáng.",
      requiresCharacters: false,
      panelSlotMode: "DIARY_SLIDE_TYPE",
      slotOptions: DIARY_SLOT_OPTIONS,
      defaultSlotValue: "UNSENT_NOTE",
      defaultRenderRules: {
        borderStyle: "none",
        boxStyle: "none",
        preserveWhitespace: true,
        fontSize: 42,
      },
      buildAdaptationInstruction: () =>
        `HƯỚNG ĐI: TEXT_MESSAGE_DIARY (Tin nhắn chưa gửi & Nhật ký màn hình).
- Không cần bảng nhân vật chi tiết ("characters": []).
- Chia câu chuyện thành các mảnh tin nhắn / dòng ghi chú đêm khuya ngắn gọn, giàu sức nặng, xen kẽ 2–3 khoảng lặng hình ảnh.`,
      buildStoryboardSystemPrompt: ({ targetPanelCount, language }) =>
        `Bạn là Biên tập viên chuyên dựng chuỗi slide TIN NHẮN & NHẬT KÝ MÀN HÌNH (TEXT_MESSAGE_DIARY) cho TikTok/Instagram.
Hãy chia câu chuyện thành ĐÚNG ${targetPanelCount} khung (panelNumber 1..${targetPanelCount}), trả về DUY NHẤT JSON hợp lệ:
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Minimalist atmospheric visual accompaniment (e.g., glowing phone screen in dark room, tiny paper airplane, midnight clock, or subtle doodle icon at bottom edge, strictly NO text inside image)",
      "actionDescription": "Subtle symbolic detail in English",
      "expressionDescription": "Late-night intimate mood",
      "cameraAngle": "CHAT_SCREEN | UNSENT_NOTE | MOOD_ARTWORK",
      "textPlacement": "center | top | bottom",
      "background": "clean pure negative space for message/diary typography",
      "narration": "Nội dung dòng tin nhắn / dòng nhật ký bằng ${language} (ngắn, tự nhiên, dưới 90 ký tự)",
      "dialogue": [],
      "characters": []
    }
  ]
}
QUY TẮC BẮT BUỘC:
- Đan xen các khung UNSENT_NOTE / CHAT_SCREEN với 2–3 khung MOOD_ARTWORK để tạo nhịp nghỉ.
- Ảnh minh họa tuyệt đối KHÔNG chứa chữ, chỉ chừa khoảng trống lớn để render câu chữ như trang nhật ký / tin nhắn tối giản.
- Luôn để "characters": [] và "dialogue": [].`,
      buildPanelImageGuidance: (panel: DirectionPanelPromptContext) => {
        if (panel.cameraAngle === "MOOD_ARTWORK") {
          return "Place an evocative minimalist emotional illustration in the lower 60% of the clean canvas, leaving open space at top for diary narration. NO text in artwork.";
        }
        return "Ultra-minimalist quiet canvas with 70% empty clean space in the upper/center area for diary/message typography, and only a tiny subtle symbolic icon or phone-glow doodle near the bottom margin. Strictly NO text or UI letters inside the generated image.";
      },
    },

    LISTICLE_HEALING: {
      id: "LISTICLE_HEALING",
      name: "Lát cắt & Bài học chữa lành",
      shortLabel: "Cẩm nang chữa lành",
      tagline: "Mỗi khung là 1 thông điệp đúc kết độc lập — cực dễ kéo Save.",
      description:
        "Biến câu chuyện hoặc chủ đề thành chuỗi slide bài học / dấu hiệu / lời nhắn chữa lành ngắn gọn kèm minh họa tinh tế.",
      bestFor:
        "Nội dung tâm lý, chữa lành sau chia tay, bài học trưởng thành, mẹo cảm xúc kéo lượt Lưu cao.",
      requiresCharacters: false,
      panelSlotMode: "TEXT_PLACEMENT",
      slotOptions: TEXT_PLACEMENT_SLOT_OPTIONS,
      defaultSlotValue: "TEXT_TOP",
      defaultRenderRules: {
        borderStyle: "none",
        boxStyle: "none",
        preserveWhitespace: true,
        fontSize: 44,
      },
      buildAdaptationInstruction: () =>
        `HƯỚNG ĐI: LISTICLE_HEALING (Lát cắt & Bài học chữa lành).
- Không cần nhân vật cố định ("characters": []).
- Rút trích câu chuyện thành 1 tiêu đề mở đầu đồng cảm (HOOK) + chuỗi các lát cắt/bài học ngắn gọn độc lập trong "emotionalBeats" + 1 lời nhắn kết ấm áp để người đọc muốn bấm Lưu (Save).`,
      buildStoryboardSystemPrompt: ({
        targetPanelCount,
        language,
        accentColorName,
      }) =>
        `Bạn là Biên tập viên chuyên dòng slide CẨM NANG & LÁT CẮT CHỮA LÀNH (LISTICLE_HEALING) có tỷ lệ Save/Bookmark cao trên TikTok/Instagram.
Hãy chuyển hóa nội dung thành ĐÚNG ${targetPanelCount} khung (panelNumber 1..${targetPanelCount}), trả về DUY NHẤT JSON hợp lệ:
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Clean minimalist editorial illustration representing this takeaway/insight on open background with 60% negative space and subtle ${accentColorName} highlight",
      "actionDescription": "Simple visual metaphor for the lesson in English",
      "expressionDescription": "Calm reflective mood",
      "cameraAngle": "TEXT_TOP | TEXT_CENTER | TEXT_BOTTOM",
      "textPlacement": "top | center | bottom",
      "background": "clean minimalist negative space",
      "narration": "Khung 1: tiêu đề hook; Khung 2..N-1: '01. ...' mỗi khung 1 ý đúc kết sắc nét bằng ${language} (dưới 90 ký tự); Khung cuối: lời nhắn chữa lành/CTA lưu bài",
      "dialogue": [],
      "characters": []
    }
  ]
}
QUY TẮC BẮT BUỘC:
- Mỗi khung truyền tải trọn vẹn 1 ý rõ ràng, dễ chụp màn hình / lưu lại.
- Khung đầu đặt TEXT_CENTER hoặc TEXT_TOP; các khung ý chính chủ yếu TEXT_TOP; khung kết đặt TEXT_CENTER hoặc TEXT_BOTTOM.
- Luôn để "characters": [] và "dialogue": [].`,
      buildPanelImageGuidance: (panel: DirectionPanelPromptContext) =>
        [
          placementGuidance(panel.cameraAngle),
          "Clean minimalist editorial spot illustration representing a single healing takeaway, generous negative space, NO panel borders, NO text.",
        ].join(" "),
    },
  };

export const ALL_STORY_DIRECTION_IDS: StoryDirectionId[] = [
  "CHARACTER_COMIC",
  "SYMBOLIC_ABSTRACT",
  "POV_FIRST_PERSON",
  "SINGLE_OBJECT_TIMELINE",
  "TEXT_MESSAGE_DIARY",
  "LISTICLE_HEALING",
];

export function normalizeStoryDirection(raw?: unknown): StoryDirectionId {
  const parsed = StoryDirectionEnum.safeParse(
    typeof raw === "string" ? raw.trim().toUpperCase() : undefined,
  );
  return parsed.success ? parsed.data : "CHARACTER_COMIC";
}

export function getStoryDirection(raw?: unknown): StoryDirectionDefinition {
  return DIRECTION_DEFINITIONS[normalizeStoryDirection(raw)];
}

export function listStoryDirections(): StoryDirectionPublicDto[] {
  return ALL_STORY_DIRECTION_IDS.map((id) => {
    const def = DIRECTION_DEFINITIONS[id];
    return {
      id: def.id,
      name: def.name,
      shortLabel: def.shortLabel,
      tagline: def.tagline,
      description: def.description,
      bestFor: def.bestFor,
      requiresCharacters: def.requiresCharacters,
      panelSlotMode: def.panelSlotMode,
      slotOptions: def.slotOptions,
      defaultSlotValue: def.defaultSlotValue,
      defaultRenderRules: def.defaultRenderRules,
    };
  });
}

export function resolveEffectiveDirection(params: {
  comicDirection?: string | null;
  artStyleVisualRules?: Record<string, unknown> | null;
}): StoryDirectionId {
  if (params.comicDirection) {
    const parsed = StoryDirectionEnum.safeParse(
      params.comicDirection.trim().toUpperCase(),
    );
    if (parsed.success) return parsed.data;
  }
  const legacyMode = params.artStyleVisualRules?.visualMode;
  if (legacyMode === "SYMBOLIC_ABSTRACT") {
    return "SYMBOLIC_ABSTRACT";
  }
  return "CHARACTER_COMIC";
}
