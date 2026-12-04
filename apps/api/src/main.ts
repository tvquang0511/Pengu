import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module.js";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.useBodyParser("json", { limit: "15mb" });
  app.useBodyParser("urlencoded", { extended: true, limit: "15mb" });

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.enableCors({
    origin: true,
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  });

  app.setGlobalPrefix("api/v1", {
    exclude: ["/"],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("StoryCanvas AI — API Documentation")
    .setDescription(
      "Tài liệu REST API đầy đủ cho StoryCanvas AI: Thu thập nội dung (Discovery & Sources), Chuyển thể kịch bản (Stories), Storyboard (Comics), Vẽ ảnh & Render PNG (Images), và Theo dõi tiến độ (Workflows).",
    )
    .setVersion("1.1.0")
    .addTag("Discovery Sources", "Quản lý kho nguồn tin & quét tự động (Stage 1)")
    .addTag(
      "Discovery (Content Intelligence)",
      "Hộp duyệt ứng viên, thu thập nhanh RSS/URL & chấm điểm AI",
    )
    .addTag("Stories", "Quản lý truyện & Chuyển thể kịch bản (Công đoạn 2)")
    .addTag("Comics", "Tạo Comic, Storyboard & Duyệt phiên bản (Công đoạn 3)")
    .addTag("Images & Assets", "Vẽ ảnh nhân vật/panel & Render PNG 1080x1350 (Công đoạn 4 & 5)")
    .addTag("Workflows", "Theo dõi tiến độ job nền BullMQ")
    .addTag("Health", "Kiểm tra trạng thái hệ thống & kết nối DB/Redis/Storage")
    .addTag("Maintenance", "Giám sát BullMQ queues, thống kê storage & xem cấu hình an toàn")
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: "list",
      filter: true,
      displayRequestDuration: true,
    },
    customSiteTitle: "StoryCanvas AI — Swagger API Docs",
  });

  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
  await app.listen(port);
}
await bootstrap();
