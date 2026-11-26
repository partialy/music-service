FROM node:22-bookworm AS build
WORKDIR /app
COPY server/package*.json ./server/
COPY admin/package*.json ./admin/
RUN npm ci --prefix server && npm ci --prefix admin
COPY server ./server
COPY admin ./admin
RUN npm run build --prefix server && npm run build --prefix admin && npm prune --omit=dev --prefix server

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3200 DATA_DIR=/app/data
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/server/nacos-sdk ./server/nacos-sdk
COPY --from=build /app/server/nacos-config.json ./server/nacos-config.json
COPY --from=build /app/server/migrations ./server/migrations
COPY --from=build /app/server/api-docs ./server/api-docs
COPY --from=build /app/admin/dist ./admin/dist
RUN mkdir -p /app/data && ln -s /app/data /app/server/data && chown node:node /app/data
USER node
VOLUME ["/app/data"]
EXPOSE 3200
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/v1/health').then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))"
CMD ["node", "server/dist/index.js"]
