# syntax=docker/dockerfile:1

# ---------- Stage 1: build the React frontend ----------
FROM node:24-alpine AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- Stage 2: Python runtime serving API + built frontend ----------
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    FRONTEND_DIST=/app/frontend/dist

WORKDIR /app

RUN groupadd --system app && useradd --system --gid app --home-dir /app app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Backend code lives in /app (the backend root). The app looks for the built
# frontend at ../frontend/dist relative to it, i.e. /app/frontend/dist here.
COPY backend/ ./
COPY --from=frontend-build /build/frontend/dist ./frontend/dist

RUN chown -R app:app /app
USER app

EXPOSE 8000

# Apply database migrations on every boot, then start the server.
# ${PORT} is provided by most PaaS providers (Render, Railway, Fly, etc.).
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
