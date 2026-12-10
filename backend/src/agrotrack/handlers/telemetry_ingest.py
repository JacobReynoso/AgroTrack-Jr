"""Lambda agrotrack-ingest-telemetry: recibe las lecturas del dispositivo (POST /telemetry).

Guarda cada lectura y abre o cierra alertas cuando la temperatura o la humedad salen del rango del envío.
"""
from datetime import datetime, timezone
from decimal import Decimal

from agrotrack.domain import telemetry as rules
from agrotrack.infrastructure import dynamodb as db
from agrotrack.infrastructure.http import HttpError, handle, parse_body


def check_alert(ship, reading, family, value, low, high):
    """Abre una alerta si el valor sale del rango y la cierra cuando regresa."""
    open_alerts = db.open_alerts(ship["shipment_id"], family)
    kind = rules.alert_kind(family, value, low, high)
    if kind:
        if open_alerts:
            return None
        db.insert_alert({
            "shipment_id": ship["shipment_id"],
            "alert_id": f"{reading['timestamp']}#{kind}",
            "family": family,
            "type": kind,
            "status": "ABIERTA",
            "value": Decimal(str(value)),
            "limit_min": low,
            "limit_max": high,
            "device_id": reading["device_id"],
            "created_at": reading["timestamp"],
        })
        return kind
    for a in open_alerts:
        db.close_alert(a, reading["timestamp"])
    return None


def store(r, received_at):
    errors = rules.validate_reading(r)
    if errors:
        return 400, {"error": "Lectura inválida", "details": errors}
    device = db.get_device(r["device_id"])
    if not device:
        return 404, {"error": f"Dispositivo {r['device_id']} no registrado"}
    ship = db.get_shipment(r["shipment_id"])
    if not ship:
        return 404, {"error": f"Envío {r['shipment_id']} no existe"}
    if ship.get("device_id") != r["device_id"]:
        return 409, {"error": "El dispositivo no está asignado a este envío"}

    item = {
        "shipment_id": r["shipment_id"],
        "ts": r["timestamp"],
        "device_id": r["device_id"],
        "gps_valid": r.get("gps_valid", True),
        "received_at": received_at,
        **{f: Decimal(str(r[f])) for f in rules.NUM_FIELDS},
    }
    if not db.insert_reading(item):
        return 409, {"error": "Lectura duplicada", "timestamp": r["timestamp"]}
    if r["timestamp"] > device.get("last_seen", ""):
        db.touch_device(r["device_id"], r["timestamp"])
    alerts = []
    for fam, val, lo, hi in (
        ("TEMP", r["temperature_c"], ship["temp_min"], ship["temp_max"]),
        ("HUM", r["humidity_pct"], ship["hum_min"], ship["hum_max"]),
    ):
        kind = check_alert(ship, r, fam, val, lo, hi)
        if kind:
            alerts.append(kind)
    return 201, {"stored": r["timestamp"], "alerts": alerts}


def router(event):
    if not event.get("body"):
        raise HttpError(400, "El cuerpo debe ser JSON válido")
    data = parse_body(event, allow_list=True)
    received_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if isinstance(data, dict):
        return store(data, received_at)
    if not 0 < len(data) <= rules.MAX_BATCH:
        raise HttpError(400, f"Se espera un objeto o una lista de 1 a {rules.MAX_BATCH} lecturas")
    if not all(isinstance(r, dict) for r in data):
        raise HttpError(400, "Cada lectura debe ser un objeto JSON")
    data.sort(key=lambda r: str(r.get("timestamp", "")))
    results = [dict(zip(("status", "result"), store(r, received_at))) for r in data]
    ok = sum(1 for x in results if x["status"] == 201)
    return (207 if ok < len(results) else 201), {"stored": ok, "total": len(results), "results": results}


def lambda_handler(event, context):
    return handle(event, router)
