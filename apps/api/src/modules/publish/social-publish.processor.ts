import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { BULLMQ_WORKER_OPTIONS } from "../../queue/bullmq.config.js";
import { SOCIAL_PUBLISH_QUEUE_NAME } from "./social-publish.constants.js";
import {
  SocialPublishService,
  type SocialPublishQueuePayload,
} from "./social-publish.service.js";

@Processor(SOCIAL_PUBLISH_QUEUE_NAME, {
  ...BULLMQ_WORKER_OPTIONS,
  lockDuration: 120_000,
})
export class SocialPublishProcessor extends WorkerHost {
  private readonly logger = new Logger(SocialPublishProcessor.name);

  constructor(private readonly socialPublishService: SocialPublishService) {
    super();
  }

  async process(job: Job<SocialPublishQueuePayload>): Promise<unknown> {
    this.logger.log(
      `Processing ${SOCIAL_PUBLISH_QUEUE_NAME} job=${job.id} publishJobId=${job.data.publishJobId}`,
    );
    return this.socialPublishService.executePublishJob(job.data.publishJobId);
  }
}
