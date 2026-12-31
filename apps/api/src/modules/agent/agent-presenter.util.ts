export interface HumanizedStepPresentation {
  friendlyLabel: string;
  friendlySummary: string;
  creditsUsed: number;
  isUserMessage: boolean;
}

export interface AgentProgressStage {
  key: string;
  num: string;
  label: string;
  status: "done" | "active" | "pending";
}

const TOOL_LABELS: Record<string, string> = {
  user_message: "Yêu cầu từ bạn",
  get_active_brand_kit: "Đọc định hướng kênh & giọng văn thương hiệu",
  list_story_candidates: "Rà soát ứng viên truyện trong Hộp duyệt",
  collect_fresh_candidates: "Quét thêm truyện mới từ các nguồn miễn phí",
  collect_apify_and_viral_trends: "Đồng bộ & khai thác Viral Trend từ Apify",
  create_story_from_raw_text: "Tiếp nhận cốt truyện thô bạn vừa gửi",
  select_and_prepare_story: "Chuyển ngữ & biên tập cấu trúc bản thảo",
  create_comic_and_storyboard: "Phân cảnh kịch bản Storyboard chi tiết",
  lint_storyboard: "Kiểm định chất lượng kịch bản (Linter)",
  auto_fix_storyboard: "Tự động tinh chỉnh các khung chưa đạt chuẩn",
  revise_storyboard_panels: "Chỉnh sửa lời & cảnh theo yêu cầu của bạn",
  dispatch_panel_images: "Đưa các khung tranh vào xưởng vẽ minh họa",
  regenerate_specific_panels: "Vẽ lại các khung tranh bạn yêu cầu",
  render_comic_slides: "Chế bản & dàn trang bộ slide 1080×1350",
  generate_platform_captions: "Soạn lời dẫn & hashtag đăng mạng xã hội",
  request_human_approval: "Tạm dừng chờ bạn xem và duyệt",
  schedule_social_publish: "Lên lịch xuất bản lên Facebook / Instagram",
  complete_agent_run: "Hoàn tất nhiệm vụ sản xuất",
  no_tool_call: "Suy luận bước tiếp theo",
};

export function estimateStepCredits(
  toolName: string,
  toolOutput?: Record<string, unknown> | null,
): number {
  if (toolName === "user_message" || toolName === "request_human_approval" || toolName === "complete_agent_run") {
    return 0;
  }
  if (toolName === "get_active_brand_kit" || toolName === "list_story_candidates") {
    return 0;
  }
  if (toolName === "create_comic_and_storyboard") {
    return 2;
  }
  if (toolName === "dispatch_panel_images" || toolName === "regenerate_specific_panels") {
    const data = (toolOutput?.data as Record<string, unknown> | undefined) ?? {};
    const enqueued = Number(data.enqueued ?? 0);
    return Number.isFinite(enqueued) && enqueued > 0 ? enqueued : 0;
  }
  if (
    toolName === "select_and_prepare_story" ||
    toolName === "auto_fix_storyboard" ||
    toolName === "revise_storyboard_panels" ||
    toolName === "generate_platform_captions" ||
    toolName === "render_comic_slides"
  ) {
    return 1;
  }
  return 0;
}

export function humanizeAgentStep(step: {
  toolName: string;
  thought?: string | null;
  toolOutput?: unknown;
  status: string;
}): HumanizedStepPresentation {
  const isUserMessage = step.toolName === "user_message";
  const outputObj =
    step.toolOutput && typeof step.toolOutput === "object"
      ? (step.toolOutput as Record<string, unknown>)
      : null;

  const friendlyLabel =
    TOOL_LABELS[step.toolName] ?? `Thực thi tác vụ ${step.toolName}`;

  const rawSummary =
    typeof outputObj?.summary === "string" && outputObj.summary.trim()
      ? outputObj.summary.trim()
      : step.thought?.trim() || friendlyLabel;

  return {
    friendlyLabel,
    friendlySummary: isUserMessage ? step.thought?.trim() || rawSummary : rawSummary,
    creditsUsed: estimateStepCredits(step.toolName, outputObj),
    isUserMessage,
  };
}

export function computeRunCredits(
  steps: Array<{ toolName: string; toolOutput?: unknown }>,
): number {
  return steps.reduce((sum, s) => {
    const out =
      s.toolOutput && typeof s.toolOutput === "object"
        ? (s.toolOutput as Record<string, unknown>)
        : null;
    return sum + estimateStepCredits(s.toolName, out);
  }, 0);
}

export function buildProgressStages(params: {
  status: string;
  currentPhase: string;
  hasStory: boolean;
  hasComic: boolean;
  hasLint: boolean;
  panelsTotal: number;
  panelsWithImage: number;
  renderedSlidesCount: number;
  hasCaptions: boolean;
}): AgentProgressStage[] {
  const isDoneRun = params.status === "COMPLETED";

  const step1Done = params.hasStory || isDoneRun;
  const step2Done = params.hasComic || isDoneRun;
  const step3Done = params.hasLint || isDoneRun;
  const step4Done =
    (params.panelsTotal > 0 && params.panelsWithImage >= params.panelsTotal) ||
    params.renderedSlidesCount > 0 ||
    isDoneRun;
  const step5Done =
    (params.renderedSlidesCount > 0 && params.hasCaptions) || isDoneRun;
  const step6Done = isDoneRun && params.currentPhase === "DONE";

  const flags = [
    { key: "STORY", num: "01", label: "Chọn bài", done: step1Done },
    { key: "STORYBOARD", num: "02", label: "Kịch bản", done: step2Done },
    { key: "LINT", num: "03", label: "Kiểm định", done: step3Done },
    { key: "ARTWORK", num: "04", label: "Vẽ tranh", done: step4Done },
    { key: "RENDER", num: "05", label: "Xuất Slide", done: step5Done },
    { key: "PUBLISH", num: "06", label: "Đăng bài", done: step6Done },
  ];

  let activeAssigned = false;
  return flags.map((item) => {
    if (item.done) {
      return { key: item.key, num: item.num, label: item.label, status: "done" };
    }
    if (!activeAssigned && params.status !== "CANCELLED") {
      activeAssigned = true;
      return {
        key: item.key,
        num: item.num,
        label: item.label,
        status: "active",
      };
    }
    return {
      key: item.key,
      num: item.num,
      label: item.label,
      status: "pending",
    };
  });
}
