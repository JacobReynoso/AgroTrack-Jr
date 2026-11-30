"""AgroTrack - Lambda ingest_telemetry: recibe las lecturas del dispositivo (POST /telemetry)."""
import json
import os
from datetime import datetime, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key, Attr

ddb = boto3.resource("dynamodb")
T_DEVICES = ddb.Table(os.environ.get("DEVICES_TABLE", ""))
T_SHIPMENTS = ddb.Table(os.environ.get("SHIPMENTS_TABLE", ""))
T_TELEMETRY = ddb.Table(os.environ.get("TELEMETRY_TABLE", ""))
T_ALERTS = ddb.Table(os.environ.get("ALERTS_TABLE", ""))
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]

NUM_FIELDS = {
    "latitude": (-90, 90),
    "longitude": (-180, 180),
    "temperature_c": (-40, 85),
    "humidity_pct": (0, 100),
    "speed_kmh": (0, 200),
}
MAX_BATCH = 100


ORIGIN = {"value": ""}


def resp(code, body):
    headers = {"Content-Type": "application/json"}
    if ORIGIN["value"]:
        headers["Access-Control-Allow-Origin"] = ORIGIN["value"]
    return {
        "statusCode": code,
        "headers": headers,
        "body": json.dumps(body, ensure_ascii=False, default=lambda o: float(o) if isinstance(o, Decimal) else str(o)),
    }


def set_origin(event):
    """Devuelve el encabezado CORS solo para los orígenes permitidos."""
    origin = (event.get("headers") or {}).get("origin", "")
    ORIGIN["value"] = origin if origin in ALLOWED_ORIGINS else ""


def parse_ts(value):
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError("timestamp sin zona horaria")
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def validate(r):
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


def check_alert(ship, reading, family, value, low, high):
    """Abre una alerta si el valor sale del rango y la cierra cuando regresa."""
    open_alerts = T_ALERTS.query(
        KeyConditionExpression=Key("shipment_id").eq(ship["shipment_id"]),
        FilterExpression=Attr("family").eq(family) & Attr("status").eq("ABIERTA"),
    )["Items"]
    if value < low or value > high:
        if open_alerts:
            return None
        kind = f"{family}_{'BAJA' if value < low else 'ALTA'}"
        alert = {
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
        }
        T_ALERTS.put_item(Item=alert)
        return kind
    for a in open_alerts:
        T_ALERTS.update_item(
            Key={"shipment_id": a["shipment_id"], "alert_id": a["alert_id"]},
            UpdateExpression="SET #s = :c, closed_at = :t",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":c": "CERRADA", ":t": reading["timestamp"]},
        )
    return None


def store(r, received_at):
    errors = validate(r)
    if errors:
        return 400, {"error": "Lectura inválida", "details": errors}
    device = T_DEVICES.get_item(Key={"device_id": r["device_id"]}).get("Item")
    if not device:
        return 404, {"error": f"Dispositivo {r['device_id']} no registrado"}
    ship = T_SHIPMENTS.get_item(Key={"shipment_id": r["shipment_id"]}).get("Item")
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
    }
    for f in NUM_FIELDS:
        item[f] = Decimal(str(r[f]))
    try:
        T_TELEMETRY.put_item(Item=item, ConditionExpression="attribute_not_exists(ts)")
    except ddb.meta.client.exceptions.ConditionalCheckFailedException:
        return 409, {"error": "Lectura duplicada", "timestamp": r["timestamp"]}

    if r["timestamp"] > device.get("last_seen", ""):
        T_DEVICES.update_item(
            Key={"device_id": r["device_id"]},
            UpdateExpression="SET last_seen = :t",
            ExpressionAttributeValues={":t": r["timestamp"]},
        )
    alerts = []
    for fam, val, lo, hi in (
        ("TEMP", r["temperature_c"], ship["temp_min"], ship["temp_max"]),
        ("HUM", r["humidity_pct"], ship["hum_min"], ship["hum_max"]),
    ):
        kind = check_alert(ship, r, fam, val, lo, hi)
        if kind:
            alerts.append(kind)
    return 201, {"stored": r["timestamp"], "alerts": alerts}


def lambda_handler(event, context):
    set_origin(event)
    try:
        return handle(event)
    except Exception as exc:  # error no previsto: se registra en CloudWatch y no se exponen detalles
        print(f"ERROR {type(exc).__name__}: {exc}")
        return resp(500, {"error": "Error interno del servidor"})


def handle(event):
    try:
        data = json.loads(event.get("body") or "")
    except (json.JSONDecodeError, TypeError):
        return resp(400, {"error": "El cuerpo debe ser JSON válido"})
    received_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    if isinstance(data, dict):
        code, body = store(data, received_at)
        return resp(code, body)
    if not isinstance(data, list) or not 0 < len(data) <= MAX_BATCH:
        return resp(400, {"error": f"Se espera un objeto o una lista de 1 a {MAX_BATCH} lecturas"})
    if not all(isinstance(r, dict) for r in data):
        return resp(400, {"error": "Cada lectura debe ser un objeto JSON"})
    data.sort(key=lambda r: str(r.get("timestamp", "")))
    results = [dict(zip(("status", "result"), store(r, received_at))) for r in data]
    ok = sum(1 for x in results if x["status"] == 201)
    return resp(207 if ok < len(results) else 201, {"stored": ok, "total": len(results), "results": results})
