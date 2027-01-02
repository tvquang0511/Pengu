import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { BrandKitsModule } from "../brand-kits/brand-kits.module.js";
import { ComicsModule } from "../comics/comics.module.js";
import { DiscoveryModule } from "../discovery/discovery.module.js";
import { ImagesModule } from "../images/images.module.js";
import { PublishModule } from "../publish/publish.module.js";
import { RendererModule } from "../renderer/renderer.module.js";
import {
  AGENT_QUEUE_NAME,
  AgentHarnessService,
} from "./agent-harness.service.js";
import { AgentOrchestratorProcessor } from "./agent-orchestrator.processor.js";
import { AgentSchedulerService } from "./agent-scheduler.service.js";
import { AgentController } from "./agent.controller.js";
import { AgentIntentCompiler } from "./engine/agent-intent.compiler.js";
import { DeterministicPipelineRunner } from "./engine/deterministic-pipeline.runner.js";
import { ExtensionBridgeService } from "./extension-bridge.service.js";
import { AgentLlmClient } from "./llm/agent-llm.client.js";
import { AgentToolRegistry } from "./tools/agent-tool.registry.js";
import { DiscoveryToolsProvider } from "./tools/discovery.tools.js";
import { ProductionToolsProvider } from "./tools/production.tools.js";
import { PublishAndControlToolsProvider } from "./tools/publish-and-control.tools.js";
import { RefinementToolsProvider } from "./tools/refinement.tools.js";

@Module({
  imports: [
    BullModule.registerQueue({
      name: AGENT_QUEUE_NAME,
    }),
    QueueModule,
    BrandKitsModule,
    DiscoveryModule,
    ImagesModule,
    ComicsModule,
    RendererModule,
    PublishModule,
  ],
  controllers: [AgentController],
  providers: [
    AgentLlmClient,
    DiscoveryToolsProvider,
    ProductionToolsProvider,
    PublishAndControlToolsProvider,
    RefinementToolsProvider,
    AgentToolRegistry,
    AgentIntentCompiler,
    DeterministicPipelineRunner,
    AgentHarnessService,
    AgentSchedulerService,
    ExtensionBridgeService,
    AgentOrchestratorProcessor,
  ],
  exports: [
    AgentHarnessService,
    AgentSchedulerService,
    ExtensionBridgeService,
    AgentToolRegistry,
  ],
})
export class AgentModule {}
