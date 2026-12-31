#!/usr/bin/env bash
set -euo pipefail
# RoyalHost · Discord kinggamer.xyz
exec bash "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/royallhost-v2.sh" "$@"
