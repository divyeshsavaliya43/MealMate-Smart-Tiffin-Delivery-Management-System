"""
Django Settings – Tiffin Management System
==========================================
All sensitive values are read from environment variables / .env file
via python-decouple. Never hard-code secrets here.
"""

import os
from datetime import timedelta
from pathlib import Path
from decouple import config, Csv
import dj_database_url  # type: ignore # noqa

# ─────────────────────────────────────────────
# Base Paths
# ─────────────────────────────────────────────
BASE_DIR = Path(__file__).resolve().parent.parent

# ─────────────────────────────────────────────
# Security
# ─────────────────────────────────────────────
SECRET_KEY = config("DJANGO_SECRET_KEY", default="unsafe-dev-secret-key-change-me")

DEBUG = config("DJANGO_DEBUG", default=True, cast=bool)

ALLOWED_HOSTS = config(
    "DJANGO_ALLOWED_HOSTS",
    default="localhost,127.0.0.1,backend",
    cast=Csv(),
)

# ─────────────────────────────────────────────
# Application Definition
# ─────────────────────────────────────────────
DJANGO_APPS = [
    "daphne",                          # ASGI server – must be first for HTTP+WS
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "corsheaders",
    "channels",
]

LOCAL_APPS = [
    "core",   # Custom User, Group, Room, CustomerProfile, Order, ChatMessage
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

# ─────────────────────────────────────────────
# Middleware
# ─────────────────────────────────────────────
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",   # Serve static files
    "corsheaders.middleware.CorsMiddleware",        # CORS – must be high up
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "tiffin_backend.urls"

# ─────────────────────────────────────────────
# Templates
# ─────────────────────────────────────────────
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# ─────────────────────────────────────────────
# ASGI / WSGI
# ─────────────────────────────────────────────
WSGI_APPLICATION = "tiffin_backend.wsgi.application"
ASGI_APPLICATION = "tiffin_backend.asgi.application"

# ─────────────────────────────────────────────
# Database – PostgreSQL via DATABASE_URL
# ─────────────────────────────────────────────
_db_host = config('POSTGRES_HOST', default='localhost')
_default_db_url = (
    f"postgresql://"
    f"{config('POSTGRES_USER', default='tiffin_user')}:"
    f"{config('POSTGRES_PASSWORD', default='tiffin_pass_2024')}@"
    f"{_db_host}:5432/"
    f"{config('POSTGRES_DB', default='tiffin_db')}"
)

DATABASES = {
    "default": dj_database_url.config(
        env="DATABASE_URL",
        default=_default_db_url,
        conn_max_age=600,
        conn_health_checks=True,
    )
}

# ─────────────────────────────────────────────
# Redis – Cache + Channel Layer
# ─────────────────────────────────────────────
_redis_url = config(
    "REDIS_URL",
    default=f"redis://:{config('REDIS_PASSWORD', default='redis_pass_2024')}@redis:6379/0",
)

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": _redis_url,
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "IGNORE_EXCEPTIONS": True,  # Graceful degradation if Redis is unavailable
        },
        "KEY_PREFIX": "tiffin",
        "TIMEOUT": 300,  # 5 minutes default cache TTL
    }
}

# Django Channels – Redis channel layer for WebSocket support
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [_redis_url],
            "capacity": 1500,
            "expiry": 10,
        },
    },
}

# ─────────────────────────────────────────────
# Session – stored in Redis for scalability
# ─────────────────────────────────────────────
SESSION_ENGINE = "django.contrib.sessions.backends.cache"
SESSION_CACHE_ALIAS = "default"

# ─────────────────────────────────────────────
# Password Validation
# ─────────────────────────────────────────────
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# ─────────────────────────────────────────────
# Internationalization
# ─────────────────────────────────────────────
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kolkata"       # IST – relevant for tiffin delivery schedules
USE_I18N = True
USE_TZ = True

# ─────────────────────────────────────────────
# Static & Media Files
# ─────────────────────────────────────────────
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = "whitenoise.storage.CompressedManifestStaticFilesStorage"

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# ─────────────────────────────────────────────
# Default Auto Field
# ─────────────────────────────────────────────
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ─────────────────────────────────────────────
# Custom User Model
# ─────────────────────────────────────────────
AUTH_USER_MODEL = "core.User"

# ─────────────────────────────────────────────
# Django REST Framework
# ─────────────────────────────────────────────
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",  # kept for admin panel
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
}

# ─────────────────────────────────────────────
# Simple JWT Configuration
# ─────────────────────────────────────────────
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME":  timedelta(hours=1),    # Access token valid for 1 hour
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),     # Refresh token valid for 7 days
    "ROTATE_REFRESH_TOKENS": True,                   # Issue new refresh on each use
    "BLACKLIST_AFTER_ROTATION": False,               # No blacklist app needed
    "AUTH_HEADER_TYPES": ("Bearer",),
    "AUTH_TOKEN_CLASSES": ("rest_framework_simplejwt.tokens.AccessToken",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# ─────────────────────────────────────────────
# CORS & CSRF – Allow Vite dev server and production origins
# ─────────────────────────────────────────────
_extra_cors = [
    o.strip() for o in config("CORS_ALLOWED_ORIGINS", default="").split(",") if o.strip()
]

CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
] + _extra_cors

CSRF_TRUSTED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
] + _extra_cors

# Also allow WebSocket connections from these origins
CORS_ALLOWED_ORIGIN_REGEXES = [
    r"^http://localhost:\d+$",
]

CORS_ALLOW_CREDENTIALS = True

# ─────────────────────────────────────────────
# Logging
# ─────────────────────────────────────────────
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "[{levelname}] {asctime} {module}: {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "django.db.backends": {
            "handlers": ["console"],
            "level": "WARNING",   # Set to DEBUG to see all SQL queries
            "propagate": False,
        },
    },
}

# ─────────────────────────────────────────────
# Email Configuration (Super Admin SMTP)
# ─────────────────────────────────────────────
EMAIL_BACKEND = config("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = config("EMAIL_HOST", default="smtp.gmail.com")
EMAIL_PORT = config("EMAIL_PORT", default=587, cast=int)
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=True, cast=bool)
EMAIL_HOST_USER = str(config("EMAIL_HOST_USER", default="support.mealmate.team@gmail.com")).strip()
EMAIL_HOST_PASSWORD = str(config("EMAIL_HOST_PASSWORD", default="ofucfrudpqejnacz")).strip()
DEFAULT_FROM_EMAIL = str(config("DEFAULT_FROM_EMAIL", default="MealMate Super Admin <support.mealmate.team@gmail.com>")).strip()
TARGET_ADMIN_EMAIL = str(config("TARGET_ADMIN_EMAIL", default="vijapurakasimhussain@gmail.com")).strip()


