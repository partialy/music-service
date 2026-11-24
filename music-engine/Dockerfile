FROM golang:1.25.5-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/music-go .
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /out/music-go /usr/local/bin/music-go
COPY LICENSE.upstream /usr/share/doc/music-go/LICENSE.upstream
ENV MUSIC_GO_HOST=0.0.0.0 MUSIC_GO_PORT=3201
USER 65532:65532
EXPOSE 3201
ENTRYPOINT ["music-go"]