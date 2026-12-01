import { Global, Module } from "@nestjs/common";
import { LocalStorageDriver } from "./drivers/local-storage.driver.js";
import { S3StorageDriver } from "./drivers/s3-storage.driver.js";
import { StorageService } from "./storage.service.js";

@Global()
@Module({
  providers: [LocalStorageDriver, S3StorageDriver, StorageService],
  exports: [StorageService, LocalStorageDriver, S3StorageDriver],
})
export class StorageModule {}
