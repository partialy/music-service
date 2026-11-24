FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app/upstream
RUN git init && git remote add origin https://github.com/MakcRe/KuGouMusicApi.git && git fetch --depth=1 origin 786fe07514b99158d19b24f7f5cea11977a1db67 && git checkout --detach FETCH_HEAD && test "$(git rev-parse HEAD)" = "786fe07514b99158d19b24f7f5cea11977a1db67" && rm -rf .git
RUN corepack enable && corepack prepare pnpm@10.24.0 --activate && pnpm install --prod --frozen-lockfile --ignore-scripts
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3202
COPY --from=build --chown=node:node /app/upstream ./upstream
COPY --chown=node:node bootstrap.cjs ./
USER node
EXPOSE 3202
CMD ["node","bootstrap.cjs"]
