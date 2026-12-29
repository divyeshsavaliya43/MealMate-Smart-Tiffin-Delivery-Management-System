"""
core/apps.py
============
App configuration for the core app.
Signals are imported here so they register automatically on Django startup.
"""

from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name               = "core"
    verbose_name       = "Core"

    def ready(self):
        """Import signals to connect them when the app is ready."""
        import core.signals  # noqa: F401


