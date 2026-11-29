#!/usr/bin/env bash
# Aplica as migrações em um PostgreSQL DESCARTÁVEL (com stub do Supabase) e
# executa os testes de autorização. Usado pelo GitHub Actions (serviço
# postgres do runner). Conexão pelas variáveis padrão PGHOST/PGPORT/PGUSER.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB="${TT_TEST_DB:-teamtalk_test}"
psql -d postgres -v ON_ERROR_STOP=1 -q -c "drop database if exists $DB" -c "create database $DB"
psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$DIR/00_supabase_stub.sql"
for f in "$DIR"/../migrations/*.sql; do
  echo "→ aplicando $(basename "$f")"
  psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$f"
done
for t in "$DIR"/[1-9]*_tests.sql; do
  echo "→ testes $(basename "$t")"
  psql -d "$DB" -v ON_ERROR_STOP=1 -q -At -f "$t"
done
