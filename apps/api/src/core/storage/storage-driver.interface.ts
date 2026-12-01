export type StorageDriverName = "local" | "s3";

export interface StorageHealthResult {
  status: "up" | "down";
  driver: StorageDriverName;
  location: string;
}

export interface StorageDriver {
  readonly name: StorageDriverName;
  putObject(key: string, buffer: Buffer, mimeType: string): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  getPublicUrl(key: string): string | null;
  checkHealth(): Promise<StorageHealthResult>;
}
