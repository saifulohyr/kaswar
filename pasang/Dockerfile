FROM node:24-slim AS bahan
WORKDIR /kaswar
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY apps/situs/package.json apps/situs/
COPY packages/inti/package.json packages/inti/
RUN npm ci --no-audit --no-fund
COPY . .
ARG VITE_WA_BANTUAN
RUN ASTRO_TELEMETRY_DISABLED=1 npm run build && npm prune --omit=dev -w @kaswar/server --include-workspace-root=false --no-audit --no-fund

FROM node:24-slim AS aplikasi
WORKDIR /kaswar
ENV NODE_ENV=production DI_BELAKANG_PROXY=1 PORT=3000 TZ=Asia/Jakarta
COPY --from=bahan /kaswar/package.json ./
COPY --from=bahan /kaswar/node_modules node_modules
COPY --from=bahan /kaswar/packages packages
COPY --from=bahan /kaswar/apps/server apps/server
COPY --from=bahan /kaswar/apps/web/dist apps/web/dist
COPY --from=bahan /kaswar/apps/situs/dist apps/situs/dist
USER node
WORKDIR /kaswar/apps/server
CMD ["sh", "-c", "node src/pasang-db.ts && exec node src/mulai.ts"]

FROM postgres:17 AS cadangan
COPY --from=rclone/rclone:1 /usr/local/bin/rclone /usr/local/bin/rclone
COPY pasang/cadangan.sh /cadangan.sh
ENTRYPOINT ["bash", "/cadangan.sh"]
