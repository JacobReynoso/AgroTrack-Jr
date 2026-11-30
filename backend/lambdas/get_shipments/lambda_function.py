"""AgroTrack - Lambda get_shipments: envíos, dispositivos y alertas del panel web.

Rutas: GET /shipments, POST /shipments, GET /shipments/{id}, PATCH /shipments/{id}/status,
GET /devices y GET /alerts.
"""
import json
import os
import re
from datetime import datetime, timezone
from decimal import Decimal

import boto3

ddb = boto3.resource("dynamodb")
T_DEVICES = ddb.Table(os.environ.get("DEVICES_TABLE", ""))
T_SHIPMENTS = ddb.Table(os.environ.get("SHIPMENTS_TABLE", ""))
T_ALERTS = ddb.Table(os.environ.get("ALERTS_TABLE", ""))
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
ORIGIN = {"value": ""}


def to_json(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    return str(o)


def resp(code, body):
    headers = {"Content-Type": "application/json"}
    if ORIGIN["value"]:
        headers["Access-Control-Allow-Origin"] = ORIGIN["value"]
    return {"statusCode": code, "headers": headers, "body": json.dumps(body, ensure_ascii=False, default=to_json)}


def set_origin(event):
    """Devuelve el encabezado CORS solo para los orígenes permitidos."""
    origin = (event.get("headers") or {}).get("origin", "")
    ORIGIN["value"] = origin if origin in ALLOWED_ORIGINS else ""


def lambda_handler(event, context):
    set_origin(event)
    try:
        return handle(event)
    except Exception as exc:  # error no previsto: se registra en CloudWatch y no se exponen detalles
        print(f"ERROR {type(exc).__name__}: {exc}")
        return resp(500, {"error": "Error interno del servidor"})


STATUSES = {"EN_TRANSITO", "ENTREGADO", "CANCELADO", "EN_REVISION"}
ID_RE = re.compile(r"^[A-Z0-9][A-Z0-9-]{2,29}$")
LIMITS = ("temp_min", "temp_max", "hum_min", "hum_max")


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def scan_all(table, **kw):
    items, res = [], table.scan(**kw)
    items += res["Items"]
    while "LastEvaluatedKey" in res:
        res = table.scan(ExclusiveStartKey=res["LastEvaluatedKey"], **kw)
        items += res["Items"]
    return items


def check_limits(body, current=None):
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


def create_shipment(body):
    errors = []
    sid = str(body.get("shipment_id", "")).strip().upper()
    if not ID_RE.match(sid):
        errors.append("shipment_id debe tener 3 a 30 caracteres (A-Z, 0-9 y guiones)")
    for f in ("product", "origin", "destination", "device_id"):
        if not isinstance(body.get(f), str) or not body[f].strip():
            errors.append(f"{f} es obligatorio")
    lim_errors, limits = check_limits(body)
    errors += lim_errors
    if errors:
        return resp(400, {"error": "Datos inválidos", "details": errors})
    if not T_DEVICES.get_item(Key={"device_id": body["device_id"]}).get("Item"):
        return resp(400, {"error": f"El dispositivo {body['device_id']} no está registrado"})
    item = {
        "shipment_id": sid,
        "product": body["product"].strip(),
        "origin": body["origin"].strip(),
        "destination": body["destination"].strip(),
        "device_id": body["device_id"],
        "status": "EN_TRANSITO",
        "observations": str(body.get("observations", "")).strip()[:500],
        "created_at": now(),
        "updated_at": now(),
        **limits,
    }
    try:
        T_SHIPMENTS.put_item(Item=item, ConditionExpression="attribute_not_exists(shipment_id)")
    except ddb.meta.client.exceptions.ConditionalCheckFailedException:
        return resp(409, {"error": f"El envío {sid} ya existe"})
    return resp(201, item)


def update_status(sid, body):
    ship = T_SHIPMENTS.get_item(Key={"shipment_id": sid}).get("Item")
    if not ship:
        return resp(404, {"error": f"Envío {sid} no encontrado"})
    status = body.get("status", ship["status"])
    if status not in STATUSES:
        return resp(400, {"error": f"Estado inválido. Valores permitidos: {', '.join(sorted(STATUSES))}"})
    errors, limits = check_limits(body, ship)
    if errors:
        return resp(400, {"error": "Datos inválidos", "details": errors})
    values = {":s": status, ":o": str(body.get("observations", ship.get("observations", ""))).strip()[:500], ":u": now()}
    expr = "SET #st = :s, observations = :o, updated_at = :u"
    for f, v in limits.items():
        expr += f", {f} = :{f}"
        values[f":{f}"] = v
    res = T_SHIPMENTS.update_item(
        Key={"shipment_id": sid},
        UpdateExpression=expr,
        ExpressionAttributeNames={"#st": "status"},
        ExpressionAttributeValues=values,
        ReturnValues="ALL_NEW",
    )
    return resp(200, res["Attributes"])


def handle(event):
    route = event.get("routeKey", "")
    params = event.get("pathParameters") or {}
    query = event.get("queryStringParameters") or {}
    sid = params.get("id", "").upper()
    body = {}
    if event.get("body"):
        try:
            body = json.loads(event["body"])
        except json.JSONDecodeError:
            return resp(400, {"error": "El cuerpo debe ser JSON válido"})
        if not isinstance(body, dict):
            return resp(400, {"error": "El cuerpo debe ser un objeto JSON"})

    if route == "GET /shipments":
        items = scan_all(T_SHIPMENTS)
        return resp(200, sorted(items, key=lambda s: s["created_at"], reverse=True))
    if route == "POST /shipments":
        return create_shipment(body)
    if route == "GET /shipments/{id}":
        item = T_SHIPMENTS.get_item(Key={"shipment_id": sid}).get("Item")
        return resp(200, item) if item else resp(404, {"error": f"Envío {sid} no encontrado"})
    if route == "PATCH /shipments/{id}/status":
        return update_status(sid, body)
    if route == "GET /devices":
        return resp(200, sorted(scan_all(T_DEVICES), key=lambda d: d["device_id"]))
    if route == "GET /alerts":
        items = scan_all(T_ALERTS)
        if query.get("status"):
            items = [a for a in items if a["status"] == query["status"].upper()]
        return resp(200, sorted(items, key=lambda a: a["created_at"], reverse=True))
    return resp(404, {"error": "Ruta no encontrada"})
