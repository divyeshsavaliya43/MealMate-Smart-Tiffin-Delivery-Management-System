# ─────────────────────────────────────────────
# Backend Dockerfile – Django (Python 3.12)
# Multi-stage aware, dev-friendly single stage
# ─────────────────────────────────────────────

FROM python:3.12-slim

# Prevent .pyc files and enable stdout/stderr logging
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Install system dependencies needed by psycopg2 & Pillow
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies first (better layer caching)
COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy project source
COPY . .

# Create directories for static & media files
RUN mkdir -p /app/staticfiles /app/media

# Expose Django dev server port
EXPOSE 8000
