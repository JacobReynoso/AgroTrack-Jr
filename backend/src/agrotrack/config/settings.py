"""Configuración leída de las variables de entorno de cada función Lambda."""
import os


def _list(name):
    return [v.strip() for v in os.environ.get(name, "").split(",") if v.strip()]


DEVICES_TABLE = os.environ.get("DEVICES_TABLE", "agrotrack-devices")
SHIPMENTS_TABLE = os.environ.get("SHIPMENTS_TABLE", "agrotrack-shipments")
TELEMETRY_TABLE = os.environ.get("TELEMETRY_TABLE", "agrotrack-telemetry")
ALERTS_TABLE = os.environ.get("ALERTS_TABLE", "agrotrack-alerts")
RECEIPTS_BUCKET = os.environ.get("RECEIPTS_BUCKET", "")
REGION = os.environ.get("AWS_REGION", "us-east-2")
ALLOWED_ORIGINS = _list("ALLOWED_ORIGINS")
DEFAULT_GROUP = os.environ.get("DEFAULT_GROUP", "OPERADOR")
RECEIPT_URL_SECONDS = int(os.environ.get("RECEIPT_URL_SECONDS", "300"))
