import { rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalStorageDriver } from "../../src/core/storage/drivers/local-storage.driver.js";
import { S3StorageDriver } from "../../src/core/storage/drivers/s3-storage.driver.js";
import { StorageService } from "../../src/core/storage/storage.service.js";

describe("Core StorageService (Local & S3-compatible drivers)", () => {
  const testDir = path.resolve(process.cwd(), "storage-driver-test-tmp");

  afterEach(async () => {
    delete process.env.STORAGE_PROVIDER;
    delete process.env.STORAGE_LOCAL_PATH;
    delete process.env.S3_BUCKET;
    delete process.env.S3_ACCESS_KEY_ID;
    delete process.env.S3_SECRET_ACCESS_KEY;
    delete process.env.S3_PUBLIC_BASE_URL;
    await rm(testDir, { recursive: true, force: true });
  });

  it("saves, reads, checks health, and deletes images via LocalStorageDriver", async () => {
    process.env.STORAGE_PROVIDER = "local";
    process.env.STORAGE_LOCAL_PATH = testDir;

    const service = new StorageService(
      new LocalStorageDriver(),
      new S3StorageDriver(),
    );

    const png = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const stored = await service.saveImageBuffer("panels/test/p1.png", png);
    expect(stored.driver).toBe("local");
    expect(stored.width).toBe(32);
    expect(stored.height).toBe(32);
    expect(service.getPublicUrl(stored.storageKey)).toBeNull();

    const readBack = await service.readFileBuffer(stored.storageKey);
    expect(readBack.equals(png)).toBe(true);

    const health = await service.checkHealth();
    expect(health.status).toBe("up");
    expect(health.driver).toBe("local");

    await service.deleteFile(stored.storageKey);
    await expect(service.readFileBuffer(stored.storageKey)).rejects.toThrow();
  });

  it("selects S3StorageDriver and builds CDN public URL when STORAGE_PROVIDER=s3", async () => {
    process.env.STORAGE_PROVIDER = "s3";
    process.env.S3_BUCKET = "storycanvas-assets";
    process.env.S3_ACCESS_KEY_ID = "storycanvas";
    process.env.S3_SECRET_ACCESS_KEY = "change_me_123";
    process.env.S3_PUBLIC_BASE_URL = "https://cdn.example.com/";

    const s3Driver = new S3StorageDriver();
    const putSpy = vi
      .spyOn(s3Driver, "putObject")
      .mockResolvedValue(undefined);

    const service = new StorageService(new LocalStorageDriver(), s3Driver);
    expect(service.activeDriverName).toBe("s3");
    expect(service.getPublicUrl("exports/c1/slide-01.png")).toBe(
      "https://cdn.example.com/exports/c1/slide-01.png",
    );

    const png = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const stored = await service.saveImageBuffer("exports/c1/slide-01.png", png);
    expect(stored.driver).toBe("s3");
    expect(putSpy).toHaveBeenCalledTimes(1);
  });
});
