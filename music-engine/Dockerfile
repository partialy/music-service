FROM golang:1.25.5-bookworm AS build
WORKDIR /src
COPY upstream-sources/go/ /archives/go/
COPY upstream-sources/SHA256SUMS /archives/SHA256SUMS
RUN cd /archives && grep "  go/" SHA256SUMS | sha256sum -c -
RUN mkdir -p /proxy/github.com/guohuiyuan/music-lib/@v /proxy/golang.org/x/text/@v && \
    for ext in zip mod info; do \
      cp /archives/go/music-lib-v1.1.3-0.20261126105644-7c384c2e7e2d.$ext /proxy/github.com/guohuiyuan/music-lib/@v/v1.1.3-0.20261126105644-7c384c2e7e2d.$ext; \
      cp /archives/go/x-text-v0.39.0.$ext /proxy/golang.org/x/text/@v/v0.39.0.$ext; \
    done
ENV GOPROXY=file:///proxy GOSUMDB=off GOTOOLCHAIN=local
COPY music-engine/go.mod music-engine/go.sum ./
RUN go mod download && go mod verify
COPY music-engine/ ./
RUN bash prepare-upstream.sh
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/music-go .
FROM debian:bookworm-slim
# Reuse trusted system CA certificates from the Go builder; no apt bootstrap required.
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build /out/music-go /usr/local/bin/music-go
COPY music-engine/LICENSE.upstream /usr/share/doc/music-go/LICENSE.upstream
ENV MUSIC_GO_HOST=0.0.0.0 MUSIC_GO_PORT=3201
USER 65532:65532
EXPOSE 3201
ENTRYPOINT ["music-go"]
