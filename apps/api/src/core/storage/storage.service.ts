import { Injectable, Logger, Optional } from "@nestjs/common";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { LocalStorageDriver } from "./drivers/local-storage.driver.js";
import { S3StorageDriver } from "./drivers/s3-storage.driver.js";
import type {
  StorageDriver,
  StorageDriverName,
  StorageHealthResult,
} from "./storage-driver.interface.js";

export interface StoredFileResult {
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
  fileSize: bigint;
  checksum: string;
  driver: StorageDriverName;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly localDriver: LocalStorageDriver;
  private readonly s3Driver: S3StorageDriver;

  constructor(
    @Optional() localDriver?: LocalStorageDriver,
    @Optional() s3Driver?: S3StorageDriver,
  ) {
    this.localDriver = localDriver ?? new LocalStorageDriver();
    this.s3Driver = s3Driver ?? new S3StorageDriver();
  }

  resolveDriver(): StorageDriver {
    const configured = (process.env.STORAGE_PROVIDER ?? "local")
      .trim()
      .toLowerCase();

    if (configured === "s3" || configured === "r2" || configured === "minio") {
      if (this.s3Driver.isConfigured()) {
        return this.s3Driver;
      }
      this.logger.warn(
        `STORAGE_PROVIDER=${configured} requested but S3 credentials are incomplete. Falling back to local storage.`,
      );
    }

    return this.localDriver;
  }

  get activeDriverName(): StorageDriverName {
    return this.resolveDriver().name;
  }

  private normalizeKey(relativeKey: string): string {
    return relativeKey
      .replace(/^\/+/, "")
      .replace(/\.\./g, "")
      .replace(/\\/g, "/");
  }

  async saveImageBuffer(
    relativeKey: string,
    buffer: Buffer,
    mimeType = "image/png",
  ): Promise<StoredFileResult> {
    const safeKey = this.normalizeKey(relativeKey);
    const driver = this.resolveDriver();

    await driver.putObject(safeKey, buffer, mimeType);

    const metadata = await sharp(buffer)
      .metadata()
      .catch(() => ({
        width: 1024,
        height: 1024,
      }));

    const checksum = createHash("sha256").update(buffer).digest("hex");

    return {
      storageKey: safeKey,
      mimeType,
      width: metadata.width ?? 1024,
      height: metadata.height ?? 1024,
      fileSize: BigInt(buffer.length),
      checksum,
      driver: driver.name,
    };
  }

  async readFileBuffer(storageKey: string): Promise<Buffer> {
    const safeKey = this.normalizeKey(storageKey);
    return this.resolveDriver().getObject(safeKey);
  }

  async deleteFile(storageKey: string): Promise<void> {
    const safeKey = this.normalizeKey(storageKey);
    await this.resolveDriver().deleteObject(safeKey);
  }

  getPublicUrl(storageKey: string): string | null {
    const safeKey = this.normalizeKey(storageKey);
    return this.resolveDriver().getPublicUrl(safeKey);
  }

  checkHealth(): Promise<StorageHealthResult> {
    return this.resolveDriver().checkHealth();
  }
}
