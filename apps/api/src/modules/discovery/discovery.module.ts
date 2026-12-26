import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { AiModule } from "../ai/ai.module.js";
import { ApifyClientService } from "./apify/apify.client.js";
import { ApifyCostGuardService } from "./apify/apify-cost-guard.service.js";
import { ApifyController } from "./apify/apify.controller.js";
import { ApifyDiscoveryService } from "./apify/apify-discovery.service.js";
import { CollectorSettingsService } from "./collector-settings.service.js";
import { DiscoveryCandidatesService } from "./discovery-candidates.service.js";
import { DiscoveryController } from "./discovery.controller.js";
import { DiscoveryExternalIngestService } from "./discovery-external-ingest.service.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";
import { DiscoveryService } from "./discovery.service.js";
import { DiscoverySourcesController } from "./discovery-sources.controller.js";
import { DiscoverySourcesService } from "./discovery-sources.service.js";

@Module({
  imports: [QueueModule, AiModule],
  controllers: [DiscoveryController, DiscoverySourcesController, ApifyController],
  providers: [
    CollectorSettingsService,
    DiscoveryIngestService,
    DiscoveryExternalIngestService,
    DiscoveryCandidatesService,
    ApifyClientService,
    ApifyCostGuardService,
    ApifyDiscoveryService,
    DiscoverySourcesService,
    DiscoveryService,
  ],
  exports: [
    CollectorSettingsService,
    DiscoveryService,
    DiscoveryIngestService,
    DiscoveryExternalIngestService,
    DiscoveryCandidatesService,
    DiscoverySourcesService,
    ApifyClientService,
    ApifyCostGuardService,
    ApifyDiscoveryService,
  ],
})
export class DiscoveryModule {}
