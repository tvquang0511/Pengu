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
    try {
      const existing = await this.artStyle.findUnique({
        where: { slug: "hand-drawn-daily-comic" },
      });

      if (!existing) {
        await this.artStyle.create({
          data: {
            name: "Nét vẽ tay đời thường (Default)",
            slug: "hand-drawn-daily-comic",
            description:
              "Phong cách comic kể chuyện đời thường bằng nét vẽ tay đơn giản, nhân vật tối giản, gần gũi.",
            basePrompt:
              "Simple hand-drawn 2D webcomic illustration, minimalist expressive characters, clean ink outlines, soft warm pastel colors, slice-of-life Vietnamese daily comic style, no text, no speech bubbles",
            negativePrompt:
              "text, watermark, speech bubble, letters, realistic 3d, photorealistic, complex shading",
            colorPalette: {
              background: "#FFFDF9",
              outline: "#1E1E1E",
              accent: "#F59E0B",
            },
            visualRules: {
              noTextInArtwork: true,
              consistentCharacterOutlines: true,
            },
            isDefault: true,
            isActive: true,
          },
        });
        this.logger.log("Seeded default ArtStyle: hand-drawn-daily-comic");
      }
    } catch (error) {
      this.logger.warn(
        `Could not seed default ArtStyle on startup: ${(error as Error).message}`,
      );
    }
  }
}
