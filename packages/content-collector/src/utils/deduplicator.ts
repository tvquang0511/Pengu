import { createHash } from "node:crypto";
import type {
  CollectedItem,
  DeduplicationCandidate,
  DeduplicationResult,
} from "../types.js";
import { cleanUrl } from "./url-cleaner.js";

export function computeContentHash(text: string): string {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  return createHash("sha256").update(normalized).digest("hex");
}

function tokenizeTitle(title: string): Set<string> {
  const normalized = title
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const tokens = normalized.split(" ").filter((t) => t.length >= 2);
  return new Set(tokens);
}

export function computeTitleSimilarity(titleA: string, titleB: string): number {
  const setA = tokenizeTitle(titleA);
  const setB = tokenizeTitle(titleB);

  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection++;
    }
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * 3-layer deduplication:
 * 1. Exact normalized URL match
 * 2. Exact SHA-256 content hash match
 * 3. Near-duplicate title match (Jaccard token similarity >= threshold)
 */
export function deduplicateItems(
  items: CollectedItem[],
  existing: DeduplicationCandidate[],
  titleSimilarityThreshold = 0.8,
): DeduplicationResult {
  const seenUrls = new Set<string>();
  const seenHashes = new Set<string>();
  const seenTitles: string[] = [];

  for (const entry of existing) {
    const cleaned = cleanUrl(entry.cleanUrl);
    if (cleaned) seenUrls.add(cleaned);
    if (entry.contentHash) seenHashes.add(entry.contentHash);
    if (entry.title && entry.title.trim().length > 10) {
      seenTitles.push(entry.title.trim());
    }
  }

  const unique: DeduplicationResult["unique"] = [];
  const duplicates: DeduplicationResult["duplicates"] = [];

  for (const item of items) {
    const normalizedUrl = cleanUrl(item.cleanUrl ?? item.sourceUrl);
    const contentHash = computeContentHash(item.originalText);

    if (normalizedUrl && seenUrls.has(normalizedUrl)) {
      duplicates.push({ item, reason: "url" });
      continue;
    }

    if (seenHashes.has(contentHash)) {
      duplicates.push({ item, reason: "hash" });
      continue;
    }

    const isNearDuplicateTitle =
      item.title.trim().length > 10 &&
      seenTitles.some(
        (existingTitle) =>
          computeTitleSimilarity(item.title, existingTitle) >=
          titleSimilarityThreshold,
      );

    if (isNearDuplicateTitle) {
      duplicates.push({ item, reason: "title" });
      continue;
    }

    if (normalizedUrl) seenUrls.add(normalizedUrl);
    seenHashes.add(contentHash);
    if (item.title.trim().length > 10) {
      seenTitles.push(item.title.trim());
    }

    unique.push({
      ...item,
      cleanUrl: normalizedUrl,
      contentHash,
    });
  }

  return { unique, duplicates };
}
