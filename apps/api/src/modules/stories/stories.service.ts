import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import { CreateStoryInputDto } from "./dto/create-story-input.dto.js";

@Injectable()
export class StoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateStoryInputDto) {
    return this.prisma.story.create({
      data: {
        title: dto.title,
        originalText: dto.originalText,
        sourceUrl: dto.sourceUrl || null,
        sourceTitle: dto.sourceTitle || null,
        language: dto.language ?? "vi",
        status: "DRAFT",
      },
    });
  }

  async findAll() {
    return this.prisma.story.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        comics: {
          select: {
            id: true,
            title: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async findOne(id: string) {
    const story = await this.prisma.story.findUnique({
      where: { id },
      include: {
        characters: true,
        comics: {
          orderBy: { createdAt: "desc" },
          include: {
            artStyle: true,
            workflows: {
              orderBy: { createdAt: "desc" },
            },
          },
        },
      },
    });

    if (!story) {
      throw new NotFoundException(`Story with ID "${id}" not found`);
    }

    return story;
  }
}
