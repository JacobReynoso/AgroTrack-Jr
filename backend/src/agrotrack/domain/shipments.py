"""Reglas de negocio de los envíos (sin acceso a AWS)."""
import re
from datetime import datetime, timezone
from decimal import Decimal

STATUSES = {"EN_TRANSITO", "ENTREGADO", "CANCELADO", "EN_REVISION"}
FINAL_STATUSES = {"ENTREGADO", "CANCELADO"}
ID_RE = re.compile(r"^[A-Z0-9][A-Z0-9-]{2,29}$")
TEXT_FIELDS = ("product", "origin", "destination", "device_id")
LIMITS = ("temp_min", "temp_max", "hum_min", "hum_max")


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def check_limits(body, current=None):
    """Valida los rangos de tolerancia de temperatura y humedad."""
    errors, values = [], {}
    for f in LIMITS:
        v = body.get(f, (current or {}).get(f))
        if isinstance(v, bool) or not isinstance(v, (int, float, Decimal)):
            errors.append(f"{f} debe ser numérico")
        else:
            values[f] = Decimal(str(v))
    if not errors:
        if values["temp_min"] >= values["temp_max"]:
            errors.append("temp_min debe ser menor que temp_max")
        if not (0 <= values["hum_min"] < values["hum_max"] <= 100):
            errors.append("La humedad debe cumplir 0 <= hum_min < hum_max <= 100")
        if not (-40 <= values["temp_min"] and values["temp_max"] <= 85):
            errors.append("La temperatura debe estar entre -40 y 85 °C")
    return errors, values


def _texts(body, current=None):
    errors, values = [], {}
    for f in TEXT_FIELDS:
        v = body.get(f, (current or {}).get(f))
        if not isinstance(v, str) or not v.strip():
            errors.append(f"{f} es obligatorio")
        else:
            values[f] = v.strip()
    return errors, values


def _observations(body, current=None):
    return str(body.get("observations", (current or {}).get("observations", ""))).strip()[:500]


def build_new(body, user_email):
    """Valida un envío nuevo y devuelve (errores, registro)."""
    sid = str(body.get("shipment_id", "")).strip().upper()
    errors = [] if ID_RE.match(sid) else ["shipment_id debe tener 3 a 30 caracteres (A-Z, 0-9 y guiones)"]
    text_errors, texts = _texts(body)
    limit_errors, limits = check_limits(body)
    errors += text_errors + limit_errors
    stamp = now()
    item = {
        "shipment_id": sid,
        **texts,
        **limits,
        "status": "EN_TRANSITO",
        "observations": _observations(body),
        "created_by": user_email,
        "receipt_status": "PENDIENTE",
        "created_at": stamp,
        "updated_at": stamp,
    }
    return errors, item


def build_update(body, current):
    """Edición completa de los datos del envío (solo ADMIN). No cambia el estado."""
    if current["status"] in FINAL_STATUSES:
        return [f"No se puede editar un envío {current['status'].lower()}"], {}
    text_errors, texts = _texts(body, current)
    limit_errors, limits = check_limits(body, current)
    return text_errors + limit_errors, {**texts, **limits, "observations": _observations(body, current), "updated_at": now()}


def build_status_change(body, current):
    """Cambio de estado, rangos y observaciones durante el viaje."""
    status = body.get("status", current["status"])
    if status not in STATUSES:
        return [f"Estado inválido. Valores permitidos: {', '.join(sorted(STATUSES))}"], {}
    errors, limits = check_limits(body, current)
    return errors, {"status": status, **limits, "observations": _observations(body, current), "updated_at": now()}


def delete_error(current):
    """Un envío en tránsito no se elimina: primero debe cancelarse o entregarse."""
    if current["status"] == "EN_TRANSITO":
        return "No se puede eliminar un envío en tránsito; cámbialo a Cancelado o Entregado primero"
    return None
