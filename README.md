# StoryCanvas AI --- Conversation Handoff & Technical Specification

> Tài liệu bàn giao ngữ cảnh cho AI agents tham gia phát triển dự án
> StoryCanvas AI.
>
> **Phạm vi:** Tổng hợp các yêu cầu, quyết định và nội dung kỹ thuật có
> thể khôi phục từ cuộc trò chuyện hiện tại. Những phản hồi assistant ở
> các lượt trước không còn hiện đầy đủ trong ngữ cảnh hiện tại, vì vậy
> phần mô tả SRS/kiến trúc ban đầu được ghi lại dưới dạng yêu cầu và
> quyết định đã xác nhận, không giả định đó là bản transcript nguyên
> văn.

------------------------------------------------------------------------

## 1. Tổng quan dự án

**Tên dự án:** StoryCanvas AI\
**Định hướng sản phẩm:** Một hệ thống AI tự động hóa việc thu thập câu
chuyện/nội dung từ Internet, chọn lọc và chuyển thể thành những câu
chuyện được kể bằng tranh comic, phù hợp đăng tải trên mạng xã hội.

### 1.1. Ý tưởng ban đầu

Người dùng muốn xây dựng một dự án tự động hóa AI với quy trình tổng
quát:

1.  Thu thập nội dung/câu chuyện từ các nguồn trên Internet.
2.  Phân tích, đánh giá và chọn lọc những câu chuyện có tiềm năng.
3.  Chuyển thể câu chuyện thành kịch bản ngắn phù hợp với hình thức
    comic.
4.  Lập storyboard, chia câu chuyện thành các panel/cảnh.
5.  Tạo hình ảnh minh họa bằng AI.
6.  Giữ phong cách hình ảnh và đặc điểm nhân vật nhất quán giữa các
    panel.
7.  Ghép hình ảnh, lời thoại và bố cục thành sản phẩm comic hoàn chỉnh.
8.  Cho phép người dùng kiểm duyệt/chỉnh sửa trước khi xuất bản lên mạng
    xã hội.

Hình thức đầu ra tham chiếu là comic kể chuyện đời thường bằng tranh vẽ
đơn giản, nét tay, nhân vật tối giản, có khung truyện, lời dẫn và bong
bóng thoại. Người dùng đã cung cấp các ảnh comic tiếng Việt làm ví dụ
phong cách trình bày và cách kể chuyện.

### 1.2. Định hướng đã chốt

  -----------------------------------------------------------------------
  Hạng mục                            Quyết định
  ----------------------------------- -----------------------------------
  Product purpose                     Social

  Automation mode                     Hybrid --- kết hợp tự động hóa và
                                      bước kiểm duyệt/chỉnh sửa của con
                                      người

  Visual style                        Consistent --- duy trì phong cách
                                      hình ảnh và tính nhất quán nhân vật

  Story sources                       Internet

  Repository                          Monorepo

  First module                        Engine

  Image generation                    API
  -----------------------------------------------------------------------

### 1.3. Ý nghĩa các lựa chọn

-   **Social:** Đầu ra ưu tiên nội dung comic có thể đăng trên các nền
    tảng mạng xã hội.
-   **Hybrid:** Không tự động xuất bản hoàn toàn ngay từ đầu. Hệ thống
    tự động thu thập, phân tích, chuyển thể và tạo bản nháp; con người
    có thể duyệt/chỉnh sửa.
-   **Consistent:** Cần thiết kế cơ chế giữ character identity, art
    direction, palette, style và reference images xuyên suốt các panel.
-   **Internet:** Hệ thống cần có khả năng thu thập câu chuyện từ nguồn
    trực tuyến, đồng thời lưu nguồn gốc và metadata.
-   **Monorepo:** Frontend, backend và shared packages nằm trong một
    repository.
-   **Engine first:** Ưu tiên xây dựng nền tảng xử lý comic/workflow
    trước các tính năng discovery/content intelligence đầy đủ.
-   **Image generation API:** Tạo ảnh qua API của nhà cung cấp, không
    đặt mục tiêu tự host model trong MVP ban đầu.

------------------------------------------------------------------------

## 2. Các yêu cầu người dùng đã nêu trong cuộc trò chuyện

### Yêu cầu 1 --- Ý tưởng dự án

Người dùng mô tả mong muốn:

> Xây dựng một dự án tự động hóa AI, thu thập nội dung/câu chuyện từ
> nhiều nguồn, chọn lọc nội dung tốt, lên kế hoạch tạo các ảnh nội dung
> và tạo ra sản phẩm là những câu chuyện được miêu tả bằng tranh.

Người dùng muốn được tư vấn: - Các công việc cần thực hiện. - Những
khoản đầu tư cần thiết. - Công nghệ nên sử dụng. - Pipeline tổng thể của
hệ thống.

### Yêu cầu 2 --- Định hướng sản phẩm

Người dùng chọn: 1. Mục đích: social. 2. Tự động hóa: hybrid. 3. Phong
cách hình ảnh: consistent. 4. Nguồn câu chuyện: Internet.

Người dùng yêu cầu xây dựng: - Software Requirements Specification
(SRS). - Kiến trúc kỹ thuật chi tiết. - Database schema. - Module
breakdown. - Kế hoạch triển khai MVP.

### Yêu cầu 3 --- Quyết định triển khai

Người dùng chốt: - Repository: monorepo. - Module đầu tiên: engine. -
Image generation: API.

Người dùng yêu cầu viết Technical Specification và implementation plan
cho Sprint 1, bao gồm: - Cấu trúc repository. - Package dependencies. -
Docker Compose. - Prisma schema. - Các task theo thứ tự dependency. -
Hướng dẫn triển khai từng bước.

------------------------------------------------------------------------

## 3. Product pipeline mục tiêu

Pipeline tổng thể được định hướng như sau:

``` text
Internet Sources
      |
      v
Content Collection
      |
      v
Source Normalization & Deduplication
      |
      v
Story Candidate Database
      |
      v
Story Evaluation / Scoring
      |
      v
Human Review & Selection
      |
      v
Story Adaptation Engine
      |
      v
Comic Script
      |
      v
Storyboard Engine
      |
      v
Character & Art Direction Setup
      |
      v
Prompt Construction
      |
      v
Image Generation API
      |
      v
Image Review / Regeneration
      |
      v
Comic Rendering Engine
      |
      v
Human Review & Editing
      |
      v
Social-ready Export
      |
      v
Manual / Assisted Publishing
```

### 3.1. Hybrid automation

Hệ thống không nên tự động xuất bản nội dung chưa được kiểm duyệt. Những
điểm kiểm soát của con người nên gồm:

-   Chọn câu chuyện phù hợp.
-   Duyệt nội dung chuyển thể.
-   Duyệt storyboard.
-   Duyệt ảnh hoặc yêu cầu regenerate.
-   Duyệt comic hoàn chỉnh trước khi đăng.

### 3.2. Phân biệt Engine và Content Intelligence

**Comic Generation Engine** chịu trách nhiệm chuyển một câu chuyện đã
chọn thành comic.

**Content Intelligence** chịu trách nhiệm tìm kiếm/thu thập câu chuyện
trên Internet, đánh giá và đề xuất câu chuyện.

Để giảm phạm vi MVP, nên làm Engine trước với input là câu chuyện do
người dùng nhập hoặc đưa vào. Sau đó mới tích hợp pipeline thu thập và
chọn lọc nội dung từ Internet.

------------------------------------------------------------------------

## 4. Technical direction đã đề xuất cho Sprint 1

### 4.1. Kiến trúc monorepo

Đề xuất cấu trúc repository:

``` text
StoryCanvas/
├── apps/
│   ├── web/                    # Next.js frontend
│   └── api/                    # NestJS backend
│       ├── prisma/
│       │   ├── schema.prisma
│       │   └── migrations/
│       └── src/
│           ├── database/
│           ├── modules/
│           ├── queue/
│           ├── workflows/
│           └── generated/
├── packages/
│   └── contracts/              # Shared DTOs, schemas and types
│       └── src/
│           ├── story/
│           ├── comic/
│           └── generation/
├── infrastructure/
│   ├── docker/
│   └── scripts/
├── docs/
│   └── ADR/
├── docker-compose.yml
├── pnpm-workspace.yaml
├── package.json
├── .npmrc
├── .nvmrc
├── .env.example
├── .gitignore
└── README.md
```

### 4.2. Công nghệ được đề xuất

  Layer               Technology                      Vai trò
  ------------------- ------------------------------- ------------------------------------
  Monorepo            pnpm workspaces                 Quản lý workspace
  Frontend            Next.js + TypeScript            Dashboard/editor
  Backend             NestJS + TypeScript             API và business logic
  Database            PostgreSQL                      Dữ liệu nghiệp vụ
  ORM                 Prisma 7                        Schema, migration, database access
  Queue               BullMQ                          Background jobs
  Queue backend       Redis                           Queue state/cache
  Image processing    Sharp                           Resize/composite/export
  Validation          Zod, class-validator            Input/schema validation
  API documentation   Swagger                         API docs
  Infrastructure      Docker Compose                  PostgreSQL và Redis local
  Image generation    External image generation API   Sinh hình ảnh
  Shared contracts    Internal workspace package      Chia sẻ types/schema

**Node.js:** đề xuất dùng Node.js 24.x.\
**pnpm:** đề xuất pnpm 10.x.\
**Docker:** Docker Desktop trên Windows 11.

> Dependency versions cần được kiểm tra lại tại thời điểm cài đặt. Không
> được mặc định một version được nêu trong tài liệu này vẫn là version
> mới nhất hoặc tương thích tuyệt đối. Commit lockfile sau khi cài đặt
> và chạy build/test.

------------------------------------------------------------------------

## 5. Docker Compose --- Sprint 1

### 5.1. Phạm vi infrastructure

Sprint 1 chỉ cần: - PostgreSQL 17. - Redis 7.4.

Chưa cần: - RabbitMQ --- BullMQ đã sử dụng Redis. - Kubernetes. -
Elasticsearch. - MinIO --- có thể bổ sung storage adapter sau khi có nhu
cầu cụ thể.

Frontend và backend chạy trực tiếp trên Windows trong development;
Docker quản lý infrastructure.

### 5.2. `docker-compose.yml`

``` yaml
services:
  postgres:
    image: postgres:17-alpine
    container_name: storycanvas-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test:
        - CMD-SHELL
        - pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7.4-alpine
    container_name: storycanvas-redis
    restart: unless-stopped
    command: redis-server --appendonly yes
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  postgres_data:
  redis_data:
```

### 5.3. `.env.example`

``` env
NODE_ENV=development
API_PORT=4000
WEB_PORT=3000

POSTGRES_USER=storycanvas
POSTGRES_PASSWORD=change_me
POSTGRES_DB=storycanvas

DATABASE_URL=postgresql://storycanvas:change_me@localhost:5432/storycanvas?schema=public

REDIS_HOST=localhost
REDIS_PORT=6379

GEMINI_API_KEY=
OPENAI_API_KEY=

STORAGE_PROVIDER=local
STORAGE_LOCAL_PATH=./storage
```

Tạo `.env` từ file mẫu:

``` powershell
Copy-Item .env.example .env
```

Không commit `.env` hoặc API keys lên Git.

### 5.4. Khởi động và kiểm tra

``` powershell
docker compose up -d
docker compose ps
```

Kiểm tra PostgreSQL:

``` powershell
docker exec -it storycanvas-postgres psql -U storycanvas -d storycanvas
```

Trong psql:

``` sql
SELECT version();
\q
```

Kiểm tra Redis:

``` powershell
docker exec -it storycanvas-redis redis-cli ping
```

Kết quả mong đợi:

``` text
PONG
```

------------------------------------------------------------------------

## 6. Database design --- Prisma schema

### 6.1. Các nguyên tắc thiết kế

1.  UUID làm primary key.
2.  Timestamp lưu UTC.
3.  Một lần tạo ảnh tương ứng một GenerationJob.
4.  Chỉnh sửa storyboard có thể tạo ComicVersion mới.
5.  Ảnh binary lưu trong object storage; PostgreSQL lưu metadata và
    storage key.
6.  Workflow nghiệp vụ được lưu trong database; Redis/BullMQ không phải
    nguồn dữ liệu nghiệp vụ duy nhất.

### 6.2. ERD

``` mermaid
erDiagram
    STORIES ||--o{ COMICS : adapted_into
    STORIES ||--o{ CHARACTERS : contains

    ART_STYLES ||--o{ CHARACTERS : defines
    ART_STYLES ||--o{ COMICS : applies

    CHARACTERS ||--o{ CHARACTER_REFERENCES : has
    CHARACTERS ||--o{ PANEL_CHARACTERS : appears_in

    COMICS ||--o{ COMIC_VERSIONS : versions
    COMIC_VERSIONS ||--o{ PANELS : contains

    PANELS ||--o{ PANEL_CHARACTERS : assigns
    PANELS ||--o{ ASSETS : generates
    PANELS ||--o{ GENERATION_JOBS : processed_by

    COMICS ||--o{ WORKFLOW_RUNS : tracks
    WORKFLOW_RUNS ||--o{ GENERATION_JOBS : contains
```

### 6.3. Prisma schema --- bản khởi đầu

Đường dẫn: `apps/api/prisma/schema.prisma`

``` prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum StoryStatus {
  DRAFT
  READY
  ARCHIVED
}

enum ComicStatus {
  DRAFT
  QUEUED
  GENERATING
  NEEDS_REVIEW
  APPROVED
  FAILED
}

enum WorkflowStatus {
  PENDING
  RUNNING
  COMPLETED
  FAILED
  CANCELLED
}

enum PanelStatus {
  PENDING
  GENERATING
  GENERATED
  APPROVED
  FAILED
}

enum GenerationJobStatus {
  PENDING
  ACTIVE
  COMPLETED
  FAILED
  CANCELLED
}

enum AssetType {
  CHARACTER_REFERENCE
  PANEL_IMAGE
  COMIC_PAGE
  COMIC_EXPORT
}

model Story {
  id           String      @id @default(uuid()) @db.Uuid
  title        String      @db.VarChar(500)
  sourceUrl    String?     @db.Text
  sourceTitle  String?     @db.Text
  originalText String?     @db.Text
  summary      String?     @db.Text
  coreConflict String?     @db.Text
  ending       String?     @db.Text
  language     String      @default("vi") @db.VarChar(10)
  status       StoryStatus @default(DRAFT)
  metadata     Json        @default("{}")
  characters   Character[]
  comics       Comic[]
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt

  @@index([status, createdAt])
  @@map("stories")
}

model ArtStyle {
  id             String   @id @default(uuid()) @db.Uuid
  name           String   @db.VarChar(255)
  slug           String   @unique @db.VarChar(100)
  description    String?  @db.Text
  basePrompt     String   @db.Text
  negativePrompt String?  @db.Text
  colorPalette   Json     @default("{}")
  visualRules    Json     @default("{}")
  isDefault      Boolean  @default(false)
  isActive       Boolean  @default(true)
  characters     Character[]
  comics         Comic[]
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@map("art_styles")
}

model Character {
  id          String   @id @default(uuid()) @db.Uuid
  storyId     String?  @db.Uuid
  artStyleId  String?  @db.Uuid
  name        String   @db.VarChar(255)
  description String?  @db.Text
  appearance  Json
  personality Json     @default("{}")
  clothing    Json     @default("{}")

  story Story? @relation(
    fields: [storyId],
    references: [id],
    onDelete: SetNull
  )

  artStyle ArtStyle? @relation(
    fields: [artStyleId],
    references: [id],
    onDelete: SetNull
  )

  references CharacterReference[]
  panelLinks PanelCharacter[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([storyId])
  @@map("characters")
}

model CharacterReference {
  id            String   @id @default(uuid()) @db.Uuid
  characterId   String   @db.Uuid
  storageKey    String   @db.Text
  referenceType String   @default("CHARACTER_SHEET")
  isPrimary     Boolean  @default(false)
  metadata      Json     @default("{}")

  character Character @relation(
    fields: [characterId],
    references: [id],
    onDelete: Cascade
  )

  createdAt DateTime @default(now())

  @@index([characterId])
  @@map("character_references")
}

model Comic {
  id         String      @id @default(uuid()) @db.Uuid
  storyId    String      @db.Uuid
  artStyleId String      @db.Uuid
  title      String      @db.VarChar(500)
  status     ComicStatus @default(DRAFT)

  story Story @relation(
    fields: [storyId],
    references: [id],
    onDelete: Restrict
  )

  artStyle ArtStyle @relation(
    fields: [artStyleId],
    references: [id],
    onDelete: Restrict
  )

  versions  ComicVersion[]
  workflows WorkflowRun[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status, createdAt])
  @@map("comics")
}

model ComicVersion {
  id            String   @id @default(uuid()) @db.Uuid
  comicId       String   @db.Uuid
  versionNumber Int
  layoutType    String   @default("VERTICAL")
  outputFormat  String   @default("PNG")
  totalPanels   Int      @default(0)
  canvasWidth   Int      @default(1080)
  canvasHeight  Int      @default(1350)

  comic Comic @relation(
    fields: [comicId],
    references: [id],
    onDelete: Cascade
  )

  panels Panel[]

  createdAt DateTime @default(now())

  @@unique([comicId, versionNumber])
  @@map("comic_versions")
}

model Panel {
  id                     String      @id @default(uuid()) @db.Uuid
  comicVersionId         String      @db.Uuid
  panelNumber            Int
  sceneDescription       String?     @db.Text
  actionDescription      String?     @db.Text
  expressionDescription  String?     @db.Text
  cameraAngle            String?     @db.VarChar(100)
  background             String?     @db.Text
  narration              String?     @db.Text
  dialogue               Json        @default("[]")
  imagePrompt            String?     @db.Text
  status                 PanelStatus @default(PENDING)

  comicVersion ComicVersion @relation(
    fields: [comicVersionId],
    references: [id],
    onDelete: Cascade
  )

  characters     PanelCharacter[]
  assets         Asset[]
  generationJobs GenerationJob[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([comicVersionId, panelNumber])
  @@map("panels")
}

model PanelCharacter {
  panelId     String @db.Uuid
  characterId String @db.Uuid
  action      String? @db.Text
  expression  String? @db.Text

  panel Panel @relation(
    fields: [panelId],
    references: [id],
    onDelete: Cascade
  )

  character Character @relation(
    fields: [characterId],
    references: [id],
    onDelete: Cascade
  )

  @@id([panelId, characterId])
  @@map("panel_characters")
}

model Asset {
  id         String    @id @default(uuid()) @db.Uuid
  panelId    String?   @db.Uuid
  type       AssetType
  storageKey String    @unique @db.Text
  mimeType   String?   @db.VarChar(100)
  width      Int?
  height     Int?
  fileSize   BigInt?
  checksum   String?   @db.VarChar(64)
  isSelected Boolean   @default(false)
  metadata   Json      @default("{}")

  panel Panel? @relation(
    fields: [panelId],
    references: [id],
    onDelete: SetNull
  )

  outputJobs GenerationJob[] @relation("JobOutput")

  createdAt DateTime @default(now())

  @@index([panelId, type])
  @@map("assets")
}

model WorkflowRun {
  id          String         @id @default(uuid()) @db.Uuid
  comicId     String         @db.Uuid
  status      WorkflowStatus @default(PENDING)
  currentStep String?        @db.VarChar(100)
  input       Json           @default("{}")
  result      Json?
  error       String?        @db.Text
  startedAt   DateTime?
  completedAt DateTime?

  comic Comic @relation(
    fields: [comicId],
    references: [id],
    onDelete: Cascade
  )

  jobs GenerationJob[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status, createdAt])
  @@map("workflow_runs")
}

model GenerationJob {
  id                String              @id @default(uuid()) @db.Uuid
  workflowRunId     String?             @db.Uuid
  panelId           String              @db.Uuid
  outputAssetId     String?             @db.Uuid
  provider          String              @db.VarChar(100)
  modelName         String              @db.VarChar(150)
  prompt            String              @db.Text
  input             Json                @default("{}")
  status            GenerationJobStatus @default(PENDING)
  attemptNumber     Int                 @default(0)
  maxAttempts       Int                 @default(3)
  estimatedCost     Decimal?            @db.Decimal(12, 6)
  actualCost        Decimal?            @db.Decimal(12, 6)
  providerRequestId String?             @db.VarChar(255)
  errorMessage      String?             @db.Text

  workflowRun WorkflowRun? @relation(
    fields: [workflowRunId],
    references: [id],
    onDelete: SetNull
  )

  panel Panel @relation(
    fields: [panelId],
    references: [id],
    onDelete: Cascade
  )

  outputAsset Asset? @relation(
    "JobOutput",
    fields: [outputAssetId],
    references: [id],
    onDelete: SetNull
  )

  createdAt   DateTime @default(now())
  completedAt DateTime?

  @@index([status, createdAt])
  @@index([panelId])
  @@map("generation_jobs")
}
```

### 6.4. Giải thích các quyết định database

**Story và Comic tách biệt:** Một câu chuyện có thể được chuyển thể
thành nhiều comic, ví dụ bản 4 panels, 6 panels hoặc một bản dài hơn.

**ComicVersion:** Khi chỉnh sửa storyboard, có thể tạo version mới thay
vì ghi đè phiên bản cũ.

**Character tái sử dụng:** `storyId` nullable cho phép nhân vật được tạo
độc lập và dùng lại. Nếu sau này cần phạm vi tái sử dụng rõ ràng, bổ
sung quan hệ Character--Comic.

**GenerationJob:** Một panel có thể được generate nhiều lần. Mỗi lần cần
lưu prompt, provider, model, chi phí, trạng thái và output riêng.

**Asset:** Database chỉ lưu storage key và metadata, không chứa file ảnh
binary.

**Cần cải thiện trước production:** - Bổ sung cơ chế bảo đảm mỗi panel
chỉ có một asset được chọn tại một thời điểm. - Bổ sung generation
provider/model metadata đầy đủ. - Xem xét lưu prompt version và model
parameters. - Cân nhắc soft-delete/audit log. - Xem xét tách asset
selection thành bảng/quan hệ rõ ràng nếu cần lịch sử duyệt ảnh. - Bổ
sung unique/index/constraint phù hợp với truy vấn thực tế. - Xác minh
schema bằng Prisma validate, generate và migration trên database sạch.

### 6.5. Prisma 7 configuration

File `apps/api/prisma.config.ts`:

``` typescript
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations"
  },
  datasource: {
    url: env("DATABASE_URL")
  }
});
```

Prisma Service được đề xuất:

`apps/api/src/database/prisma.service.ts`

``` typescript
import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit
} from "@nestjs/common";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }

    const adapter = new PrismaPg({
      connectionString
    });

    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

`apps/api/src/database/prisma.module.ts`:

``` typescript
import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService]
})
export class PrismaModule {}
```

Các lệnh:

``` powershell
pnpm --filter @storycanvas/api prisma migrate dev --name init
pnpm --filter @storycanvas/api prisma generate
pnpm --filter @storycanvas/api prisma studio
```

> Cần kiểm tra chính xác generated client import path và ESM
> configuration theo phiên bản Prisma 7 được cài thực tế. Không nên sao
> chép cấu hình một cách máy móc nếu generator output hoặc module
> resolution khác.

------------------------------------------------------------------------

## 7. Queue & Workflow Foundation

### 7.1. Vì sao dùng queue?

Không gọi LLM/image API trực tiếp trong HTTP Controller. Những tác vụ
generation có thể mất nhiều thời gian, lỗi mạng hoặc cần retry.

Controller chỉ: 1. Nhận request. 2. Gọi service tạo dữ liệu nghiệp vụ.
3. Tạo workflow. 4. Enqueue job. 5. Trả HTTP 202 cùng workflow ID.

Worker xử lý tác vụ nền.

### 7.2. Flow

``` mermaid
sequenceDiagram
    participant FE as Next.js
    participant API as NestJS
    participant DB as PostgreSQL
    participant R as Redis/BullMQ
    participant W as Worker

    FE->>API: POST /comics
    API->>DB: Create Comic
    API->>DB: Create WorkflowRun
    API->>R: Add generation job
    API-->>FE: 202 Accepted + workflowId

    W->>R: Consume job
    W->>DB: Update workflow status
    W->>R: Complete job
    FE->>API: GET /workflows/:id
    API->>DB: Read status
    API-->>FE: Workflow status
```

### 7.3. Cài package

``` powershell
pnpm --filter @storycanvas/api add @nestjs/bullmq bullmq
```

### 7.4. Queue module

``` typescript
import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? "localhost",
        port: Number(process.env.REDIS_PORT ?? 6379)
      }
    }),

    BullModule.registerQueue({
      name: "comic-generation"
    })
  ],
  exports: [BullModule]
})
export class QueueModule {}
```

### 7.5. Queue service

``` typescript
import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";

@Injectable()
export class ComicQueueService {
  constructor(
    @InjectQueue("comic-generation")
    private readonly queue: Queue
  ) {}

  async enqueue(comicId: string, workflowId: string) {
    return this.queue.add(
      "create-comic",
      {
        comicId,
        workflowId
      },
      {
        jobId: `comic-${comicId}-${workflowId}`,
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000
        },
        removeOnComplete: {
          age: 86400
        },
        removeOnFail: {
          age: 604800
        }
      }
    );
  }
}
```

### 7.6. Reliability requirement

Trong production: - Worker phải idempotent. - Database là nguồn trạng
thái nghiệp vụ chính. - Redis job state không thay thế WorkflowRun. -
Cần xử lý tình huống database commit thành công nhưng enqueue Redis thất
bại. - Có thể dùng transactional outbox khi hệ thống cần độ tin cậy cao
hơn. - Không retry toàn bộ comic nếu chỉ một panel thất bại. - Retry
phải có giới hạn và backoff. - Cần log workflow ID, job ID và provider
request ID.

------------------------------------------------------------------------

## 8. Implementation guide --- Windows 11 / PowerShell

### Phase 0 --- Kiểm tra môi trường

Chạy:

``` powershell
node -v
npm -v
pnpm -v
docker --version
docker compose version
git --version
```

Baseline đề xuất: - Node.js 24.x. - pnpm 10.x. - Docker Desktop đang
chạy. - Git đã cài.

Nếu chưa có pnpm:

``` powershell
npm install -g pnpm@10
```

### Phase 1 --- Khởi tạo repository

Đường dẫn dự kiến:

``` text
D:\document\projects\start-up\StoryCanvas
```

PowerShell:

``` powershell
New-Item -ItemType Directory -Force "D:\document\projects\start-up\StoryCanvas"
Set-Location "D:\document\projects\start-up\StoryCanvas"
git init
```

Tạo thư mục:

``` powershell
$directories = @(
    "apps",
    "packages",
    "infrastructure/docker",
    "infrastructure/scripts",
    "docs/ADR"
)

foreach ($directory in $directories) {
    New-Item -ItemType Directory -Force $directory
}
```

### Phase 1.2 --- Workspace configuration

`pnpm-workspace.yaml`:

``` yaml
packages:
  - "apps/*"
  - "packages/*"
```

Root `package.json` ban đầu:

``` json
{
  "name": "storycanvas",
  "private": true,
  "packageManager": "pnpm@10",
  "engines": {
    "node": ">=22.12"
  },
  "scripts": {
    "dev:web": "pnpm --filter @storycanvas/web dev",
    "dev:api": "pnpm --filter @storycanvas/api start:dev",
    "build:web": "pnpm --filter @storycanvas/web build",
    "build:api": "pnpm --filter @storycanvas/api build",
    "db:generate": "pnpm --filter @storycanvas/api prisma generate",
    "db:migrate": "pnpm --filter @storycanvas/api prisma migrate dev",
    "db:studio": "pnpm --filter @storycanvas/api prisma studio",
    "infra:up": "docker compose up -d",
    "infra:down": "docker compose down",
    "infra:logs": "docker compose logs -f"
  }
}
```

`.npmrc`:

``` ini
engine-strict=true
```

`.nvmrc`:

``` text
24
```

### Phase 1.3 --- Khởi tạo frontend

``` powershell
pnpm create next-app@latest apps/web --typescript --eslint --tailwind --app --src-dir --import-alias "@/*" --use-pnpm
```

Đổi package name trong `apps/web/package.json` thành:

``` json
"name": "@storycanvas/web"
```

### Phase 1.4 --- Khởi tạo backend

``` powershell
Set-Location apps
pnpm dlx @nestjs/cli@12 new api --package-manager pnpm --skip-git
Set-Location ..
```

Đổi package name trong `apps/api/package.json` thành:

``` json
"name": "@storycanvas/api"
```

Kiểm tra major versions của NestJS dependencies do CLI cài đặt. Đảm bảo
chúng tương thích với nhau.

### Phase 1.5 --- Shared contracts

Tạo thư mục:

``` powershell
New-Item -ItemType Directory -Force "packages/contracts/src/story"
New-Item -ItemType Directory -Force "packages/contracts/src/comic"
New-Item -ItemType Directory -Force "packages/contracts/src/generation"
```

`packages/contracts/package.json`:

``` json
{
  "name": "@storycanvas/contracts",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts"
  },
  "dependencies": {
    "zod": "^4"
  }
}
```

`packages/contracts/src/index.ts`:

``` typescript
export * from "./comic/comic-status";
export * from "./comic/create-comic.dto";
```

Cài vào workspace apps:

``` powershell
pnpm --filter @storycanvas/web add @storycanvas/contracts@workspace:*
pnpm --filter @storycanvas/api add @storycanvas/contracts@workspace:*
```

Các file được export phải được tạo trước khi import/build.

### Phase 1.6 --- Cài dependencies

``` powershell
pnpm install
```

Backend packages:

``` powershell
pnpm --filter @storycanvas/api add @nestjs/config @nestjs/bullmq bullmq @nestjs/swagger class-validator class-transformer helmet zod
```

Prisma 7:

``` powershell
pnpm --filter @storycanvas/api add @prisma/client@7.10.0 @prisma/adapter-pg@7.10.0 pg dotenv
pnpm --filter @storycanvas/api add -D prisma@7.10.0 @types/pg
```

Image processing:

``` powershell
pnpm --filter @storycanvas/api add sharp
```

Testing dependencies bổ sung:

``` powershell
pnpm --filter @storycanvas/api add -D @types/supertest supertest
```

> Version Prisma 7.10.0 ở trên là version đã được nêu trong bản hướng
> dẫn trước, cần xác minh có tồn tại và tương thích khi cài. Nếu không,
> chọn một version Prisma 7 ổn định tương thích và dùng cùng version cho
> `prisma`, `@prisma/client`, `@prisma/adapter-pg`.

Prisma 7 dùng ESM và driver adapter. Cần thống nhất module system và
TypeScript config, tránh trộn CommonJS/ESM tùy tiện.

### Phase 1.7 --- Kiểm tra apps

Frontend:

``` powershell
pnpm --filter @storycanvas/web dev
```

Mặc định truy cập:

``` text
http://localhost:3000
```

Mở terminal khác, chạy backend:

``` powershell
pnpm --filter @storycanvas/api start:dev
```

Kiểm tra cổng mặc định của NestJS, sau đó cấu hình API sang port 4000.
Không dùng nhầm cổng frontend 3000 cho API.

------------------------------------------------------------------------

## 9. Sprint 1 task breakdown và dependency order

### 9.1. Dependency graph

``` mermaid
flowchart TD
    A["T1: Environment Setup"]
    B["T2: Monorepo"]
    C["T3: Docker Infrastructure"]
    D["T4: Prisma & Database"]
    E["T5: Shared Contracts"]
    F["T6: Backend Foundation"]
    G["T7: Workflow & Queue"]
    H["T8: Comic CRUD API"]
    I["T9: Next.js Foundation"]
    J["T10: API Integration"]
    K["T11: Integration Testing"]
    L["T12: Sprint Review"]

    A --> B
    B --> C
    B --> E
    C --> D
    D --> F
    E --> F
    F --> G
    F --> H
    E --> I
    H --> J
    I --> J
    G --> K
    J --> K
    K --> L
```

### 9.2. Task estimates

  ID       Task                       Priority     Estimate
  -------- -------------------------- ---------- ----------
  SC-001   Environment setup          P0                 2h
  SC-002   Monorepo initialization    P0                 3h
  SC-003   Docker infrastructure      P0                 2h
  SC-004   Prisma setup & migration   P0                 4h
  SC-005   Shared contracts           P0                 2h
  SC-006   NestJS foundation          P0                 3h
  SC-007   Queue foundation           P1                 3h
  SC-008   Story & Comic API          P0                 4h
  SC-009   Next.js foundation         P0                 3h
  SC-010   Frontend API integration   P1                 3h
  SC-011   Integration testing        P0                 4h
  SC-012   Documentation & review     P1                 2h

Tổng ước tính khoảng **35 giờ công tập trung**, chưa tính thời gian học
công nghệ mới hoặc xử lý lỗi môi trường.

### 9.3. Acceptance criteria

**SC-001 đến SC-003 --- Infrastructure** - \[ \] Node.js và pnpm đúng
phiên bản. - \[ \] Monorepo install thành công. - \[ \] Web và API chạy
độc lập. - \[ \] PostgreSQL healthy. - \[ \] Redis trả về PONG. - \[ \]
Docker volumes giữ dữ liệu sau restart.

**SC-004 đến SC-006 --- Database & Backend** - \[ \] Prisma generate
thành công. - \[ \] Migration được lưu trong Git. - \[ \] Database
connection thành công. - \[ \] API có global validation. - \[ \] API có
health endpoint. - \[ \] Swagger hoạt động. - \[ \] Shared contracts
import được từ hai app.

**SC-007 đến SC-008 --- Engine foundation** - \[ \] Queue nhận được
job. - \[ \] Worker xử lý được job test. - \[ \] Story có thể được tạo
và đọc. - \[ \] Comic có thể được tạo. - \[ \] Workflow có trạng thái. -
\[ \] Job lỗi có retry.

**SC-009 đến SC-012 --- Frontend & Testing** - \[ \] Dashboard có giao
diện ban đầu. - \[ \] Nhập được nội dung câu chuyện. - \[ \] Gọi được
API. - \[ \] Hiển thị được danh sách comic. - \[ \] Hiển thị được trạng
thái workflow. - \[ \] Có integration test cho luồng tạo comic.

### 9.4. Sprint 1 API contract

  Method   Endpoint                  Expected response
  -------- ------------------------- -------------------
  GET      `/api/v1/health`          Health status
  POST     `/api/v1/stories`         Created story
  GET      `/api/v1/stories`         Story list
  GET      `/api/v1/stories/:id`     Story detail
  POST     `/api/v1/comics`          202 + workflow ID
  GET      `/api/v1/comics`          Comic list
  GET      `/api/v1/comics/:id`      Comic detail
  GET      `/api/v1/workflows/:id`   Workflow status

Ví dụ request tạo comic:

``` json
{
  "storyId": "uuid",
  "artStyleId": "uuid",
  "targetPanelCount": 6
}
```

Ví dụ response:

``` json
{
  "comicId": "uuid",
  "workflowId": "uuid",
  "status": "QUEUED"
}
```

Luồng `POST /comics`: 1. Kiểm tra Story và ArtStyle. 2. Tạo Comic. 3.
Tạo WorkflowRun. 4. Commit transaction. 5. Enqueue job. 6. Trả HTTP 202.

Nếu enqueue thất bại, workflow phải được đánh dấu lỗi hoặc có cơ chế
phục hồi. Khi cần reliability cao, triển khai transactional outbox để
tránh tình huống DB commit thành công nhưng Redis không nhận job.

------------------------------------------------------------------------

## 10. Security, reliability và development standards

  Area             Standard
  ---------------- --------------------------------------------------------
  Environment      Không hardcode API keys
  Validation       Validate mọi API input
  Database         Không sửa migration đã chạy trên môi trường dùng chung
  AI               Lưu model, prompt version và request ID
  Queue            Retry có giới hạn, có idempotency
  Storage          Không lưu ảnh binary trong PostgreSQL
  API              Version prefix `/api/v1`
  Error handling   Structured error response
  Logging          Có workflow ID và job ID
  Git              Feature branches và pull-request-style reviews

### 10.1. Git branching

``` text
main
  |
  └── develop
       ├── feat/monorepo-setup
       ├── feat/database-foundation
       ├── feat/queue-foundation
       ├── feat/comic-api
       └── feat/dashboard
```

### 10.2. Commit convention

``` text
feat: add comic creation endpoint
fix: resolve prisma connection issue
refactor: extract comic workflow service
test: add comic creation integration tests
docs: update database specification
chore: configure docker compose
```

### 10.3. Nguyên tắc kiến trúc

-   Không gọi LLM trực tiếp trong Controller.
-   Frontend không phụ thuộc vào image provider cụ thể.
-   Image Generation Service không phụ thuộc trực tiếp vào SDK của một
    nhà cung cấp.
-   Không ghi đè hình ảnh đã được duyệt.
-   Không retry toàn bộ workflow khi chỉ một panel bị lỗi.
-   Không đưa API keys vào frontend bundle.
-   Provider integration cần nằm sau abstraction/interface để có thể
    thay đổi nhà cung cấp.
-   Prompt, model parameters, cost và output phải truy vết được.

------------------------------------------------------------------------

## 11. Sprint 1 Definition of Done

### Infrastructure

-   [ ] Docker PostgreSQL healthy.
-   [ ] Redis healthy.
-   [ ] Persistent volumes hoạt động.

### Monorepo

-   [ ] Next.js chạy được.
-   [ ] NestJS chạy được.
-   [ ] Shared contracts import được.

### Database

-   [ ] Prisma Client generate thành công.
-   [ ] Initial migration thành công.
-   [ ] Prisma Studio truy cập được.

### Backend

-   [ ] Health endpoint hoạt động.
-   [ ] Story CRUD hoạt động.
-   [ ] Comic creation hoạt động.
-   [ ] Workflow status truy vấn được.

### Queue

-   [ ] Job được enqueue.
-   [ ] Worker nhận job.
-   [ ] Retry hoạt động.

### Frontend

-   [ ] Dashboard hiển thị được.
-   [ ] Tạo story được.
-   [ ] Tạo comic được.
-   [ ] Hiển thị workflow status.

### Quality

-   [ ] Build không lỗi.
-   [ ] TypeScript không lỗi.
-   [ ] Integration tests pass.
-   [ ] README hướng dẫn setup.

------------------------------------------------------------------------

## 12. Roadmap sau Sprint 1

### Sprint 2 --- Story Adaptation Engine

Input story → LLM → structured comic script.

Phạm vi: - Story analysis. - Story adaptation. - Opening hook. -
Emotional structure. - Ending.

### Sprint 3 --- Storyboard Engine

Script → 4--6 panels.

Phạm vi: - Scene segmentation. - Character assignment. - Camera angle. -
Dialogue. - Panel descriptions.

### Sprint 4 --- Character & Image Generation Engine

Storyboard → images.

Phạm vi: - Character sheet generation. - Character references. - Prompt
builder. - Image provider abstraction. - Image regeneration.

### Sprint 5 --- Comic Rendering Engine

Images + dialogue → complete comic.

Phạm vi: - Panel layout. - Speech bubbles. - Vietnamese typography. -
Page composition. - PNG export.

### Giai đoạn tiếp theo --- Content Intelligence

Internet → story candidates → scoring → approval → Comic Generation
Engine.

------------------------------------------------------------------------

## 13. Những yêu cầu chất lượng quan trọng của sản phẩm

### 13.1. Character consistency

Không giả định một prompt dài sẽ giữ được nhân vật giống nhau trong mọi
panel.

Cần: - Character profile có cấu trúc. - Character reference sheet. -
Reference image support từ provider. - Prompt template có style lock. -
Bộ benchmark cố định để so sánh model/provider. - Cơ chế regenerate
riêng từng panel. - Human review trước khi duyệt asset.

### 13.2. Text rendering

Không nên yêu cầu image model tự viết lời thoại tiếng Việt vào ảnh vì
lỗi chữ và khó sửa.

Nên: 1. Generate artwork không có chữ. 2. Render speech bubbles,
narration và text bằng SVG/Sharp. 3. Cho phép sửa lời thoại mà không
phải generate lại artwork.

### 13.3. AI cost tracking

Mỗi generation cần ghi nhận: - Provider. - Model. - Prompt/version. -
Input parameters. - Provider request ID. - Estimated cost. - Actual cost
nếu provider cung cấp. - Retry count. - Output asset. - Thời gian xử lý.

Phải phân biệt chi phí tạo ảnh lần đầu và chi phí regenerate.

------------------------------------------------------------------------

## 14. Tài liệu tham khảo kỹ thuật

-   NestJS: https://docs.nestjs.com/
-   Next.js: https://nextjs.org/docs
-   pnpm workspaces: https://pnpm.io/workspaces
-   Prisma 7: https://www.prisma.io/docs/orm/v7
-   BullMQ: https://docs.bullmq.io/
-   PostgreSQL: https://www.postgresql.org/docs/
-   Docker Compose: https://docs.docker.com/compose/
-   Sharp: https://sharp.pixelplumbing.com/

Agents phải ưu tiên tài liệu chính thức tương ứng với phiên bản package
thực tế trong lockfile, thay vì dựa vào version hoặc API có thể đã thay
đổi.

------------------------------------------------------------------------

## 15. Các điểm cần agent xác minh trước khi code

Bản thiết kế này là baseline để triển khai, không phải bằng chứng rằng
mọi chi tiết đã được kiểm chứng bằng build thực tế. Trước khi code hoặc
sửa kiến trúc, agent cần:

1.  Kiểm tra Node.js, pnpm, Docker và Git thực tế trên máy.
2.  Xác minh version NestJS CLI và các package NestJS tương thích.
3.  Xác minh Prisma 7 version, ESM config, generator output và driver
    adapter.
4.  Chạy `prisma validate`, `prisma generate` và migration trên
    PostgreSQL sạch.
5.  Kiểm tra shared package có thể được Next.js và NestJS resolve/build.
6.  Chốt cách chạy worker: cùng process NestJS hay worker process riêng.
    Với MVP có thể bắt đầu cùng backend process, nhưng nên tách module
    rõ ràng để dễ tách process sau này.
7.  Xác minh health checks và persistence của Docker services.
8.  Bổ sung test cho transaction và trường hợp enqueue thất bại.
9.  Không triển khai image generation provider trước khi có interface và
    benchmark phù hợp.
10. Cập nhật tài liệu này khi có quyết định kiến trúc mới; không tự ý
    thay đổi các quyết định đã chốt mà không ghi lại rationale.

------------------------------------------------------------------------

## 16. Hướng dẫn ngắn cho AI agents

Khi đọc tài liệu này, hãy tuân theo các nguyên tắc:

-   Tên dự án là **StoryCanvas AI**.
-   Mục tiêu là tạo comic social từ câu chuyện, với quy trình hybrid.
-   Phong cách hình ảnh cần nhất quán giữa các panel.
-   Nguồn câu chuyện mục tiêu là Internet, nhưng MVP nên ưu tiên hoàn
    thiện Engine trước.
-   Repository là monorepo.
-   Module đầu tiên là Engine.
-   Image generation sử dụng API.
-   Ưu tiên Windows 11 và PowerShell trong hướng dẫn thao tác.
-   Không over-engineer MVP.
-   Không thêm infrastructure nếu chưa có use case.
-   Database lưu metadata; file ảnh lưu ở storage.
-   Dùng queue cho tác vụ nền.
-   Tách provider abstraction khỏi business logic.
-   Không tự động xuất bản comic chưa được người dùng duyệt.
-   Mọi thay đổi kiến trúc quan trọng cần có rationale/ADR.
-   Khi triển khai, làm theo dependency order và cập nhật acceptance
    checklist.

**Next immediate action:** Hoàn thành SC-001 và SC-002: kiểm tra môi
trường, tạo repository monorepo, khởi tạo Next.js và NestJS, sau đó xác
nhận cả hai ứng dụng chạy độc lập trước khi tiếp tục Docker và Prisma.
