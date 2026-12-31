#!/bin/bash
# Puts the volktermctl of a released VolkTerm for Linux into $1 and names it in $GITHUB_ENV.
set -euo pipefail
version=1.5.42
sum=b4f501bd55b145a9f2ec6656b4675a2a8dcd6d82251ccfd77feb6032034fe8ee
file="$1/volkterm.tar.gz"
mkdir -p "$1"
curl -fsSL -o "$file" "https://github.com/volkoffio/volkterm/releases/download/v$version/VolkTerm-$version-linux-x86_64.tar.gz"
echo "$sum  $file" | sha256sum -c -
tar -xzf "$file" -C "$1"
tool=$(find "$1" -name volktermctl -type f | head -1)
"$tool" --version
echo "VOLKTERMCTL=$tool" >> "${GITHUB_ENV:-/dev/stdout}"
