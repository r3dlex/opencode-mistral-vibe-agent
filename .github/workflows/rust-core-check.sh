#!/bin/sh
set -eu

repo_root=$(CDPATH= cd "$(dirname "$0")/../.." && pwd)
cd "$repo_root"

cargo_version=$(cargo --version)
case "$cargo_version" in
  "cargo 1.101.0" | "cargo 1.101.0 "*)
    ;;
  *)
    echo "rust-core-check: cargo 1.101.0 required, found: $cargo_version" >&2
    exit 1
    ;;
esac

cargo fmt --check --manifest-path rust/core/Cargo.toml
cargo clippy --locked --manifest-path rust/core/Cargo.toml -- -D warnings
cargo test --locked --manifest-path rust/core/Cargo.toml
