#!/usr/bin/env bash
# The checks of this project alone, which scripts/check.sh runs last, as its step
# "Checks of this project"; .github/checks.project.toml explains them.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# README.md and README.de.md say the same, at the same places.
node scripts/readmes.ts
