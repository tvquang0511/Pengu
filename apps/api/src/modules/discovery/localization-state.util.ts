import { BadRequestException } from "@nestjs/common";
import { computeContentHash } from "./engine/index.js";

export type LocalizationJobStatus =
  | "NOT_STARTED"
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED";

export type ContentRightsStatus = "UNKNOWN" | "AUTHORIZED" | "NOT_ALLOWED";

export interface LocalizationVersionSnapshot {
  title: string;
  text: string;
  language: string;
}

export interface LocalizationTranslationRecord {
  title: string;
  text: string;
  language: "vi";
  culturalNotes?: string;
  provider: string;
  model?: string;
  promptVersion: string;
  sourceHash: string;
  translatedAt: string;
  editedAt?: string;
}

export interface LocalizationHistoryEntry {
  title: string;
  text: string;
  culturalNotes?: string;
  provider?: string;
  translatedAt: string;
}

export interface CandidateLocalizationMetadata {
  status: LocalizationJobStatus;
  source: LocalizationVersionSnapshot;
  translation?: LocalizationTranslationRecord;
  history?: LocalizationHistoryEntry[];
  activeVersion: "source" | "translation";
  rightsStatus: ContentRightsStatus;
  scoreStale?: boolean;
  isOutdated?: boolean;
  error?: string | null;
}

export function resolveCandidateLocalizationState(story: {
  title: string;
  originalText?: string | null;
  language: string;
  metadata?: unknown;
}): CandidateLocalizationMetadata {
  const meta = (story.metadata as Record<string, any> | null) ?? {};
  const disc = (meta.discovery as Record<string, any> | undefined) ?? {};
  const existing = disc.localization as
    | Partial<CandidateLocalizationMetadata>
    | undefined;

  if (existing && existing.source) {
    const currentSourceHash = computeContentHash(existing.source.text || "");
    const isOutdated = Boolean(
      existing.translation &&
        existing.translation.sourceHash &&
        existing.translation.sourceHash !== currentSourceHash,
    );
    return {
      status: existing.status ?? (existing.translation ? "COMPLETED" : "NOT_STARTED"),
      source: existing.source,
      translation: existing.translation,
      history: Array.isArray(existing.history) ? existing.history.slice(0, 3) : [],
      activeVersion: existing.activeVersion ?? "source",
      rightsStatus: existing.rightsStatus ?? "UNKNOWN",
      scoreStale: Boolean(existing.scoreStale),
      isOutdated,
      error: existing.error ?? null,
    };
  }

  // Backward compatibility for legacy Reddit localized candidates with rawOriginalText
  if (
    typeof disc.rawOriginalText === "string" &&
    disc.rawOriginalText.trim().length > 0
  ) {
    const rawTitle =
      typeof disc.rawOriginalTitle === "string" && disc.rawOriginalTitle.trim()
        ? disc.rawOriginalTitle.trim()
        : story.title;
    const rawText = disc.rawOriginalText.trim();
    const hasCompletedVi =
      disc.localizationStatus === "COMPLETED" && story.language === "vi";

    return {
      status: hasCompletedVi ? "COMPLETED" : "NOT_STARTED",
      source: {
        title: rawTitle,
        text: rawText,
        language: "en",
      },
      ...(hasCompletedVi
        ? {
            translation: {
              title: story.title,
              text: story.originalText ?? "",
              language: "vi" as const,
              culturalNotes:
                typeof disc.culturalNotes === "string"
                  ? disc.culturalNotes
                  : undefined,
              provider: disc.localizationTelemetry?.provider ?? "legacy",
              model: disc.localizationTelemetry?.model,
              promptVersion:
                disc.localizationTelemetry?.promptVersion ??
                "story-localization-v1.0",
              sourceHash: computeContentHash(rawText),
              translatedAt:
                typeof disc.localizedAt === "string"
                  ? disc.localizedAt
                  : new Date().toISOString(),
            },
          }
        : {}),
      history: [],
      activeVersion: hasCompletedVi ? "translation" : "source",
      rightsStatus: hasCompletedVi ? "AUTHORIZED" : "UNKNOWN",
      scoreStale: false,
      isOutdated: false,
      error: null,
    };
  }

  return {
    status: "NOT_STARTED",
    source: {
      title: story.title,
      text: story.originalText ?? "",
      language: story.language || "en",
    },
    history: [],
    activeVersion: "source",
    rightsStatus: "UNKNOWN",
    scoreStale: false,
    isOutdated: false,
    error: null,
  };
}

export function assertLocalizationAllowed(
  state: CandidateLocalizationMetadata,
  confirmRights?: boolean,
): ContentRightsStatus {
  if (state.rightsStatus === "NOT_ALLOWED") {
    throw new BadRequestException(
      "Nội dung này đang được đánh dấu KHÔNG ĐƯỢC PHÉP chuyển ngữ (rightsStatus = NOT_ALLOWED).",
    );
  }
  if (state.rightsStatus !== "AUTHORIZED" && !confirmRights) {
    throw new BadRequestException(
      "Vui lòng xác nhận quyền sử dụng nội dung trước khi yêu cầu AI chuyển ngữ.",
    );
  }
  return "AUTHORIZED";
}
