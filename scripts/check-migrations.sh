#!/usr/bin/env bash
# Barcha migratsiyalarni bo'sh Postgres bazasida tartib bilan ishga tushiradi, 0087 ni ikkinchi marta
# (qayta ishga tushirish xavfsizligi) va supabase/tests/*smoke*.sql tekshiruvlarini bajaradi.
# Foydalanish: PGHOST=... PGPORT=... PGUSER=postgres scripts/check-migrations.sh
# Jonli Supabase loyihasiga QARSHI ISHLATMANG — u bo'sh test bazasini yaratadi.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${CHECK_DB:-stomahub_migrations_check}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -d postgres -c "drop database if exists \"$DB\"" -c "create database \"$DB\""
"${PSQL[@]}" -d "$DB" -c "alter database \"$DB\" set search_path = public, extensions"
"${PSQL[@]}" -d "$DB" -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  "${PSQL[@]}" -d "$DB" -f "$f" >/dev/null
done
echo "→ 0087 qayta"
"${PSQL[@]}" -d "$DB" -f supabase/migrations/0087_commission_rules_blob_versions.sql >/dev/null
for f in supabase/tests/*smoke*.sql; do
  echo "→ $f"
  "${PSQL[@]}" -d "$DB" -f "$f"
done
echo "Migratsiyalar tekshiruvi o'tdi"
