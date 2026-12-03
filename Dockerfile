# syntax=docker/dockerfile:1

# The full Debian image includes python3/make/g++/git, which better-sqlite3 needs.
FROM node:24-bookworm AS build-base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.11.1 --activate
WORKDIR /app

FROM build-base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/core/package.json ./packages/core/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
ENV NODE_OPTIONS=--max-old-space-size=768
RUN pnpm --filter @inchkit/web build

FROM node:24-bookworm-slim AS runner
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV DATABASE_PATH=/app/data/inchkit.db
ENV NODE_OPTIONS=--max-old-space-size=384
RUN corepack enable && corepack prepare pnpm@10.11.1 --activate
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/core/node_modules ./packages/core/node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=builder /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/tsconfig.base.json ./
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/web ./apps/web

RUN mkdir -p /app/data
EXPOSE 3000

CMD ["pnpm", "--filter", "@inchkit/web", "start"]
