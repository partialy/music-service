#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
go mod vendor

vendor_parent="$PWD/vendor/github.com/guohuiyuan"
if command -v cygpath >/dev/null 2>&1; then
  vendor_parent="$(cygpath -m "$vendor_parent")"
fi
GIT_CEILING_DIRECTORIES="$vendor_parent" git -C "$vendor_parent/music-lib" apply "$PWD"/patches/*.patch
