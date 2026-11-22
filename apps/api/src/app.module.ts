import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller.js";
import { AppService } from "./app.service.js";
import { PrismaModule } from "./database/prisma.module.js";
import { QueueModule } from "./queue/queue.module.js";
import { AiModule } from "./modules/ai/ai.module.js";
import { HealthModule } from "./modules/health/health.module.js";
import { StoriesModule } from "./modules/stories/stories.module.js";
import { ComicsModule } from "./modules/comics/comics.module.js";
import { WorkflowsModule } from "./modules/workflows/workflows.module.js";
import { DiscoveryModule } from "./modules/discovery/discovery.module.js";
import { ImagesModule } from "./modules/images/images.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    AiModule,
    ImagesModule,
    QueueModule,
    HealthModule,
    StoriesModule,
    ComicsModule,
    WorkflowsModule,
    DiscoveryModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
