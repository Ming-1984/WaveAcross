#!/bin/sh
set -eu
WA_DB_SECRET="$(cat /run/secrets/database)"
export WA_DB_SECRET
psql -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
\getenv app_password WA_DB_SECRET
CREATE ROLE odoo LOGIN CREATEDB NOSUPERUSER NOCREATEROLE PASSWORD :'app_password';
SQL
unset WA_DB_SECRET
