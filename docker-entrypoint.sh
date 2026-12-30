#!/bin/sh
# Container start: bring the schema up to date, then serve.
set -e

flask --app wsgi db upgrade

exec gunicorn wsgi:app \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers "${WEB_CONCURRENCY:-2}" \
  --threads "${GUNICORN_THREADS:-4}" \
  --timeout 60 \
  --access-logfile - \
  --error-logfile -
