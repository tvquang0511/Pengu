import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Injectable, NotFoundException } from "@nestjs/common";
import type {
  StorageDriver,
  StorageHealthResult,
} from "../storage-driver.interface.js";

/**
 * S3-compatible storage driver supporting MinIO (local S3), Cloudflare R2,
 * AWS S3, Supabase Storage, and DigitalOcean Spaces via S3_ENDPOINT.
 */
@Injectable()
export class S3StorageDriver implements StorageDriver {
  readonly name = "s3" as const;
  private client: S3Client | null = null;
  private clientSignature = "";

  private getConfig() {
    return {
      endpoint: (process.env.S3_ENDPOINT ?? "").trim() || undefined,
      region: (process.env.S3_REGION ?? "auto").trim() || "auto",
      bucket: (process.env.S3_BUCKET ?? "storycanvas-assets").trim(),
      accessKeyId: (process.env.S3_ACCESS_KEY_ID ?? "").trim(),
      secretAccessKey: (process.env.S3_SECRET_ACCESS_KEY ?? "").trim(),
      publicBaseUrl: (process.env.S3_PUBLIC_BASE_URL ?? "")
        .trim()
        .replace(/\/+$/, ""),
      forcePathStyle:
        (process.env.S3_FORCE_PATH_STYLE ?? "true").toLowerCase() !== "false",
    };
  }

  isConfigured(): boolean {
    const cfg = this.getConfig();
    return Boolean(cfg.bucket && cfg.accessKeyId && cfg.secretAccessKey);
  }

  private getClient(): S3Client {
    const cfg = this.getConfig();
    const signature = `${cfg.endpoint}|${cfg.region}|${cfg.accessKeyId}|${cfg.forcePathStyle}`;
    if (!this.client || this.clientSignature !== signature) {
      this.client = new S3Client({
        endpoint: cfg.endpoint,
        region: cfg.region,
        forcePathStyle: cfg.forcePathStyle,
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      });
      this.clientSignature = signature;
    }
    return this.client;
  }

  async putObject(
    key: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<void> {
    const cfg = this.getConfig();
    const client = this.getClient();
    const putCmd = () =>
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      });

    try {
      await client.send(putCmd());
    } catch (error: any) {
      if (error?.name === "NoSuchBucket" || error?.Code === "NoSuchBucket") {
        await client.send(new CreateBucketCommand({ Bucket: cfg.bucket }));
        await client.send(putCmd());
        return;
      }
      throw error;
    }
  }

  async getObject(key: string): Promise<Buffer> {
    const cfg = this.getConfig();
    try {
      const res = await this.getClient().send(
        new GetObjectCommand({
          Bucket: cfg.bucket,
          Key: key,
        }),
      );
      if (!res.Body) {
        throw new NotFoundException(`Stored S3 asset "${key}" has empty body`);
      }
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new NotFoundException(`Stored S3 asset "${key}" not found`);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const cfg = this.getConfig();
    await this.getClient()
      .send(
        new DeleteObjectCommand({
          Bucket: cfg.bucket,
          Key: key,
        }),
      )
      .catch(() => undefined);
  }

  getPublicUrl(key: string): string | null {
    const cfg = this.getConfig();
    if (!cfg.publicBaseUrl) {
      return null;
    }
    const cleanKey = key.replace(/^\/+/, "");
    return `${cfg.publicBaseUrl}/${cleanKey}`;
  }

  async checkHealth(): Promise<StorageHealthResult> {
    const cfg = this.getConfig();
    const location = `${cfg.endpoint ?? "aws-s3"}/${cfg.bucket}`;
    if (!this.isConfigured()) {
      return { status: "down", driver: "s3", location };
    }
    try {
      await this.getClient().send(
        new HeadBucketCommand({ Bucket: cfg.bucket }),
      );
      return { status: "up", driver: "s3", location };
    } catch {
      return { status: "down", driver: "s3", location };
    }
  }
}
