# gotrip — Next.js standalone multi-stage build
# 최종 이미지는 node:20-alpine + standalone 번들 + prisma CLI(migration 용) + Prisma 엔진만.

# ---------- deps ----------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --prefer-offline --no-audit --no-fund

# ---------- builder ----------
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 빌드 시에는 로컬 placeholder ENV 사용. 실제 값은 런타임에 주입되어 재확인됨.
ENV DATABASE_URL="mysql://build:build@localhost:3306/build"
ENV AUTH_SECRET="build-time-placeholder-secret-at-least-16-chars"
ENV NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=""
ENV NEXT_TELEMETRY_DISABLED=1

RUN npx prisma generate
RUN npm run build
# 빌드 끝나면 dev deps 제거 → node_modules 가 production-only 로 줄어듦.
# init container 의 prisma CLI 가 c12 / effect 등 transitive 까지 필요해서
# Next standalone subset 만으로 부족 — prune 결과를 runner 가 통째로 가져감.
RUN npm prune --omit=dev

# ---------- runner ----------
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

# standalone 번들 (server.js + 필요한 의존성만)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Prisma: schema + 마이그레이션은 init container에서 쓸 수 있게 포함.
# 런타임에는 사용하지 않지만 이미지 하나로 init·app 둘 다 돌릴 수 있게.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts

# Production node_modules 통째 — Next standalone 위에 덮음.
# standalone 은 앱이 import 한 모듈 subset 만 가지므로 prisma CLI 와 그 transitive
# (c12 / effect / @standard-schema/spec 등) 누락 → init container ENOENT.
# builder 끝의 npm prune --omit=dev 결과라 prod-only 라 이미지 비대화 최소.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules

# generated client는 빌드 산출물에 포함되지만 명시적으로도 복사 (런타임 안전성)
COPY --from=builder --chown=nextjs:nodejs /app/lib/generated ./lib/generated

USER nextjs
EXPOSE 3000

CMD ["node", "server.js"]
