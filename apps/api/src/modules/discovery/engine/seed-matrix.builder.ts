export interface MotifOption {
  id: string;
  label: string;
  description: string;
}

export interface EndingToneOption extends MotifOption {
  instruction: string;
}

export interface StorySeedCombination {
  seedKey: string;
  characterPair: MotifOption;
  adversity: MotifOption;
  visualAnchor: MotifOption;
  endingTone: EndingToneOption;
}

export interface SeedSelectionOverrides {
  characterPairId?: string;
  adversityId?: string;
  visualAnchorId?: string;
  endingToneId?: string;
}

export const CHARACTER_PAIRS: MotifOption[] = [
  {
    id: "shipper-music-student",
    label: "Chàng shipper & cô sinh viên nhạc viện",
    description:
      "Chàng trai chạy xe công nghệ làm thêm xuyên đêm và cô sinh viên nghèo đam mê đàn piano ở chung khu trọ cũ",
  },
  {
    id: "hometown-roommates",
    label: "Đôi trẻ cùng quê lên phố ở trọ",
    description:
      "Hai người yêu nhau từ năm nhất đại học, cùng chia nhau gói mì tôm trong căn phòng trọ nhỏ giữa thành phố",
  },
  {
    id: "watchmaker-florist",
    label: "Thợ sửa đồng hồ ít nói & cô bán hoa",
    description:
      "Chàng thợ sửa đồng hồ ở góc phố nhỏ và cô gái bán hoa tươi luôn ghé qua mỗi sáng mưa",
  },
  {
    id: "night-nurse-architect",
    label: "Nữ điều dưỡng trực đêm & chàng kỹ sư trẻ",
    description:
      "Cô điều dưỡng trực ca đêm bệnh viện và chàng kỹ sư công trình xa nhà, chỉ kịp gặp nhau ít phút lúc giao ca",
  },
  {
    id: "bookstore-painter",
    label: "Chủ tiệm sách cũ & họa sĩ vẽ tranh dạo",
    description:
      "Cô gái giữ tiệm sách cũ của ông ngoại và chàng họa sĩ vẽ ký họa vỉa hè chật vật mưu sinh",
  },
  {
    id: "childhood-neighbors",
    label: "Đôi bạn thanh mai trúc mã cách biệt gia cảnh",
    description:
      "Hai đứa trẻ lớn lên chung con hẻm nhỏ, nhưng khi trưởng thành mỗi người rẽ sang một hoàn cảnh khác biệt",
  },
];

export const ADVERSITIES: MotifOption[] = [
  {
    id: "hide-illness-act-cold",
    label: "Giấu bệnh nặng, cố tình đóng vai kẻ tệ bạc",
    description:
      "Phát hiện mắc bệnh nặng nên cố tình nói lời tuyệt tình để người yêu rời đi mà không phải gánh nặng",
  },
  {
    id: "family-debt-breakup",
    label: "Gia đình lâm nợ, buộc phải buông tay",
    description:
      "Gia đình đột ngột vỡ nợ, một người âm thầm nhận gánh vác và chủ động chia tay để không kéo người kia xuống vũng lầy",
  },
  {
    id: "wealth-gap-humiliation",
    label: "Khoảng cách giàu nghèo bị gia đình phản đối",
    description:
      "Bị gia đình người yêu coi thường vì hoàn cảnh khó khăn, buộc phải chọn giữa tự trọng và tình yêu",
  },
  {
    id: "missed-return-promise",
    label: "Chờ nhau qua năm tháng nhưng lỡ hẹn ngày trở về",
    description:
      "Hứa hẹn chờ nhau sau vài năm đi làm xa, nhưng khi trở về thì mọi thứ đã không còn như xưa",
  },
  {
    id: "misunderstood-last-message",
    label: "Hiểu lầm từ một tin nhắn không kịp giải thích",
    description:
      "Một hiểu lầm đúng lúc cả hai kiệt sức khiến họ quay lưng đi, đến nhiều năm sau mới biết sự thật",
  },
  {
    id: "love-in-different-cities",
    label: "Yêu xa đến kiệt sức giữa hai đầu thành phố",
    description:
      "Yêu nhau thật lòng nhưng những chuyến xe đêm, cuộc gọi lỡ và áp lực cơm áo dần bào mòn cả hai",
  },
];

export const VISUAL_ANCHORS: MotifOption[] = [
  {
    id: "torn-umbrella",
    label: "Chiếc ô trong suốt bị gãy một nan dưới mưa chiều",
    description:
      "Chiếc ô trong suốt cũ bị gãy một nan, luôn nghiêng hẳn về phía người kia mỗi khi trời đổ mưa",
  },
  {
    id: "cold-lunchbox",
    label: "Hộp cơm giữ nhiệt để phần trên yên xe",
    description:
      "Hộp cơm tự nấu còn dán mảnh giấy nhớ viết vội đặt trên yên xe máy lúc nửa đêm",
  },
  {
    id: "silver-ring-200k",
    label: "Chiếc nhẫn bạc mỏng khắc ngày đầu gặp",
    description:
      "Chiếc nhẫn bạc rẻ tiền đã hơi xỉn màu nhưng luôn được giữ trong ngăn nhỏ nhất của chiếc ví cũ",
  },
  {
    id: "crumpled-medical-slip",
    label: "Tờ giấy khám bệnh nhàu nát giấu dưới đáy ngăn kéo",
    description:
      "Tờ kết quả khám bệnh gấp làm tư, vô tình rơi ra khi dọn phòng trọ sau ngày chia tay",
  },
  {
    id: "stopped-wristwatch",
    label: "Chiếc đồng hồ đeo tay dừng kim đúng 21:15",
    description:
      "Chiếc đồng hồ dây da cũ dừng kim đúng khoảnh khắc hai người nói lời tạm biệt ở bến xe",
  },
  {
    id: "two-bus-tickets",
    label: "Cặp vé xe khách nối nhau kẹp sau ốp điện thoại",
    description:
      "Hai tấm vé xe khách đã mờ mực in vẫn được giữ nguyên sau chiếc ốp điện thoại trong suốt",
  },
];

export const ENDING_TONES: EndingToneOption[] = [
  {
    id: "bittersweet",
    label: "Buồn day dứt (Bittersweet)",
    description: "Không đến được với nhau nhưng vẫn giữ trọn phần ký ức đẹp nhất",
    instruction:
      "Cái kết buồn nhẹ nhưng đẹp và nhân văn: hai người không thể đi cùng nhau nữa nhưng lòng vẫn biết ơn vì từng có nhau trong thanh xuân.",
  },
  {
    id: "late_regret",
    label: "Hối hận muộn màng",
    description: "Chỉ nhận ra sự hy sinh của đối phương khi mọi thứ đã quá trễ",
    instruction:
      "Cái kết tạo cú lật cảm xúc khi nhân vật phát hiện ra sự thật bị giấu kín qua vật kỷ niệm, nhưng người kia đã không còn ở đó nữa.",
  },
  {
    id: "silent_sacrifice",
    label: "Hy sinh thầm lặng",
    description: "Chấp nhận đứng từ xa nhìn người mình yêu hạnh phúc",
    instruction:
      "Cái kết lắng đọng: nhân vật chính lặng lẽ rút lui, nhìn người mình thương mỉm cười bình yên từ xa và mỉm cười chấp nhận.",
  },
  {
    id: "healing",
    label: "Chữa lành sau giông bão",
    description: "Đi qua tổn thương và gặp lại hoặc tự đứng dậy dịu dàng",
    instruction:
      "Cái kết có tia sáng ấm áp: sau nước mắt và biến cố, nhân vật tìm lại được sự bình yên hoặc có một cuộc gặp lại nhẹ nhàng sau nhiều năm.",
  },
];

export function getSeedMatrixCatalog() {
  return {
    characterPairs: CHARACTER_PAIRS,
    adversities: ADVERSITIES,
    visualAnchors: VISUAL_ANCHORS,
    endingTones: ENDING_TONES,
  };
}

export function buildSeedKey(
  characterPairId: string,
  adversityId: string,
  visualAnchorId: string,
  endingToneId: string,
): string {
  return `${characterPairId}::${adversityId}::${visualAnchorId}::${endingToneId}`;
}

function pickRandom<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)]!;
}

export function pickSeedCombinations(
  count: number,
  overrides: SeedSelectionOverrides = {},
  usedSeedKeys: Iterable<string> = [],
): StorySeedCombination[] {
  const safeCount = Math.min(Math.max(Math.floor(count) || 1, 1), 5);
  const used = new Set(usedSeedKeys);
  const picked: StorySeedCombination[] = [];

  const fixedChar = overrides.characterPairId
    ? CHARACTER_PAIRS.find((c) => c.id === overrides.characterPairId)
    : undefined;
  const fixedAdv = overrides.adversityId
    ? ADVERSITIES.find((a) => a.id === overrides.adversityId)
    : undefined;
  const fixedAnchor = overrides.visualAnchorId
    ? VISUAL_ANCHORS.find((v) => v.id === overrides.visualAnchorId)
    : undefined;
  const fixedTone = overrides.endingToneId
    ? ENDING_TONES.find((t) => t.id === overrides.endingToneId)
    : undefined;

  let attempts = 0;
  const maxAttempts = safeCount * 30;

  while (picked.length < safeCount && attempts < maxAttempts) {
    attempts += 1;
    const characterPair = fixedChar ?? pickRandom(CHARACTER_PAIRS);
    const adversity = fixedAdv ?? pickRandom(ADVERSITIES);
    const visualAnchor = fixedAnchor ?? pickRandom(VISUAL_ANCHORS);
    const endingTone = fixedTone ?? pickRandom(ENDING_TONES);

    const seedKey = buildSeedKey(
      characterPair.id,
      adversity.id,
      visualAnchor.id,
      endingTone.id,
    );

    const allFixed = Boolean(fixedChar && fixedAdv && fixedAnchor && fixedTone);
    if (!allFixed && used.has(seedKey)) {
      continue;
    }

    used.add(seedKey);
    picked.push({
      seedKey,
      characterPair,
      adversity,
      visualAnchor,
      endingTone,
    });
  }

  // Fallback if all combinations were exhausted
  while (picked.length < safeCount) {
    const characterPair = fixedChar ?? pickRandom(CHARACTER_PAIRS);
    const adversity = fixedAdv ?? pickRandom(ADVERSITIES);
    const visualAnchor = fixedAnchor ?? pickRandom(VISUAL_ANCHORS);
    const endingTone = fixedTone ?? pickRandom(ENDING_TONES);
    picked.push({
      seedKey: `${buildSeedKey(characterPair.id, adversity.id, visualAnchor.id, endingTone.id)}#${Date.now()}-${picked.length}`,
      characterPair,
      adversity,
      visualAnchor,
      endingTone,
    });
  }

  return picked;
}
