# Production image for CSG-PM (Next.js 16 + Prisma 7 + Postgres).

FROM iteam-harbor.seeed.cn/csg-public/node:20-alpine AS base
ENV COREPACK_ENABLE_AUTO_PIN=0
RUN npm install -g pnpm@10.18.2
WORKDIR /app

# --- install dependencies (cached on lockfile) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm 12 treats unapproved lifecycle scripts as a hard error (ERR_PNPM_IGNORED_BUILDS).
RUN pnpm config set dangerouslyAllowAllBuilds true \
  && pnpm install --frozen-lockfile

# --- build the app ---
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# generate the Prisma client (output is gitignored) then build.
# a dummy DATABASE_URL satisfies imports; no DB is touched at build time.
RUN pnpm prisma generate \
  && DATABASE_URL="postgresql://build:build@localhost:5432/build" NEXT_TELEMETRY_DISABLED=1 pnpm build

# --- runtime ---
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# full app (incl. node_modules with the pnpm symlink farm intact, .next, prisma, generated client)
COPY --from=build /app ./
EXPOSE 3000
# apply migrations then start the server
CMD ["sh", "-c", "pnpm prisma migrate deploy && pnpm start"]
