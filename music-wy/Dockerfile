FROM node:22-bookworm-slim
WORKDIR /app
COPY upstream-sources/wy/ ./upstream-sources/wy/
COPY upstream-sources/SHA256SUMS ./upstream-sources/SHA256SUMS
RUN cd /app/upstream-sources && grep "  wy/" SHA256SUMS | sha256sum -c -
WORKDIR /app/music-wy
COPY music-wy/package.json music-wy/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY music-wy/bootstrap.cjs ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3203
USER node
EXPOSE 3203
CMD ["node","bootstrap.cjs"]