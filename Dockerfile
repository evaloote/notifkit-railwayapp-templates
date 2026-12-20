# syntax=docker/dockerfile:1
FROM oven/bun:1.4.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
RUN bun run build

FROM oven/bun:1.4.5-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY --from=build /app/dist ./dist
COPY scripts ./scripts
COPY src/config.ts ./src/config.ts
USER bun
# Exec form so SIGTERM reaches bun and in-flight sends drain.
CMD ["bun", "dist/server.js"]
