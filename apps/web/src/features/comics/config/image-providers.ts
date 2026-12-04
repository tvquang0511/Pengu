export interface ApiImageProviderOption {
  value: string;
  label: string;
}

export const API_IMAGE_PROVIDERS: ApiImageProviderOption[] = [
  {
    value: "auto",
    label:
      "Provider: Tự động (Cloudflare → HF → Together → Pollinations → Fallback)",
  },
  {
    value: "cloudflare",
    label: "Cloudflare Flux-1-Schnell (0đ — 10k neurons/ngày)",
  },
  {
    value: "pollinations",
    label: "Pollinations.ai Flux (0đ — không cần API key)",
  },
  {
    value: "huggingface",
    label: "HuggingFace FLUX.1-schnell (Free Tier)",
  },
  {
    value: "together",
    label: "Together AI FLUX.1-schnell-Free (0đ)",
  },
  {
    value: "gemini",
    label: "Google Gemini Image (giữ đồng nhất nhân vật theo Panel #1)",
  },
  {
    value: "openai",
    label: "OpenAI Image",
  },
  {
    value: "fallback",
    label: "Local Doodle SVG (0đ, tức thì)",
  },
];
