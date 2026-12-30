# syntax=docker/dockerfile:1

# ---- 1. Build the storefront -------------------------------------------------
FROM node:24-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- 2. Python runtime -------------------------------------------------------
FROM python:3.13-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    APP_ENV=production \
    PORT=8000

WORKDIR /srv
COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY app ./app
COPY migrations ./migrations
COPY wsgi.py docker-entrypoint.sh ./
COPY --from=web /web/dist ./frontend/dist

# Run as an unprivileged user; uploads go to a directory it owns.
RUN useradd --create-home --uid 10001 centmira \
    && mkdir -p /srv/instance/uploads \
    && chown -R centmira:centmira /srv/instance \
    && chmod +x docker-entrypoint.sh
USER centmira

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8000')+'/api/v1/health',timeout=4)"

ENTRYPOINT ["./docker-entrypoint.sh"]
