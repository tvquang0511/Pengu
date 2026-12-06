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
      "Hai người yêu nhau từ năm nhất đại học, cùng chia nhau gói mì tôm trong căn phòng trọ 12m² giữa Sài Gòn",
  },
  {
    id: "watchmaker-florist",
    label: "Thợ sửa đồng hồ ít nói & cô bán hoa",
    description:
      "Chàng thợ sửa đồng hồ khuyết tật giọng nói ở góc phố nhỏ và cô gái bán hoa tươi luôn ghé qua mỗi sáng mưa",
  },
  {
    id: "night-nurse-architect",
    label: "Nữ điều dưỡng trực đêm & chàng kỹ sư trẻ",
    description:
      "Cô điều dưỡng trực ca đêm bệnh viện và chàng kỹ sư công trình xa nhà, chỉ kịp gặp nhau 15 phút lúc giao ca",
  },
  {
    id: "bookstore-painter",
    label: "Chủ tiệm sách cũ & họa sĩ vẽ tranh dạo",
    description:
      "Cô gái giữ tiệm sách cũ của ông ngoại và chàng họa sĩ vẽ ký họa vỉa hè chật vật mưu sinh",
  },
  {
    id: "orphan-teacher",
    label: "Cô giáo vùng cao & chàng bác sĩ tình nguyện",
    description:
      "Cô giáo cắm bản miền núi và chàng bác sĩ trẻ lên tuyến huyện công tác 2 năm rồi phải trở về thành phố",
  },
  {
    id: "baker-office-worker",
    label: "Chàng thợ làm bánh đêm & cô gái làm tăng ca",
    description:
      "Chàng thợ bánh mì lò củi mở cửa 4 giờ sáng và cô nhân viên văn phòng luôn ghé mua ổ bánh nóng sau ca đêm",
  },
  {
    id: "childhood-neighbors",
    label: "Đôi bạn thanh mai trúc mã cách biệt gia cảnh",
    description:
      "Hai đứa trẻ lớn lên chung con hẻm nhỏ, nhưng khi trưởng thành một người vươn lên còn một người mắc kẹt vì gia đình",
  },
  {
    id: "bus-driver-student",
    label: "Tài xế xe buýt tuyến cuối & cô gái hay khóc trên xe",
    description:
      "Chàng phụ xe/tài xế tuyến buýt muộn nhất thành phố và cô gái luôn ngồi hàng ghế cuối mỗi tối thứ Sáu",
  },
  {
    id: "noodle-stall-couple",
    label: "Đôi vợ chồng trẻ bán hủ tiếu gõ vỉa hè",
    description:
      "Hai vợ chồng trẻ gầy dựng xe hủ tiếu đêm, chắt chiu từng đồng để lo cho ước mơ nhỏ bé",
  },
];

export const ADVERSITIES: MotifOption[] = [
  {
    id: "hide-illness-act-cold",
    label: "Giấu bệnh nặng, cố tình đóng vai kẻ tệ bạc",
    description:
      "Phát hiện mắc bệnh nan y nên cố tình nói lời tuyệt tình để người yêu rời đi mà không phải gánh nợ đời",
  },
  {
    id: "family-debt-breakup",
    label: "Gia đình lâm nợ, buộc phải buông tay",
    description:
      "Gia đình đột ngột vỡ nợ, một người âm thầm nhận gánh vác và chủ động chia tay để không kéo người kia xuống vũng lầy",
  },
  {
    id: "wealth-gap-humiliation",
    label: "Khoảng cách giàu nghèo bị gia đình sỉ nhục",
    description:
      "Bị gia đình người yêu coi thường, đặt lên bàn số tiền bắt rời xa để con họ có tương lai tốt hơn",
  },
  {
    id: "missed-return-promise",
    label: "Chờ nhau qua năm tháng nhưng lỡ hẹn ngày trở về",
    description:
      "Hứa hẹn chờ nhau sau vài năm đi làm xa xứ, nhưng khi trở về thì người cũ đã buộc phải đi bước nữa vì chữ hiếu",
  },
  {
    id: "silent-tuition-sacrifice",
    label: "Âm thầm bỏ học đi làm nuôi ước mơ người yêu",
    description:
      "Một người lặng lẽ nghỉ học làm ca đêm để lo học phí cho người kia, nhưng khi thành công lại xảy ra khoảng cách vô hình",
  },
  {
    id: "misunderstood-last-message",
    label: "Hiểu lầm từ một tin nhắn không kịp giải thích",
    description:
      "Một hiểu lầm nhỏ đúng lúc cả hai kiệt sức khiến họ quay lưng đi, đến nhiều năm sau mới biết sự thật đằng sau",
  },
  {
    id: "rainy-night-accident",
    label: "Biến cố bất ngờ trên đường mang quà sinh nhật",
    description:
      "Một người đang vội vã chạy dưới mưa mang món quà đã dành dụm cả tháng nhưng cuộc hẹn ấy mãi mãi không thể diễn ra",
  },
  {
    id: "arranged-marriage-duty",
    label: "Ép cưới để cứu lấy mái ấm gia đình",
    description:
      "Phải chấp nhận cuộc hôn nhân sắp đặt để giữ lại căn nhà hoặc chữa bệnh cho mẹ, buộc phải gửi tấm thiệp mời cho người mình yêu nhất",
  },
  {
    id: "memory-fading-slowly",
    label: "Ký ức dần phai nhạt vì căn bệnh quên lãng",
    description:
      "Một người bắt đầu quên dần từng kỷ niệm chung, người còn lại kiên nhẫn ghi chép từng ngày để giữ lại ánh mắt quen thuộc",
  },
  {
    id: "love-in-different-cities",
    label: "Yêu xa đến kiệt sức giữa hai đầu thành phố",
    description:
      "Yêu nhau thật lòng nhưng những chuyến xe đêm, cuộc gọi lỡ và áp lực cơm áo dần bào mòn sức chịu đựng của cả hai",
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
    label: "Chiếc nhẫn bạc mỏng 200 nghìn khắc ngày đầu gặp",
    description:
      "Chiếc nhẫn bạc rẻ tiền đã hơi xỉn màu nhưng luôn được giữ trong ngăn nhỏ nhất của chiếc ví cũ",
  },
  {
    id: "crumpled-medical-slip",
    label: "Tờ giấy khám bệnh nhàu nát giấu dưới đáy ngăn kéo",
    description:
      "Tờ kết quả khám bệnh gấp làm tư, nhàu nát, vô tình rơi ra khi dọn phòng trọ sau ngày chia tay",
  },
  {
    id: "unsent-wedding-card",
    label: "Tấm thiệp cưới viết tên rồi lại cất vào tủ",
    description:
      "Tấm thiệp cưới màu kem đã ghi nắn nót tên người cũ nhưng không bao giờ đủ can đảm gửi đi",
  },
  {
    id: "stopped-wristwatch",
    label: "Chiếc đồng hồ đeo tay dừng kim đúng 21:15",
    description:
      "Chiếc đồng hồ dây da cũ dừng kim đúng khoảnh khắc hai người nói lời tạm biệt ở bến xe",
  },
  {
    id: "cassette-voice-note",
    label: "File ghi âm 38 giây lưu mãi trong điện thoại cũ",
    description:
      "Đoạn ghi âm ngắn tiếng cười và lời dặn ăn cơm đúng giờ được nghe đi nghe lại suốt nhiều năm",
  },
  {
    id: "yellow-raincoat",
    label: "Chiếc áo mưa cánh dơi màu vàng sờn vai",
    description:
      "Chiếc áo mưa đôi màu vàng đã sờn vai từng che chung hai đứa qua bao mùa mưa Sài Gòn",
  },
  {
    id: "pressed-flower-bookmark",
    label: "Nhánh hoa khô ép trong cuốn sách mượn chưa trả",
    description:
      "Cuốn sách cũ kẹp một nhánh hoa khô và dòng chữ bút chì nhỏ xíu viết ở lề trang cuối",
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
