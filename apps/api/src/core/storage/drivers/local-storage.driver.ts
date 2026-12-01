import { Injectable, NotFoundException } from "@nestjs/common";
import {
  access,
  constants,
  mkdir,
  readFile,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import type {
  StorageDriver,
  StorageHealthResult,
} from "../storage-driver.interface.js";

@Injectable()
export class LocalStorageDriver implements StorageDriver {
  readonly name = "local" as const;

  getBaseDir(): string {
    const configured = (process.env.STORAGE_LOCAL_PATH ?? "./storage").trim();
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }

  private resolveSafePath(storageKey: string): string {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\.\./g, "");
    return path.join(this.getBaseDir(), safeKey);
  }

  async putObject(
    key: string,
    buffer: Buffer,
    _mimeType: string,
  ): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, buffer);
  }

  async getObject(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(key);
    try {
      return await readFile(fullPath);
    } catch {
      throw new NotFoundException(`Stored asset "${key}" not found`);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await unlink(fullPath).catch(() => undefined);
  }

  getPublicUrl(_key: string): string | null {
    return null;
  }

  async checkHealth(): Promise<StorageHealthResult> {
    const dir = this.getBaseDir();
    try {
      await mkdir(dir, { recursive: true });
      await access(dir, constants.R_OK | constants.W_OK);
      return { status: "up", driver: "local", location: dir };
    } catch {
      return { status: "down", driver: "local", location: dir };
    }
  }
}
