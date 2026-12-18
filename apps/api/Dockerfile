# Production Dockerfile for @storycanvas/api (optimized for Render Free 512MB RAM)
# Build context: repository root (d:\projects\story-canvas)

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate

# --- Build stage ---
FROM base AS builder
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/prisma.config.ts

RUN pnpm install --frozen-lockfile --filter @storycanvas/api...

COPY apps/api apps/api
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" pnpm --filter @storycanvas/api exec prisma generate
RUN pnpm --filter @storycanvas/api build
RUN pnpm --filter @storycanvas/api deploy --prod --legacy /prod/api

# --- Runtime stage ---
FROM node:22-bookworm-slim AS runner
WORKDIR /app

# Install Vietnamese-capable fonts for Sharp SVG text rendering + OpenSSL for Prisma
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    fontconfig \
    fonts-noto-core \
    fonts-dejavu-core \
    && fc-cache -f \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=4000
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY --from=builder /prod/api/node_modules ./node_modules
COPY --from=builder /prod/api/package.json ./package.json
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/api/prisma ./prisma
COPY --from=builder /app/apps/api/assets/fonts /usr/local/share/fonts/pengu
RUN fc-cache -f

EXPOSE 4000
CMD ["node", "dist/main.js"]
