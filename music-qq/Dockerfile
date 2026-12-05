FROM python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.11.24 /uv /uvx /bin/
WORKDIR /app
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_COMPILE_BYTECODE=1
COPY upstream-sources/qq/ /archives/qq/
COPY upstream-sources/SHA256SUMS /archives/SHA256SUMS
RUN cd /archives && grep "  qq/" SHA256SUMS | sha256sum -c -
RUN tar -xzf /archives/qq/QQMusicApi-0.9.0-local.tar.gz -C /app
# Apply our Web/API fixes to the build copy only; preserve the original archive.
RUN apt-get update && apt-get install -y --no-install-recommends patch && rm -rf /var/lib/apt/lists/*
COPY music-qq/patches/ /patches/
RUN for p in /patches/*.patch; do patch --batch --forward --fuzz=0 -p1 < "$p" || exit 1; done
RUN uv sync --group web --no-dev --locked

FROM python:3.12-slim
WORKDIR /app
RUN groupadd --system qq && useradd --system --gid qq --create-home qq
COPY --from=build --chown=qq:qq /app /app
RUN mkdir -p /app/web/data && chown qq:qq /app/web/data
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 QQMUSIC_SERVER_HOST=0.0.0.0 QQMUSIC_SERVER_PORT=3205 QQMUSIC_CREDENTIAL_ENABLED=false QQMUSIC_LOGGING_LEVEL=WARNING
USER qq
EXPOSE 3205
CMD ["python", "web/run.py"]
