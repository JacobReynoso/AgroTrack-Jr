"""Reglas de las lecturas del dispositivo IoT y de las alertas por rango."""
from datetime import datetime, timezone

NUM_FIELDS = {
    "latitude": (-90, 90),
    "longitude": (-180, 180),
    "temperature_c": (-40, 85),
    "humidity_pct": (0, 100),
    "speed_kmh": (0, 200),
}
MAX_BATCH = 100


def parse_ts(value):
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError("timestamp sin zona horaria")
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def validate_reading(r):
    """Valida una lectura y normaliza su timestamp a UTC."""
    errors = []
    for f in ("device_id", "shipment_id", "timestamp"):
        if not isinstance(r.get(f), str) or not r[f].strip():
            errors.append(f"{f} es obligatorio")
    for f, (lo, hi) in NUM_FIELDS.items():
        v = r.get(f)
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            errors.append(f"{f} debe ser numérico")
        elif not lo <= v <= hi:
            errors.append(f"{f} fuera de rango ({lo} a {hi})")
    if "gps_valid" in r and not isinstance(r["gps_valid"], bool):
        errors.append("gps_valid debe ser booleano")
    if not errors:
        try:
            r["timestamp"] = parse_ts(r["timestamp"])
        except ValueError:
            errors.append("timestamp debe estar en formato ISO 8601 con zona horaria")
    return errors


def alert_kind(family, value, low, high):
    """Tipo de alerta si el valor sale del rango (ej. TEMP_ALTA) o None si está dentro."""
    if value < low:
        return f"{family}_BAJA"
    if value > high:
        return f"{family}_ALTA"
    return None
