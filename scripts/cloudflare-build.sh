#!/usr/bin/env bash
# Build one app inside Cloudflare Workers Builds: ./scripts/cloudflare-build.sh everything|muncher
# The Cloudflare build image has Node but no Rust, so install the toolchain pinned
# in rust-toolchain.toml first. Locally, an existing cargo is used as is.
set -euo pipefail
app="${1:?usage: cloudflare-build.sh everything|muncher}"
cd "$(dirname "$0")/.."
if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain none
  # shellcheck disable=SC1091
  . "$HOME/.cargo/env"
fi
rustup show active-toolchain || rustup toolchain install
npm ci
npm run build:wasm
npm run build -w "@omd/$app"
