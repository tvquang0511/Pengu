import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { DiscoveryCandidatesService } from "./discovery-candidates.service.js";
import { DiscoveryController } from "./discovery.controller.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";
import { DiscoveryService } from "./discovery.service.js";
import { DiscoverySourcesController } from "./discovery-sources.controller.js";
import { DiscoverySourcesService } from "./discovery-sources.service.js";

@Module({
  imports: [QueueModule],
  controllers: [DiscoveryController, DiscoverySourcesController],
  providers: [
    DiscoveryIngestService,
    DiscoveryCandidatesService,
    DiscoverySourcesService,
    DiscoveryService,
  ],
  exports: [
    DiscoveryService,
    DiscoveryIngestService,
    DiscoveryCandidatesService,
    DiscoverySourcesService,
  ],
})
export class DiscoveryModule {}
