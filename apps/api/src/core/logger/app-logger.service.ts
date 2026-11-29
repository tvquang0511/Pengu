import { Injectable, Logger } from "@nestjs/common";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { AppConfigService } from "../config/app-config.service.js";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  context: string;
  message: string;
  requestId?: string;
  meta?: Record<string, unknown>;
}

@Injectable()
export class AppLoggerService {
  private readonly nestLogger = new Logger("AppLogger");

  constructor(private readonly appConfig: AppConfigService) {}

  private async persistLogLine(entry: StructuredLogEntry): Promise<void> {
    if (this.appConfig.nodeEnv === "test") {
      return;
    }

    try {
      const logDir = this.appConfig.logDir;
      await mkdir(logDir, { recursive: true });
      const fileName = entry.level === "error" ? "error.log" : "app.log";
      const line = `${JSON.stringify(entry)}\n`;
      await appendFile(path.join(logDir, fileName), line, "utf8");
    } catch {
      // Never crash business logic because of log file I/O
    }
  }

  info(
    context: string,
    message: string,
    meta?: Record<string, unknown>,
    requestId?: string,
  ) {
    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level: "info",
      context,
      message,
      requestId,
      meta,
    };
    this.nestLogger.log(
      `${requestId ? `[${requestId}] ` : ""}[${context}] ${message}`,
    );
    void this.persistLogLine(entry);
  }

  warn(
    context: string,
    message: string,
    meta?: Record<string, unknown>,
    requestId?: string,
  ) {
    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level: "warn",
      context,
      message,
      requestId,
      meta,
    };
    this.nestLogger.warn(
      `${requestId ? `[${requestId}] ` : ""}[${context}] ${message}`,
    );
    void this.persistLogLine(entry);
  }

  error(
    context: string,
    message: string,
    meta?: Record<string, unknown>,
    requestId?: string,
  ) {
    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level: "error",
      context,
      message,
      requestId,
      meta,
    };
    this.nestLogger.error(
      `${requestId ? `[${requestId}] ` : ""}[${context}] ${message}`,
    );
    void this.persistLogLine(entry);
  }
}
