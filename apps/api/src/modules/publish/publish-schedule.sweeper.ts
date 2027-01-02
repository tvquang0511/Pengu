import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { SocialPublishService } from "./social-publish.service.js";

const DEFAULT_SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class PublishScheduleSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PublishScheduleSweeper.name);
  private timer: NodeJS.Timeout | null = null;
  private isSweeping = false;

  constructor(private readonly socialPublishService: SocialPublishService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === "test" || process.env.DISABLE_PUBLISH_SWEEPER === "true") {
      return;
    }
    const intervalMs = Math.max(
      15_000,
      Number(process.env.PUBLISH_SWEEPER_INTERVAL_MS ?? DEFAULT_SWEEP_INTERVAL_MS) ||
        DEFAULT_SWEEP_INTERVAL_MS,
    );
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    this.timer.unref?.();
    this.logger.log(
      `PublishScheduleSweeper started (interval=${intervalMs}ms).`,
    );
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick() {
    if (this.isSweeping) return;
    this.isSweeping = true;
    try {
      await this.socialPublishService.sweepDueScheduledJobs();
    } catch (error) {
      this.logger.error(
        `PublishScheduleSweeper tick failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.isSweeping = false;
    }
  }
}
