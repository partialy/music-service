FROM node:22-bookworm-slim AS build
WORKDIR /app/upstream
COPY upstream-sources/kg/ /archives/kg/
COPY upstream-sources/SHA256SUMS /archives/SHA256SUMS
RUN cd /archives && grep "  kg/" SHA256SUMS | sha256sum -c -
RUN tar -xzf /archives/kg/KuGouMusicApi-786fe07514b99158d19b24f7f5cea11977a1db67.tar.gz --strip-components=1 -C /app/upstream
RUN corepack enable && corepack prepare pnpm@10.24.0 --activate && pnpm install --prod --frozen-lockfile --ignore-scripts
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3202
COPY --from=build --chown=node:node /app/upstream ./upstream
COPY --chown=node:node music-kg/bootstrap.cjs ./
USER node
EXPOSE 3202
CMD ["node","bootstrap.cjs"]