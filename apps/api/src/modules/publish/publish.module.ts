import { Module } from "@nestjs/common";
import { PublishPackageService } from "./publish-package.service.js";
import { PublishController } from "./publish.controller.js";

@Module({
  controllers: [PublishController],
  providers: [PublishPackageService],
  exports: [PublishPackageService],
})
export class PublishModule {}
