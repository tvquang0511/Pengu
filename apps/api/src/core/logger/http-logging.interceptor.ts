import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { Observable, tap } from "rxjs";
import { AppLoggerService } from "./app-logger.service.js";

export type RequestWithId = Request & { requestId?: string };

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: AppLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithId>();
    const res = http.getResponse<Response>();

    const incomingId = req.headers["x-request-id"];
    const requestId =
      typeof incomingId === "string" && incomingId.trim().length > 0
        ? incomingId.trim()
        : randomUUID().slice(0, 8);

    req.requestId = requestId;
    res.setHeader("x-request-id", requestId);

    const startedAt = Date.now();
    const { method, originalUrl } = req;

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - startedAt;
          this.logger.info(
            "HTTP",
            `${method} ${originalUrl} -> ${res.statusCode} (${durationMs}ms)`,
            {
              method,
              path: originalUrl,
              statusCode: res.statusCode,
              durationMs,
            },
            requestId,
          );
        },
        error: () => {
          // Errors are logged with full detail by AllExceptionsFilter
        },
      }),
    );
  }
}
