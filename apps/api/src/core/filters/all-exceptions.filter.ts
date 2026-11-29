import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Response } from "express";
import { AppLoggerService } from "../logger/app-logger.service.js";
import type { RequestWithId } from "../logger/http-logging.interceptor.js";

function mapPrismaError(error: unknown): {
  status: number;
  errorCode: string;
  message: string;
} | null {
  if (!error || typeof error !== "object") return null;
  const errObj = error as { code?: unknown; message?: unknown };
  if (typeof errObj.code !== "string") return null;

  switch (errObj.code) {
    case "P2002":
      return {
        status: HttpStatus.CONFLICT,
        errorCode: "DB_UNIQUE_CONFLICT",
        message: "Dữ liệu bị trùng khóa duy nhất trong cơ sở dữ liệu.",
      };
    case "P2003":
      return {
        status: HttpStatus.CONFLICT,
        errorCode: "DB_FOREIGN_KEY_CONFLICT",
        message: "Không thể xóa hoặc sửa bản ghi vì đang được dữ liệu khác tham chiếu.",
      };
    case "P2025":
      return {
        status: HttpStatus.NOT_FOUND,
        errorCode: "DB_RECORD_NOT_FOUND",
        message: "Không tìm thấy bản ghi tương ứng trong cơ sở dữ liệu.",
      };
    case "P1001":
      return {
        status: HttpStatus.SERVICE_UNAVAILABLE,
        errorCode: "DB_UNREACHABLE",
        message: "Không thể kết nối tới PostgreSQL. Hãy kiểm tra Docker container.",
      };
    default:
      return null;
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== "http") {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const req = ctx.getRequest<RequestWithId>();
    const res = ctx.getResponse<Response>();

    const requestId = req.requestId ?? randomUUID().slice(0, 8);
    res.setHeader("x-request-id", requestId);

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorCode = "INTERNAL_SERVER_ERROR";
    let message: string | string[] = "Internal server error";
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      errorCode = HttpStatus[statusCode] ?? "HTTP_ERROR";
      const responseBody = exception.getResponse();

      if (typeof responseBody === "string") {
        message = responseBody;
      } else if (responseBody && typeof responseBody === "object") {
        const body = responseBody as Record<string, unknown>;
        if (typeof body.message === "string" || Array.isArray(body.message)) {
          message = body.message as string | string[];
        }
        if (body.issues !== undefined) {
          details = body.issues;
        }
      }
    } else {
      const prismaMapped = mapPrismaError(exception);
      if (prismaMapped) {
        statusCode = prismaMapped.status;
        errorCode = prismaMapped.errorCode;
        message = prismaMapped.message;
      } else if (exception instanceof Error) {
        message = exception.message;
      }
    }

    const logMeta: Record<string, unknown> = {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      errorCode,
      message,
    };

    if (statusCode >= 500 && exception instanceof Error) {
      logMeta.stack = exception.stack;
      this.logger.error(
        "ExceptionFilter",
        `${req.method} ${req.originalUrl} -> ${statusCode} (${errorCode}): ${Array.isArray(message) ? message.join(", ") : message}`,
        logMeta,
        requestId,
      );
    } else {
      this.logger.warn(
        "ExceptionFilter",
        `${req.method} ${req.originalUrl} -> ${statusCode} (${errorCode})`,
        logMeta,
        requestId,
      );
    }

    res.status(statusCode).json({
      statusCode,
      errorCode,
      message,
      ...(details !== undefined ? { details } : {}),
      path: req.originalUrl,
      requestId,
      timestamp: new Date().toISOString(),
    });
  }
}
