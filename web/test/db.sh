#!/usr/bin/env sh
# Runs the permission tests with the local Supabase keys.
set -e
cd "$(dirname "$0")/.."
eval "$(cd .. && npx supabase status -o env 2>/dev/null)"
SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
  npx vitest run test/db.test.ts
