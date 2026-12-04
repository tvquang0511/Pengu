import { Injectable, NotFoundException } from "@nestjs/common";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";
import { buildZipBuffer } from "./zip-builder.util.js";

function slugifyFileName(raw: string, maxLen = 45): string {
  const slug = raw
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
  return slug || "comic";
}

function formatTimestampCompact(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

@Injectable()
export class PublishPackageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async getPublishPackage(comicId: string, versionId?: string) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            panels: {
              orderBy: { panelNumber: "asc" },
              include: {
                assets: {
                  where: { type: "COMIC_PAGE" },
                  orderBy: { createdAt: "desc" },
                },
              },
            },
          },
        },
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic "${comicId}" not found`);
    }

    const targetVersion = versionId
      ? comic.versions.find((v) => v.id === versionId)
      : (comic.versions.find((v) =>
          v.panels.some((p) => p.assets.length > 0),
        ) ?? comic.versions[0]);

    if (!targetVersion) {
      throw new NotFoundException(
        `No ComicVersion found for Comic "${comicId}"`,
      );
    }

    const pageMap = new Map<number, any>();
    for (const panel of targetVersion.panels) {
      for (const asset of panel.assets) {
        const meta = (asset.metadata as Record<string, any> | null) ?? {};
        if (meta.comicVersionId && meta.comicVersionId !== targetVersion.id) {
          continue;
        }
        const pageNum = Number(meta.pageNumber ?? panel.panelNumber);
        if (!pageMap.has(pageNum)) {
          pageMap.set(pageNum, {
            id: asset.id,
            pageNumber: pageNum,
            storageKey: asset.storageKey,
            width: asset.width,
            height: asset.height,
            mimeType: asset.mimeType,
          });
        }
      }
    }

    const pages = Array.from(pageMap.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber,
    );

    const storyMeta =
      (comic.story?.metadata as Record<string, any> | null) ?? {};
    const openingHook: string =
      storyMeta?.adaptation?.openingHook ?? comic.story?.summary ?? "";
    const aiTags: string[] = Array.isArray(storyMeta?.discovery?.score?.tags)
      ? storyMeta.discovery.score.tags
      : [];

    const hashtags = Array.from(
      new Set([
        "#truyentranh",
        "#chuyentinhbuon",
        "#tamsu",
        "#truyenngan",
        "#tiktokcomic",
        ...aiTags.map(
          (t) =>
            `#${t
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]/g, "")}`,
        ),
      ]),
    ).filter((h) => h.length > 1);

    const captionParts = [
      openingHook || comic.title,
      "",
      "Bạn nghĩ sao về câu chuyện này? Để lại bình luận nhé...",
      "",
      hashtags.join(" "),
    ];

    return {
      comicId: comic.id,
      comicVersionId: targetVersion.id,
      versionNumber: targetVersion.versionNumber,
      title: comic.title,
      caption: captionParts.join("\n").trim(),
      hashtags,
      totalPages: pages.length,
      publishable: pages.length > 0,
      pages,
    };
  }

  async exportVersionZip(comicId: string, versionId: string) {
    const pkg = await this.getPublishPackage(comicId, versionId);
    if (pkg.pages.length === 0) {
      throw new NotFoundException(
        "Chưa có trang PNG nào được render. Hãy bấm 'Render Comic PNG' trước.",
      );
    }

    const zipEntries: Array<{ name: string; data: Buffer }> = [];

    for (const page of pkg.pages) {
      const buf = await this.storage.readFileBuffer(page.storageKey);
      const padded = String(page.pageNumber).padStart(2, "0");
      zipEntries.push({
        name: `slide-${padded}.png`,
        data: buf,
      });
    }

    zipEntries.push({
      name: "caption-tiktok.txt",
      data: Buffer.from(`${pkg.title}\n\n${pkg.caption}\n`, "utf8"),
    });

    const stamp = formatTimestampCompact();
    const titleSlug = slugifyFileName(pkg.title, 45);
    const shortId = pkg.comicId.replace(/-/g, "").slice(0, 6);

    return {
      fileName: `${stamp}_${titleSlug}_v${pkg.versionNumber}_${shortId}.zip`,
      buffer: buildZipBuffer(zipEntries),
    };
  }
}
