import { BadRequestException, Injectable } from "@nestjs/common";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { DEFAULT_BLACKLIST_KEYWORDS } from "./engine/index.js";

export const CollectorSettingsSchema = z.object({
  minContentLength: z.number().int().min(20).max(5000).default(120),
  maxContentLength: z.number().int().min(500).max(20000).default(8000),
  blacklistKeywords: z.array(z.string().min(1).max(80)).default([]),
  includeKeywords: z.array(z.string().min(1).max(80)).default([]),
});

export type CollectorSettings = z.infer<typeof CollectorSettingsSchema>;

const UpdateCollectorSettingsSchema = CollectorSettingsSchema.partial();

@Injectable()
export class CollectorSettingsService {
  private readonly filePath = path.resolve(
    process.cwd(),
    "data",
    "collector-settings.json",
  );

  private getDefaultSettings(): CollectorSettings {
    return {
      minContentLength: 120,
      maxContentLength: 8000,
      blacklistKeywords: [...DEFAULT_BLACKLIST_KEYWORDS],
      includeKeywords: [],
    };
  }

  async getSettings(): Promise<CollectorSettings> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = CollectorSettingsSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return parsed.data;
      }
    } catch {
      // Fall back to defaults if file doesn't exist yet
    }
    return this.getDefaultSettings();
  }

  async updateSettings(rawBody: unknown): Promise<CollectorSettings> {
    const parsed = UpdateCollectorSettingsSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid collector settings payload",
        issues: parsed.error.issues,
      });
    }

    const current = await this.getSettings();
    const next: CollectorSettings = {
      ...current,
      ...parsed.data,
      blacklistKeywords: (
        parsed.data.blacklistKeywords ?? current.blacklistKeywords
      )
        .map((k) => k.trim())
        .filter(Boolean),
      includeKeywords: (parsed.data.includeKeywords ?? current.includeKeywords)
        .map((k) => k.trim())
        .filter(Boolean),
    };

    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(next, null, 2), "utf8");
    return next;
  }
}
