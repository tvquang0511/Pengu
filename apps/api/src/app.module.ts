import { Module } from "@nestjs/common";
import { AppController } from "./app.controller.js";
import { AppService } from "./app.service.js";
import { AppConfigModule } from "./core/config/app-config.module.js";
import { FiltersModule } from "./core/filters/filters.module.js";
import { IdempotencyModule } from "./core/idempotency/idempotency.module.js";
import { LoggerModule } from "./core/logger/logger.module.js";
import { StorageModule } from "./core/storage/storage.module.js";
import { PrismaModule } from "./database/prisma.module.js";
import { AgentModule } from "./modules/agent/agent.module.js";
import { AiModule } from "./modules/ai/ai.module.js";
import { BrandKitsModule } from "./modules/brand-kits/brand-kits.module.js";
import { ComicsModule } from "./modules/comics/comics.module.js";
import { DiscoveryModule } from "./modules/discovery/discovery.module.js";
import { HealthModule } from "./modules/health/health.module.js";
import { ImagesModule } from "./modules/images/images.module.js";
import { MaintenanceModule } from "./modules/maintenance/maintenance.module.js";
import { PublishModule } from "./modules/publish/publish.module.js";
import { RendererModule } from "./modules/renderer/renderer.module.js";
import { StoriesModule } from "./modules/stories/stories.module.js";
import { WorkflowsModule } from "./modules/workflows/workflows.module.js";
import { QueueModule } from "./queue/queue.module.js";

@Module({
  imports: [
    AppConfigModule,
    LoggerModule,
    FiltersModule,
    IdempotencyModule,
    StorageModule,
    PrismaModule,
    AiModule,
    BrandKitsModule,
    ImagesModule,
    RendererModule,
    PublishModule,
    QueueModule,
    HealthModule,
    MaintenanceModule,
    StoriesModule,
    ComicsModule,
    WorkflowsModule,
    DiscoveryModule,
    AgentModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
