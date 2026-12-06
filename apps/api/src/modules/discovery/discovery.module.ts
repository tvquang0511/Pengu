import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { AiModule } from "../ai/ai.module.js";
import { CollectorSettingsService } from "./collector-settings.service.js";
import { DiscoveryCandidatesService } from "./discovery-candidates.service.js";
import { DiscoveryController } from "./discovery.controller.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";
import { DiscoveryService } from "./discovery.service.js";
import { DiscoverySourcesController } from "./discovery-sources.controller.js";
import { DiscoverySourcesService } from "./discovery-sources.service.js";

@Module({
  imports: [QueueModule, AiModule],
  controllers: [DiscoveryController, DiscoverySourcesController],
  providers: [
    CollectorSettingsService,
    DiscoveryIngestService,
    DiscoveryCandidatesService,
    DiscoverySourcesService,
    DiscoveryService,
  ],
  exports: [
    CollectorSettingsService,
    DiscoveryService,
    DiscoveryIngestService,
    DiscoveryCandidatesService,
    DiscoverySourcesService,
  ],
})
export class DiscoveryModule {}
