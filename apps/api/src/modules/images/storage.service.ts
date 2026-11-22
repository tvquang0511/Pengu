import { Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export interface StoredFileResult {
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
  fileSize: bigint;
  checksum: string;
}

@Injectable()
export class StorageService {
  private getBaseDir(): string {
    const configured = (process.env.STORAGE_LOCAL_PATH ?? "./storage").trim();
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }

  async saveImageBuffer(
    relativeKey: string,
    buffer: Buffer,
    mimeType = "image/png",
  ): Promise<StoredFileResult> {
    const safeKey = relativeKey.replace(/^\/+/, "").replace(/\.\./g, "");
    const fullPath = path.join(this.getBaseDir(), safeKey);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, buffer);

    const metadata = await sharp(buffer).metadata().catch(() => ({
      width: 1024,
      height: 1024,
    }));

    const checksum = createHash("sha256").update(buffer).digest("hex");

    return {
      storageKey: safeKey.replace(/\\/g, "/"),
      mimeType,
      width: metadata.width ?? 1024,
      height: metadata.height ?? 1024,
      fileSize: BigInt(buffer.length),
      checksum,
    };
  }

  async readFileBuffer(storageKey: string): Promise<Buffer> {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\.\./g, "");
    const fullPath = path.join(this.getBaseDir(), safeKey);
    try {
      return await readFile(fullPath);
    } catch {
      throw new NotFoundException(`Stored asset "${storageKey}" not found`);
    }
  }
}
