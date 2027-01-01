#!/bin/bash
# Puts the volktermctl of the newest VolkTerm for Linux into $1 and names it in $GITHUB_ENV. Only the newest release is kept.
set -euo pipefail
releases=https://github.com/volkoffio/volkterm/releases
mkdir -p "$1"
latest=$(curl -fsSL -o /dev/null -w '%{url_effective}' "$releases/latest")
tag=${latest##*/}
name="VolkTerm-${tag#v}-linux-x86_64.tar.gz"
curl -fsSL --retry 3 -o "$1/$name" "$releases/download/$tag/$name"
curl -fsSL --retry 3 -o "$1/sums" "$releases/download/$tag/SHA256SUMS-windows-linux.txt"
(cd "$1" && grep -F " $name" sums | sha256sum -c -)
tar -xzf "$1/$name" -C "$1"
tool=$(find "$1" -name volktermctl -type f | head -1)
echo "VOLKTERMCTL=$tool" >> "${GITHUB_ENV:-/dev/stdout}"
