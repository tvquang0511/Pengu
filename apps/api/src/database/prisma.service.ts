import "dotenv/config";
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }

    const adapter = new PrismaPg({
      connectionString,
    });

    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
    await this.ensureDefaultArtStyle();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async ensureDefaultArtStyle() {
    const defaultStyles = [
      {
        name: "Đen Trắng Bút Mực Tối Giản (TikTok)",
        slug: "bw-sketchy-ink",
        description:
          "Phong cách truyện tranh đen-trắng nét mực vẽ tay tối giản trên nền trắng tinh, mắt chấm tròn, hộp chữ viền mực nguệch ngoạc chuẩn TikTok Photo Mode.",
        basePrompt:
          "Minimalist black-and-white sketchy ink doodle webcomic illustration on pure white background, simple round head, tiny black dot eyes, straight simple mouth, messy sketchy black hair, loose rough pen hatching shading, simple black and white clothing, generous empty white space at the top third of the frame, strictly NO text, NO words, NO letters, NO speech bubbles, NO frame border",
        negativePrompt:
          "color, colorful, gradient, text, words, Vietnamese text, speech bubble, watermark, border, frame, 3d render, photorealistic, complex background, busy background",
        colorPalette: {
          canvasBg: "#FFFFFF",
          borderColor: "#111111",
          boxFill: "#FFFFFF",
          boxStroke: "#111111",
          textColor: "#111111",
        },
        visualRules: {
          supportedDirections: [
            "CHARACTER_COMIC",
            "POV_FIRST_PERSON",
            "SINGLE_OBJECT_TIMELINE",
            "SYMBOLIC_ABSTRACT",
          ],
          borderStyle: "sketchy-ink",
          boxStyle: "sketchy-rect",
          narrationPosition: "top-center",
          showFooter: false,
          fontSize: 32,
          artworkFit: "contain",
          topReserveRatio: 0.22,
          noTextInArtwork: true,
        },
        isDefault: true,
        isActive: true,
      },
      {
        name: "Nét vẽ tay đời thường (Pastel)",
        slug: "hand-drawn-daily-comic",
        description:
          "Phong cách comic kể chuyện đời thường bằng nét vẽ tay đơn giản, màu pastel ấm áp, gần gũi.",
        basePrompt:
          "Simple hand-drawn 2D webcomic illustration, minimalist expressive characters, clean ink outlines, soft warm pastel colors, slice-of-life Vietnamese daily comic style, no text, no speech bubbles",
        negativePrompt:
          "text, watermark, speech bubble, letters, realistic 3d, photorealistic, complex shading",
        colorPalette: {
          canvasBg: "#FFFDF9",
          borderColor: "#1E1E1E",
          boxFill: "#FFFFFF",
          boxStroke: "#1E1E1E",
          textColor: "#111827",
        },
        visualRules: {
          supportedDirections: [
            "CHARACTER_COMIC",
            "POV_FIRST_PERSON",
            "SINGLE_OBJECT_TIMELINE",
          ],
          borderStyle: "clean-solid",
          boxStyle: "clean-double",
          narrationPosition: "top-center",
          showFooter: false,
          fontSize: 28,
          artworkFit: "contain",
          topReserveRatio: 0.16,
          noTextInArtwork: true,
        },
        isDefault: false,
        isActive: true,
      },
      {
        name: "Anime Điện Ảnh Mưa Buồn",
        slug: "cinematic-rainy-anime",
        description:
          "Phong cách anime cảm xúc điện ảnh tràn khung, tông màu lạnh buồn, phụ đề tối nổi bật cho truyện tình buồn.",
        basePrompt:
          "Emotional cinematic 2D anime illustration, soft moody lighting, rainy evening atmosphere, expressive melancholic characters, clean anime lineart, Makoto Shinkai inspired background, strictly NO text, NO subtitles, NO speech bubbles",
        negativePrompt:
          "text, subtitles, speech bubble, watermark, 3d, chibi, cartoon doodle, bright neon",
        colorPalette: {
          canvasBg: "#0F172A",
          borderColor: "#0F172A",
          boxFill: "rgba(15,23,42,0.82)",
          boxStroke: "rgba(255,255,255,0.22)",
          textColor: "#F8FAFC",
        },
        visualRules: {
          supportedDirections: ["CHARACTER_COMIC", "POV_FIRST_PERSON"],
          borderStyle: "none",
          boxStyle: "subtitle-bar",
          narrationPosition: "bottom-center",
          showFooter: false,
          fontSize: 30,
          artworkFit: "cover",
          topReserveRatio: 0,
          noTextInArtwork: true,
        },
        isDefault: false,
        isActive: true,
      },
      {
        name: "Doodle Tối Giản · 1 Màu Điểm Nhấn",
        slug: "symbolic-doodle-single-accent",
        description:
          "Kể chuyện bằng hình ảnh ẩn dụ tối giản trên nền trắng tinh, nét bút lông đen nguệch ngoạc + duy nhất 1 màu điểm nhấn cảm xúc, chữ viết tay không khung viền.",
        basePrompt:
          "Minimalist hand-drawn black ink marker doodle illustration on a pure solid white (#FFFFFF) background. Rough, expressive imperfect black pen lines with raw childlike charm. Minimalist round-headed stick figures with simple dot eyes when humans appear, or a single poetic symbolic object floating in generous negative white space (60-70% empty white background). STRICTLY ONE bold marker scribble accent color reserved ONLY for the key emotional motif object, everything else purely black ink on white. No panel borders, no frames, no background scenery, no gradients, no photorealism.",
        negativePrompt:
          "multiple colors, colorful background, complex scenery, detailed room, panel border, frame line, speech bubble, watermark, photorealistic, 3d render, anime shading, gradient",
        colorPalette: {
          canvasBg: "#FFFFFF",
          borderColor: "none",
          boxFill: "none",
          boxStroke: "none",
          textColor: "#111111",
          accentColor: "#D92D20",
        },
        visualRules: {
          supportedDirections: [
            "SYMBOLIC_ABSTRACT",
            "SINGLE_OBJECT_TIMELINE",
            "TEXT_MESSAGE_DIARY",
            "LISTICLE_HEALING",
          ],
          visualMode: "SYMBOLIC_ABSTRACT",
          borderStyle: "none",
          boxStyle: "none",
          narrationPosition: "top-center",
          showFooter: false,
          fontSize: 44,
          fontFamily:
            "Patrick Hand, Mali, Segoe Print, Comic Sans MS, Noto Sans, sans-serif",
          artworkFit: "contain",
          topReserveRatio: 0.24,
          preserveWhitespace: true,
          accentColorName: "crimson red marker",
          noTextInArtwork: true,
        },
        isDefault: false,
        isActive: true,
      },
      {
        name: "Phác Thảo Chì Than Giấy Nhám",
        slug: "chalkboard-minimal-sketch",
        description:
          "Nét phác thảo chì than mộc mạc trên nền giấy ấm ngà, tối giản chi tiết, cực hợp cho ẩn dụ, một vật thể qua thời gian và góc nhìn POV.",
        basePrompt:
          "Minimalist raw charcoal and graphite pencil sketch illustration on warm off-white archival paper (#FAF7F2), expressive hand-drawn shaded strokes, poetic negative space, intimate literary editorial mood, strictly NO text, NO words, NO speech bubbles, NO borders",
        negativePrompt:
          "text, words, speech bubble, watermark, neon colors, 3d render, glossy anime, busy cluttered background, border frame",
        colorPalette: {
          canvasBg: "#FAF7F2",
          borderColor: "none",
          boxFill: "none",
          boxStroke: "none",
          textColor: "#1F1D1A",
          accentColor: "#B83B2A",
        },
        visualRules: {
          supportedDirections: [
            "SYMBOLIC_ABSTRACT",
            "POV_FIRST_PERSON",
            "SINGLE_OBJECT_TIMELINE",
            "LISTICLE_HEALING",
          ],
          borderStyle: "none",
          boxStyle: "none",
          narrationPosition: "top-center",
          showFooter: false,
          fontSize: 42,
          fontFamily:
            "Patrick Hand, Mali, Segoe Print, Noto Sans, sans-serif",
          artworkFit: "contain",
          topReserveRatio: 0.24,
          preserveWhitespace: true,
          accentColorName: "muted terracotta pencil",
          noTextInArtwork: true,
        },
        isDefault: false,
        isActive: true,
      },
      {
        name: "Màu Nước Loang Tối Giản",
        slug: "pastel-wash-minimal",
        description:
          "Nét mảnh kết hợp vệt màu nước loang nhẹ nhàng trên nền trắng thoáng, tạo cảm giác chữa lành và sâu lắng cho tản văn & cẩm nang.",
        basePrompt:
          "Minimalist delicate fine-liner ink illustration with soft muted pastel watercolor wash accents on pure white paper (#FFFFFF), generous empty white negative space, poetic calm healing editorial aesthetic, strictly NO text, NO letters, NO speech bubbles, NO frame border",
        negativePrompt:
          "text, letters, speech bubble, watermark, heavy black outline, harsh neon, 3d render, photorealistic, cluttered background",
        colorPalette: {
          canvasBg: "#FFFFFF",
          borderColor: "none",
          boxFill: "none",
          boxStroke: "none",
          textColor: "#1E293B",
          accentColor: "#E07A5F",
        },
        visualRules: {
          supportedDirections: [
            "SYMBOLIC_ABSTRACT",
            "SINGLE_OBJECT_TIMELINE",
            "TEXT_MESSAGE_DIARY",
            "LISTICLE_HEALING",
          ],
          borderStyle: "none",
          boxStyle: "none",
          narrationPosition: "top-center",
          showFooter: false,
          fontSize: 42,
          fontFamily:
            "Patrick Hand, Mali, Segoe Print, Noto Sans, sans-serif",
          artworkFit: "contain",
          topReserveRatio: 0.24,
          preserveWhitespace: true,
          accentColorName: "soft coral watercolor wash",
          noTextInArtwork: true,
        },
        isDefault: false,
        isActive: true,
      },
    ];

    try {
      for (const style of defaultStyles) {
        const existing = await this.artStyle.findUnique({
          where: { slug: style.slug },
        });
        if (!existing) {
          await this.artStyle.create({ data: style });
          this.logger.log(`Seeded ArtStyle: ${style.slug}`);
        } else {
          const existingRules =
            (existing.visualRules as Record<string, unknown> | null) ?? {};
          if (!Array.isArray(existingRules.supportedDirections)) {
            await this.artStyle.update({
              where: { id: existing.id },
              data: {
                visualRules: {
                  ...existingRules,
                  supportedDirections: (
                    style.visualRules as Record<string, unknown>
                  ).supportedDirections,
                } as any,
              },
            });
          }
        }
      }

      // Backfill legacy comics that used symbolic-doodle-single-accent before Comic.direction existed
      const symbolicStyle = await this.artStyle.findUnique({
        where: { slug: "symbolic-doodle-single-accent" },
        select: { id: true },
      });
      if (symbolicStyle) {
        await this.comic.updateMany({
          where: {
            artStyleId: symbolicStyle.id,
            direction: "CHARACTER_COMIC",
          },
          data: { direction: "SYMBOLIC_ABSTRACT" },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Could not seed default ArtStyles on startup: ${(error as Error).message}`,
      );
    }
  }
}
