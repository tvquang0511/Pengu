export interface ExternalImageTool {
  id: string;
  name: string;
  url: string;
  tip: string;
  isDefault?: boolean;
}

export const EXTERNAL_AI_TOOLS_STORAGE_KEY = "storycanvas.externalImageTools.v1";

export const DEFAULT_EXTERNAL_IMAGE_TOOLS: ExternalImageTool[] = [
  {
    id: "gemini-pro",
    name: "Gemini Pro (1-Chat)",
    url: "https://gemini.google.com/app",
    tip: "0đ theo gói Pro — nhớ nhân vật tốt nhất trong cùng 1 cuộc chat",
    isDefault: true,
  },
  {
    id: "google-whisk",
    name: "Google Whisk",
    url: "https://labs.google/fx/tools/whisk",
    tip: "0đ — nạp 1 ảnh nhân vật (Subject) + 1 ảnh mẫu nét vẽ (Style)",
    isDefault: true,
  },
  {
    id: "google-imagefx",
    name: "Google ImageFX",
    url: "https://labs.google/fx/tools/imagefx",
    tip: "0đ — dùng Imagen 3, có khóa seed giúp nét vẽ ổn định",
    isDefault: true,
  },
  {
    id: "chatgpt-image",
    name: "ChatGPT (GPT-4o)",
    url: "https://chatgpt.com",
    tip: "Hiểu kịch bản & biểu cảm truyện tranh rất tốt",
    isDefault: true,
  },
  {
    id: "ideogram",
    name: "Ideogram",
    url: "https://ideogram.ai",
    tip: "Miễn phí mỗi ngày — mạnh về minh họa 2D nét mực và bố cục gọn",
    isDefault: true,
  },
  {
    id: "bing-designer",
    name: "Bing / MS Designer",
    url: "https://www.bing.com/images/create",
    tip: "0đ — dùng DALL·E 3 / GPT Image miễn phí bằng tài khoản Microsoft",
    isDefault: true,
  },
  {
    id: "leonardo-ai",
    name: "Leonardo.ai",
    url: "https://app.leonardo.ai",
    tip: "Free 150 tokens/ngày — nhiều preset nét vẽ tay & truyện tranh",
    isDefault: true,
  },
  {
    id: "meta-ai",
    name: "Meta AI Imagine",
    url: "https://www.meta.ai",
    tip: "0đ không giới hạn — sinh ảnh rất nhanh, hỗ trợ vẽ phong cách sketch",
    isDefault: true,
  },
];
