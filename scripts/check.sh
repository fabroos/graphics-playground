#!/bin/sh
# Verificación completa: tests (unit + navegador), typecheck y build de producción.
set -e
cd "$(dirname "$0")/.."
pnpm -s test 2>&1 | grep -E "FAIL|Tests |Test Files" 
pnpm -s typecheck >/dev/null && echo "typecheck ok"
pnpm -s build >/tmp/pg-build.log 2>&1 && echo "build ok" || (tail -30 /tmp/pg-build.log; exit 1)
