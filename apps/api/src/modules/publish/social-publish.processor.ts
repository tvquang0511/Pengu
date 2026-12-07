import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { BULLMQ_WORKER_OPTIONS } from "../../queue/bullmq.config.js";
import {
  SocialPublishService,
  type SocialPublishQueuePayload,
} from "./social-publish.service.js";

@Processor("social-publishing", BULLMQ_WORKER_OPTIONS)
export class SocialPublishProcessor extends WorkerHost {
  private readonly logger = new Logger(SocialPublishProcessor.name);

  constructor(private readonly socialPublishService: SocialPublishService) {
    super();
  }

  async process(job: Job<SocialPublishQueuePayload>): Promise<unknown> {
    this.logger.log(
      `Processing social-publishing job=${job.id} publishJobId=${job.data.publishJobId}`,
    );
    return this.socialPublishService.executePublishJob(job.data.publishJobId);
  }
}
