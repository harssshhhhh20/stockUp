#!/bin/sh
set -eu

if [ -z "${DB_URL:-}" ]; then
    case "${DATABASE_URL:-}" in
        postgres://*@*|postgresql://*@*)
            export DB_URL="jdbc:postgresql://${DATABASE_URL##*@}"
            ;;
        *)
            echo 'Set DB_URL to a JDBC URL or provide a PostgreSQL DATABASE_URL.' >&2
            exit 1
            ;;
    esac
fi

exec java -jar /app/backend.jar
