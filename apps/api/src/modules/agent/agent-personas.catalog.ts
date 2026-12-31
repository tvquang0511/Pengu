export interface AgentPersonaPreset {
  id: string;
  code: string;
  name: string;
  tagline: string;
  recommendedDirection: string;
  defaultPanelCount: number;
  toneSummary: string;
  instructionPreset: string;
}

export const AGENT_PERSONAS: AgentPersonaPreset[] = [
  {
    id: "healing-doodle",
    code: "01",
    name: "Biên tập viên Chữa lành",
    tagline: "Truyện ngắn sâu lắng, nét vẽ tối giản giàu ẩn dụ, kết ấm áp dễ lưu và chia sẻ.",
    recommendedDirection: "SYMBOLIC_ABSTRACT",
    defaultPanelCount: 8,
    toneSummary: "Ấm áp, đồng cảm, tinh tế, không giáo điều",
    instructionPreset:
      "Ưu tiên hướng kể chuyện SYMBOLIC_ABSTRACT (8 khung), lời dẫn ngắn gọn cô đọng, tạo điểm chạm cảm xúc ấm áp ở khung kết.",
  },
  {
    id: "confession-drama",
    code: "02",
    name: "Biên tập viên Confession",
    tagline: "Khai thác tâm sự đời thực, câu mở đầu kéo giữ chân mạnh, cao trào rõ rệt.",
    recommendedDirection: "CHARACTER_COMIC",
    defaultPanelCount: 10,
    toneSummary: "Chân thực, giàu kịch tính, đối thoại tự nhiên",
    instructionPreset:
      "Ưu tiên hướng kể chuyện CHARACTER_COMIC (10 khung), mở đầu bằng Hook sắc bén, xây dựng mâu thuẫn rõ và nút thắt ở 2 khung cuối.",
  },
  {
    id: "pov-intimate",
    code: "03",
    name: "Người kể chuyện Góc nhìn POV",
    tagline: "Kể ở ngôi thứ nhất như đang trò chuyện trực tiếp với người đọc.",
    recommendedDirection: "POV_FIRST_PERSON",
    defaultPanelCount: 8,
    toneSummary: "Gần gũi, nhập tâm, tự sự chân thành",
    instructionPreset:
      "Ưu tiên hướng kể chuyện POV_FIRST_PERSON (8 khung), đặt người đọc vào vị trí nhân vật chính, nhấn mạnh chi tiết đời thường dễ đồng cảm.",
  },
  {
    id: "life-lessons",
    code: "04",
    name: "Biên tập viên Đời thường & Bài học",
    tagline: "Cô đọng từng ý giá trị, nhịp đọc thoáng, tối ưu lượt Lưu (Save) trên IG & Facebook.",
    recommendedDirection: "LISTICLE_HEALING",
    defaultPanelCount: 8,
    toneSummary: "Sáng rõ, thực tế, dễ lưu lại đọc khi cần",
    instructionPreset:
      "Ưu tiên hướng kể chuyện LISTICLE_HEALING (8 khung), mỗi khung 1 ý đắt giá, văn phong hiện đại sạch sẽ, kết bài gợi mở thảo luận.",
  },
];

export function findAgentPersona(personaId?: string | null): AgentPersonaPreset | null {
  if (!personaId) return null;
  return AGENT_PERSONAS.find((p) => p.id === personaId) ?? null;
}
