import { Global, Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AppLoggerService } from "./app-logger.service.js";
import { HttpLoggingInterceptor } from "./http-logging.interceptor.js";

@Global()
@Module({
  providers: [
    AppLoggerService,
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpLoggingInterceptor,
    },
  ],
  exports: [AppLoggerService],
})
export class LoggerModule {}
