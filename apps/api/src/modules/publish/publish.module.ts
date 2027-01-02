import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { FacebookPublisher } from "./providers/facebook.publisher.js";
import { InstagramPublisher } from "./providers/instagram.publisher.js";
import { SocialPublisherRegistry } from "./providers/social-publisher.registry.js";
import { TelegramPublisher } from "./providers/telegram.publisher.js";
import { TikTokPublisher } from "./providers/tiktok.publisher.js";
import { WebhookPublisher } from "./providers/webhook.publisher.js";
import { PublishPackageService } from "./publish-package.service.js";
import { PublishScheduleSweeper } from "./publish-schedule.sweeper.js";
import { PublishController } from "./publish.controller.js";
import { SocialAccountsService } from "./social-accounts.service.js";
import { SocialAuthController } from "./social-auth.controller.js";
import { SOCIAL_PUBLISH_QUEUE_NAME } from "./social-publish.constants.js";
import { SocialPublishProcessor } from "./social-publish.processor.js";
import { SocialPublishService } from "./social-publish.service.js";

@Module({
  imports: [
    BullModule.registerQueue({
      name: SOCIAL_PUBLISH_QUEUE_NAME,
    }),
  ],
  controllers: [PublishController, SocialAuthController],
  providers: [
    PublishPackageService,
    FacebookPublisher,
    InstagramPublisher,
    TikTokPublisher,
    TelegramPublisher,
    WebhookPublisher,
    SocialPublisherRegistry,
    SocialAccountsService,
    SocialPublishService,
    SocialPublishProcessor,
    PublishScheduleSweeper,
  ],
  exports: [
    PublishPackageService,
    SocialPublisherRegistry,
    SocialAccountsService,
    SocialPublishService,
  ],
})
export class PublishModule {}
