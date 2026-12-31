import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { BULLMQ_WORKER_OPTIONS } from "../../queue/bullmq.config.js";
import {
  AGENT_QUEUE_NAME,
  AgentHarnessService,
} from "./agent-harness.service.js";
import { AgentSchedulerService } from "./agent-scheduler.service.js";

export interface AgentQueueJobPayload {
  runId?: string;
  scheduleId?: string;
}

@Processor(AGENT_QUEUE_NAME, {
  ...BULLMQ_WORKER_OPTIONS,
  lockDuration: 150_000,
})
export class AgentOrchestratorProcessor extends WorkerHost {
  private readonly logger = new Logger(AgentOrchestratorProcessor.name);

  constructor(
    private readonly harness: AgentHarnessService,
    private readonly scheduler: AgentSchedulerService,
  ) {
    super();
  }

  async process(job: Job<AgentQueueJobPayload>) {
    if (job.name === "agent-schedule-trigger" && job.data.scheduleId) {
      this.logger.log(
        `Triggering scheduled Agent run for schedule ${job.data.scheduleId}`,
      );
      return this.scheduler.triggerScheduleNow(job.data.scheduleId);
    }

    if (job.data.runId) {
      this.logger.debug(`Executing Agent tick for run ${job.data.runId}`);
      return this.harness.executeTick(job.data.runId);
    }

    return { ignored: true };
  }
}
