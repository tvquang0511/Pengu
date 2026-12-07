import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { FacebookPublisher } from "./providers/facebook.publisher.js";
import { InstagramPublisher } from "./providers/instagram.publisher.js";
import { PublishPackageService } from "./publish-package.service.js";
import { PublishController } from "./publish.controller.js";
import { SocialAccountsService } from "./social-accounts.service.js";
import { SocialAuthController } from "./social-auth.controller.js";
import { SocialPublishProcessor } from "./social-publish.processor.js";
import { SocialPublishService } from "./social-publish.service.js";

@Module({
  imports: [
    BullModule.registerQueue({
      name: "social-publishing",
    }),
  ],
  controllers: [PublishController, SocialAuthController],
  providers: [
    PublishPackageService,
    SocialAccountsService,
    FacebookPublisher,
    InstagramPublisher,
    SocialPublishService,
    SocialPublishProcessor,
  ],
  exports: [
    PublishPackageService,
    SocialAccountsService,
    SocialPublishService,
  ],
})
export class PublishModule {}
