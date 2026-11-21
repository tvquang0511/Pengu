import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../database/prisma.service.js";

@ApiTags("Workflows")
@Controller("workflows")
export class WorkflowsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(":id")
  @ApiOperation({ summary: "Get workflow run status by ID" })
  async findOne(@Param("id", new ParseUUIDPipe()) id: string) {
    const workflow = await this.prisma.workflowRun.findUnique({
      where: { id },
      include: {
        comic: {
          select: {
            id: true,
            title: true,
            status: true,
          },
        },
        jobs: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!workflow) {
      throw new NotFoundException(`WorkflowRun with ID "${id}" not found`);
    }

    return workflow;
  }
}
