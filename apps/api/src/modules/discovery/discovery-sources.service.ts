import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { CollectorRegistry } from "./engine/index.js";
import {
  CreateDiscoverySourceSchema,
  UpdateDiscoverySourceSchema,
} from "../../schemas/index.js";
import { PrismaService } from "../../database/prisma.service.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";

const DEFAULT_TAM_SU_SOURCES = [
  {
    name: "VnExpress - Tâm sự",
    type: "RSS" as const,
    category: "tinh-yeu",
    language: "vi",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://vnexpress.net/rss/tam-su.rss",
      limit: 10,
    },
  },
  {
    name: "Ngôi Sao - Tâm sự",
    type: "RSS" as const,
    category: "tinh-yeu",
    language: "vi",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://ngoisao.vnexpress.net/rss/tam-su.rss",
      limit: 10,
    },
  },
  {
    name: "Dân Trí - Tình yêu & Giới tính",
    type: "RSS" as const,
    category: "tinh-yeu",
    language: "vi",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://dantri.com.vn/rss/tinh-yeu-gioi-tinh.rss",
      limit: 10,
    },
  },
  {
    name: "Reddit - r/unsentletters (Thư chưa gửi)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "unsentletters",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 100,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/BreakUps (Chuyện chia tay)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "BreakUps",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 150,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/TrueOffMyChest (Bí mật giấu kín)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "TrueOffMyChest",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 500,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/offmychest (Tâm sự đời thực)",
    type: "REDDIT" as const,
    category: "gia-dinh",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "offmychest",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 300,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/heartbreak (Hậu chia tay)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "heartbreak",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 80,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/ExNoContact (Im lặng sau chia tay)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "ExNoContact",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 100,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/LongDistance (Chuyện yêu xa)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "LongDistance",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 150,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/confession (Thú nhận & Twist)",
    type: "REDDIT" as const,
    category: "doi-thuong",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "confession",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 300,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/relationship_advice (Mâu thuẫn tình cảm)",
    type: "REDDIT" as const,
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "relationship_advice",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 500,
      minLength: 350,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/wholesome (Chữa lành & Ấm áp)",
    type: "REDDIT" as const,
    category: "doi-thuong",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "wholesome",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 500,
      minLength: 200,
      localizeToVi: true,
    },
  },
  {
    name: "VnExpress - Gia đình",
    type: "RSS" as const,
    category: "gia-dinh",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://vnexpress.net/rss/gia-dinh.rss",
      limit: 10,
    },
  },
  {
    name: "Ngôi Sao - Gia đình",
    type: "RSS" as const,
    category: "gia-dinh",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://ngoisao.vnexpress.net/rss/gia-dinh.rss",
      limit: 10,
    },
  },
  {
    name: "Dân Trí - Nhịp sống trẻ",
    type: "RSS" as const,
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://dantri.com.vn/rss/nhip-song-tre.rss",
      limit: 10,
    },
  },
  {
    name: "Thanh Niên - Đời sống",
    type: "RSS" as const,
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://thanhnien.vn/rss/doi-song.rss",
      limit: 10,
    },
  },
  {
    name: "Tuổi Trẻ - Nhịp sống trẻ",
    type: "RSS" as const,
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://tuoitre.vn/rss/nhip-song-tre.rss",
      limit: 10,
    },
  },
  {
    name: "VietNamNet - Đời sống",
    type: "RSS" as const,
    category: "gia-dinh",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://vietnamnet.vn/rss/doi-song.rss",
      limit: 10,
    },
  },
  {
    name: "Kênh 14 - Đời sống",
    type: "RSS" as const,
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://kenh14.vn/doi-song.rss",
      limit: 10,
    },
  },
  {
    name: "Soha - Đời sống",
    type: "RSS" as const,
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://soha.vn/rss/doi-song.rss",
      limit: 10,
    },
  },
  {
    name: "Phụ Nữ Online - Tâm sự",
    type: "RSS" as const,
    category: "tinh-yeu",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://www.phunuonline.com.vn/rss/tam-su.rss",
      limit: 10,
    },
  },
];

@Injectable()
export class DiscoverySourcesService {
  private readonly logger = new Logger(DiscoverySourcesService.name);
  private seedInFlight: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ingestService: DiscoveryIngestService,
  ) {}

  async ensureDefaultSources() {
    if (this.seedInFlight) {
      await this.seedInFlight;
      return;
    }

    this.seedInFlight = (async () => {
      const count = await this.prisma.discoverySource.count();
      if (count > 0) {
        return;
      }

      await this.prisma.discoverySource.createMany({
        data: DEFAULT_TAM_SU_SOURCES.map((src) => ({
          ...src,
          config: src.config as any,
        })),
      });
      this.logger.log(
        `Seeded ${DEFAULT_TAM_SU_SOURCES.length} default Vietnamese Tam su RSS sources`,
      );
    })();

    try {
      await this.seedInFlight;
    } finally {
      this.seedInFlight = null;
    }
  }

  async listSources() {
    await this.ensureDefaultSources();
    return this.prisma.discoverySource.findMany({
      orderBy: [{ isEnabled: "desc" }, { createdAt: "asc" }],
    });
  }

  async createSource(rawBody: unknown) {
    const parsed = CreateDiscoverySourceSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid discovery source payload",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    return this.prisma.discoverySource.create({
      data: {
        name: dto.name,
        type: dto.type,
        config: dto.config as any,
        category: dto.category,
        language: dto.language,
        isEnabled: dto.isEnabled,
        autoScore: dto.autoScore,
        fetchFullArticle: dto.fetchFullArticle,
      },
    });
  }

  async updateSource(id: string, rawBody: unknown) {
    const parsed = UpdateDiscoverySourceSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid discovery source update payload",
        issues: parsed.error.issues,
      });
    }

    const existing = await this.prisma.discoverySource.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`DiscoverySource "${id}" not found`);
    }

    const dto = parsed.data;
    return this.prisma.discoverySource.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.config !== undefined ? { config: dto.config as any } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.language !== undefined ? { language: dto.language } : {}),
        ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
        ...(dto.autoScore !== undefined ? { autoScore: dto.autoScore } : {}),
        ...(dto.fetchFullArticle !== undefined
          ? { fetchFullArticle: dto.fetchFullArticle }
          : {}),
      },
    });
  }

  async deleteSource(id: string) {
    const existing = await this.prisma.discoverySource.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`DiscoverySource "${id}" not found`);
    }

    await this.prisma.discoverySource.delete({ where: { id } });
    return { deletedId: id };
  }

  async runSource(id: string) {
    const source = await this.prisma.discoverySource.findUnique({
      where: { id },
    });
    if (!source) {
      throw new NotFoundException(`DiscoverySource "${id}" not found`);
    }

    const registry = new CollectorRegistry();
    const rawConfig = (source.config as Record<string, unknown> | null) ?? {};

    try {
      const collectedItems = await registry.collect(source.type, {
        ...rawConfig,
        sourceName: source.name,
        category: source.category,
        language: source.language,
        fetchFullArticle: source.fetchFullArticle,
      });

      const result = await this.ingestService.ingestCollectedItems(
        collectedItems,
        {
          autoScore: source.autoScore,
          sourceId: source.id,
          preFilter: {
            minContentLength: source.fetchFullArticle ? 120 : 40,
          },
        },
      );

      await this.prisma.discoverySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: new Date(),
          lastError: null,
          totalCollected: { increment: result.collectedCount },
        },
      });

      return {
        sourceId: source.id,
        sourceName: source.name,
        ...result,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown source run error";
      this.logger.warn(`Source "${source.name}" failed: ${message}`);

      await this.prisma.discoverySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: new Date(),
          lastError: message,
        },
      });

      throw new BadRequestException(
        `Failed to collect from "${source.name}": ${message}`,
      );
    }
  }

  async runAllEnabledSources() {
    await this.ensureDefaultSources();
    const sources = await this.prisma.discoverySource.findMany({
      where: { isEnabled: true },
      orderBy: { createdAt: "asc" },
    });

    const summaries: Array<{
      sourceId: string;
      sourceName: string;
      status: "OK" | "FAILED";
      collectedCount: number;
      skippedDuplicates: number;
      filteredOutCount: number;
      error?: string;
    }> = [];

    for (const source of sources) {
      try {
        const res = await this.runSource(source.id);
        summaries.push({
          sourceId: source.id,
          sourceName: source.name,
          status: "OK",
          collectedCount: res.collectedCount,
          skippedDuplicates: res.skippedDuplicates,
          filteredOutCount: res.filteredOutCount,
        });
      } catch (error) {
        summaries.push({
          sourceId: source.id,
          sourceName: source.name,
          status: "FAILED",
          collectedCount: 0,
          skippedDuplicates: 0,
          filteredOutCount: 0,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return {
      sourcesRun: sources.length,
      totalCollected: summaries.reduce((acc, s) => acc + s.collectedCount, 0),
      totalSkippedDuplicates: summaries.reduce(
        (acc, s) => acc + s.skippedDuplicates,
        0,
      ),
      summaries,
    };
  }
}
