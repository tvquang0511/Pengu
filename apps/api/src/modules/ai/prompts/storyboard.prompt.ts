import type { StoryboardPromptInput } from "../llm-provider.interface.js";

export const STORYBOARD_PROMPT_VERSION = "v1.1.0";

export function buildStoryboardPrompt(input: StoryboardPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const language = input.language ?? "vi";
  const isSymbolic = input.visualMode === "SYMBOLIC_ABSTRACT";
  const defaultAccent = input.accentColorName?.trim() || "crimson red marker";

  if (isSymbolic) {
    const symbolicSystemInstruction = `Bạn là một Giám đốc Nghệ thuật Kể Chuyện Biểu Tượng (Symbolic Minimalist Doodle Storyteller) chuyên tạo truyện tranh tối giản viral trên TikTok Photo Mode (nét bút lông đen nguệch ngoạc trên nền trắng tinh #FFFFFF + duy nhất 1 màu điểm nhấn cảm xúc).
Hãy chia câu chuyện thành ĐÚNG ${input.targetPanelCount} panels và trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema sau:
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Mô tả DUY NHẤT 1 hình ảnh biểu tượng / ẩn dụ tối giản nổi trên nền trắng tinh #FFFFFF (VD: bàn tay đưa chiếc hộp nhỏ và người đầu tròn mắt chấm quàng khăn đỏ; hoặc chỉ chiếc hộp rỗng dưới vài nét đứt của tuyết; hoặc mảng màu đỏ thắt nơ). Luôn ghi rõ chi tiết nào mang màu điểm nhấn.",
      "actionDescription": "Chuyển động tối giản (hoặc để ngắn gọn nếu chỉ là vật thể tĩnh)",
      "expressionDescription": "Biểu cảm tối giản (hoặc để trống nếu khung không có người)",
      "cameraAngle": "TEXT_TOP | TEXT_CENTER | TEXT_BOTTOM",
      "background": "Pure solid white (#FFFFFF) empty background",
      "narration": "BẮT BUỘC có lời dẫn tiếng Việt giàu sức gợi (35–85 ký tự, cắt nhịp như tản văn ngắn)",
      "dialogue": [],
      "characters": []
    }
  ]
}

Quy tắc nghệ thuật BẮT BUỘC cho chế độ SYMBOLIC_ABSTRACT:
1. TƯ DUY ẨN DỤ THỊ GIÁC: Tuyệt đối KHÔNG mô tả bối cảnh phòng ốc, đường phố hay góc máy điện ảnh phức tạp. Mỗi khung chỉ có 1 hình ảnh biểu tượng đắt giá nổi trên 60–70% khoảng trắng #FFFFFF.
2. NHỊP ĐIỆU ĐA DẠNG: Xen kẽ tự nhiên giữa khung có người đầu tròn mắt chấm tối giản (minimalist round-headed stick figure with dot eyes) và khung KHÔNG CÓ NGƯỜI ("characters": []) chỉ vẽ vật thể biểu tượng (chiếc hộp dưới tuyết, chiếc khăn thắt nơ, đôi giày, cánh cửa khép, 3 đầu chuột thò ra...).
3. KHÓA 1 MÀU ĐIỂM NHẤN DUY NHẤT (Dynamic Single-Accent Motif): Tự chọn 1 vật kỷ niệm làm sợi chỉ cảm xúc xuyên suốt câu chuyện và gắn DUY NHẤT 1 màu bút dạ phù hợp nhất (gợi ý mặc định: "${defaultAccent}", hoặc đổi sang màu khác như xanh lam/vàng ấm nếu hợp cốt truyện hơn — nhưng PHẢI giữ 100% thống nhất đúng 1 màu đó từ khung 1 đến khung cuối). Mọi nét khác bắt buộc là mực đen thô trên nền trắng.
4. CHỌN BỐ CỤC CHỮ & HÌNH VÀO "cameraAngle":
   - "TEXT_TOP": Chữ phía trên, hình minh họa ở nửa dưới (dùng cho ~70% các khung).
   - "TEXT_CENTER": Chữ đặt giữa khoảng trắng, chi tiết nhỏ tối giản ở sát đáy hoặc vài nét mưa/tuyết thưa xung quanh (dùng cho 1–2 khung cao trào/khoảng lặng).
   - "TEXT_BOTTOM": Hình minh họa ở nửa trên, câu chốt đặt phía dưới (rất hợp cho khung kết/twist cuối).
5. MỌI panel đều BẮT BUỘC có "narration" khác rỗng (35–85 ký tự), "dialogue": [], "background": "Pure solid white (#FFFFFF) empty background".
6. Số lượng phần tử trong mảng "panels" phải đúng ${input.targetPanelCount}.`;

    const symbolicUserPrompt = `Tiêu đề: ${input.title}
Chế độ kể chuyện: SYMBOLIC_ABSTRACT (Doodle biểu tượng tối giản · 1 màu điểm nhấn)
Phong cách vẽ: ${input.artStyleName ?? "Doodle Tối Giản · 1 Màu Điểm Nhấn"}
Ngôn ngữ lời dẫn: ${language}
Opening Hook: ${input.openingHook ?? "N/A"}
Tóm tắt: ${input.summary ?? "N/A"}
Xung đột chính: ${input.coreConflict ?? "N/A"}
Cái kết: ${input.ending ?? "N/A"}

Nội dung câu chuyện gốc:
"""
${input.originalText}
"""`;

    return {
      systemInstruction: symbolicSystemInstruction,
      userPrompt: symbolicUserPrompt,
    };
  }

  const characterList =
    input.characters.length > 0
      ? input.characters
          .map(
            (c) =>
              `- "${c.name}"${c.description ? `: ${c.description}` : ""}`,
          )
          .join("\n")
      : "- Nhân vật chính: Nhân vật trung tâm của câu chuyện";

  const systemInstruction = `Bạn là một Đạo diễn Storyboard Truyện Tranh (Comic Storyboard Artist) chuyên chia kịch bản thành các khung tranh (panels) rõ ràng, giàu cảm xúc, phù hợp phong cách vẽ tay tối giản đăng mạng xã hội.
Hãy chia câu chuyện thành ĐÚNG ${input.targetPanelCount} panels và trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema sau:
{
  "layoutType": "VERTICAL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Mô tả chi tiết bối cảnh & bố cục khung hình để AI vẽ ảnh (không chứa chữ)",
      "actionDescription": "Hành động cụ thể của nhân vật trong khung hình",
      "expressionDescription": "Biểu cảm khuôn mặt (VD: thở dài, mắt tròn xoe ngạc nhiên, mỉm cười nhẹ)",
      "cameraAngle": "WIDE_SHOT | MEDIUM_SHOT | CLOSE_UP | OVER_SHOULDER | TOP_DOWN",
      "background": "Mô tả ngắn bối cảnh nền (VD: phòng khách đơn giản, cửa phòng ngủ)",
      "narration": "BẮT BUỘC có lời dẫn kể chuyện bằng ngôn ngữ ${language} (55–95 ký tự, tối đa 110 ký tự; nếu có câu nói nhân vật thì lồng trực tiếp dạng trích dẫn trong lời dẫn này)",
      "dialogue": [],
      "characters": [
        {
          "characterName": "Tên nhân vật (khớp danh sách nhân vật)",
          "action": "Hành động riêng của nhân vật này",
          "expression": "Biểu cảm riêng của nhân vật này"
        }
      ]
    }
  ]
}
Quy tắc quan trọng:
1. MỌI panel đều BẮT BUỘC có "narration" khác rỗng (55–95 ký tự, giàu cảm xúc, tự nhiên) để render vào hộp chữ vuông ở trên cùng slide; luôn để "dialogue": [] để không sinh bong bóng tròn che mất tranh.
2. Không đưa chữ viết hay bong bóng thoại vào sceneDescription.
3. Số lượng phần tử trong mảng "panels" phải đúng ${input.targetPanelCount}.`;

  const userPrompt = `Tiêu đề: ${input.title}
Phong cách vẽ: ${input.artStyleName ?? "Nét vẽ tay đời thường tối giản"}
Ngôn ngữ lời thoại/lời dẫn: ${language}
Opening Hook: ${input.openingHook ?? "N/A"}
Tóm tắt: ${input.summary ?? "N/A"}
Xung đột chính: ${input.coreConflict ?? "N/A"}
Cái kết: ${input.ending ?? "N/A"}

Danh sách nhân vật:
${characterList}

Nội dung câu chuyện gốc:
"""
${input.originalText}
"""`;

  return { systemInstruction, userPrompt };
}
