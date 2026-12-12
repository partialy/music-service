#!/usr/bin/env bash
set -euo pipefail
: "${ACR_REGISTRY:?Missing ACR_REGISTRY}"
: "${ACR_NAMESPACE:?Missing ACR_NAMESPACE}"
: "${ACR_RPO_NAME:?Missing ACR_RPO_NAME}"
: "${ACR_USERNAME:?Missing ACR_USERNAME}"
: "${ACR_PASSWORD:?Missing ACR_PASSWORD}"
: "${TARGETS:?Missing selected targets}"
: "${SOURCE_SHA:?Missing source SHA}"
VERSION=${VERSION:-}
LATEST=${LATEST:-false}
REPO="$ACR_REGISTRY/$ACR_NAMESPACE/$ACR_RPO_NAME"
if ! [[ "$REPO" =~ ^[a-z0-9.-]+(:[0-9]+)?/[a-z0-9._-]+/[a-z0-9._-]+$ ]]; then
  echo "::error::Invalid ACR registry/namespace/repository"
  exit 1
fi

# Verify all images before contacting the registry.
read -r -a services <<< "$TARGETS"
for service in "${services[@]}"; do
  case "$service" in server|go|kg|wy|qq) ;; *) exit 1 ;; esac
  docker image inspect "music-service-ci:$service" >/dev/null
done

tags=()
tag_image() {
  docker tag "music-service-ci:$1" "$REPO:$2"
  tags+=("$REPO:$2")
}
# Publish source/version tags first, then rolling latest.
for service in "${services[@]}"; do
  tag_image "$service" "$service-sha-$SOURCE_SHA"
  if [ -n "$VERSION" ]; then tag_image "$service" "$service-$VERSION"; fi
done
if [ "$LATEST" = true ]; then
  for service in "${services[@]}"; do tag_image "$service" "$service-latest"; done
fi

trap 'docker logout "$ACR_REGISTRY" >/dev/null 2>&1 || true' EXIT
logged_in=false
for attempt in 1 2 3; do
  echo "ACR login (attempt $attempt/3)"
  if printf '%s' "$ACR_PASSWORD" | timeout 60 docker login "$ACR_REGISTRY" --username "$ACR_USERNAME" --password-stdin; then
    logged_in=true
    break
  fi
  sleep 5
done
if [ "$logged_in" != true ]; then
  echo "::error::ACR login failed after 3 attempts"
  exit 1
fi

for tag in "${tags[@]}"; do
  pushed=false
  for attempt in 1 2 3; do
    echo "Pushing $tag (attempt $attempt/3)"
    if timeout 300 docker push "$tag"; then
      pushed=true
      break
    fi
    sleep 5
  done
  if [ "$pushed" != true ]; then
    echo "::error::Failed to push $tag"
    exit 1
  fi
done
