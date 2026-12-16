#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password STOCKUP_DB_PASSWORD
CREATE ROLE stockup LOGIN PASSWORD :'app_password';
ALTER DATABASE stockup OWNER TO stockup;
SQL
