#!/usr/bin/env bash
# Verificación completa: tests (unit + navegador), typecheck, build de producción y e2e de persistencia
# contra ese build. Falla si algo falla.
set -euo pipefail
cd "$(dirname "$0")/.."
if ! pnpm -s test >/tmp/pg-test.log 2>&1; then grep -E "FAIL|Tests |Assertion" /tmp/pg-test.log | head -20; echo "TESTS FALLARON"; exit 1; fi
grep -E "Tests " /tmp/pg-test.log
pnpm -s typecheck >/tmp/pg-tc.log 2>&1 || { tail -20 /tmp/pg-tc.log; echo "TYPECHECK FALLÓ"; exit 1; }
echo "typecheck ok"
pnpm -s build >/tmp/pg-build.log 2>&1 || { tail -30 /tmp/pg-build.log; echo "BUILD FALLÓ"; exit 1; }
echo "build ok"
node scripts/e2e.mjs >/tmp/pg-e2e.log 2>&1 || { cat /tmp/pg-e2e.log; echo "E2E FALLÓ"; exit 1; }
echo "e2e ok"
