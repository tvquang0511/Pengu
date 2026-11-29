import type {
  CollectedItem,
  PreFilterOptions,
  PreFilterResult,
} from "../types.js";

export const DEFAULT_BLACKLIST_KEYWORDS = [
  "tuyển dụng",
  "khuyến mãi",
  "khuyến mại",
  "giảm giá sốc",
  "quảng cáo",
  "cá độ",
  "nhà cái",
  "lô đề",
  "vay tiền nhanh",
  "bán đất",
  "mở bán căn hộ",
];

/**
 * Filter out spam, overly short items, and blacklisted topics before spending AI tokens.
 */
export function applyPreFilter(
  items: CollectedItem[],
  options: PreFilterOptions = {},
): PreFilterResult {
  const minContentLength = options.minContentLength ?? 120;
  const maxContentLength = options.maxContentLength ?? 8000;
  const blacklist = (options.blacklistKeywords ?? DEFAULT_BLACKLIST_KEYWORDS)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  const includes = (options.includeKeywords ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const accepted: CollectedItem[] = [];
  const rejected: PreFilterResult["rejected"] = [];

  for (const item of items) {
    const trimmedTitle = item.title.trim();
    const trimmedText = item.originalText.trim();

    if (!trimmedTitle) {
      rejected.push({ item, reason: "empty_title" });
      continue;
    }

    if (trimmedText.length < minContentLength) {
      rejected.push({
        item,
        reason: `too_short (${trimmedText.length} < ${minContentLength})`,
      });
      continue;
    }

    const combined = `${trimmedTitle} ${trimmedText}`.toLowerCase();
    const matchedKeyword = blacklist.find((kw) => combined.includes(kw));
    if (matchedKeyword) {
      rejected.push({
        item,
        reason: `blacklist_keyword:${matchedKeyword}`,
      });
      continue;
    }

    if (includes.length > 0 && !includes.some((kw) => combined.includes(kw))) {
      rejected.push({
        item,
        reason: "missing_include_keyword",
      });
      continue;
    }

    accepted.push({
      ...item,
      title: trimmedTitle.slice(0, 500),
      originalText: trimmedText.slice(0, maxContentLength),
    });
  }

  return { accepted, rejected };
}
