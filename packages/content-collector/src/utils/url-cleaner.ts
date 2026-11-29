const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "yclid",
  "ref",
  "ref_src",
  "ref_url",
  "source",
  "si",
  "spm",
  "vn_source",
  "vn_campaign",
  "vn_medium",
  "vn_term",
]);

/**
 * Normalize and strip tracking query parameters from a URL for stable deduplication.
 */
export function cleanUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = "";

    const keysToDelete: string[] = [];
    for (const key of parsed.searchParams.keys()) {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) {
        keysToDelete.push(key);
      }
    }

    for (const key of keysToDelete) {
      parsed.searchParams.delete(key);
    }

    parsed.searchParams.sort();

    // Remove trailing slash on non-root paths
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }

    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}
