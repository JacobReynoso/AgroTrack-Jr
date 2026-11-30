"""AgroTrack - Lambda get_telemetry: última lectura e historial de un envío.

Rutas: GET /shipments/{id}/latest y GET /shipments/{id}/telemetry.
"""
import json
import os
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key

ddb = boto3.resource("dynamodb")
T_TELEMETRY = ddb.Table(os.environ.get("TELEMETRY_TABLE", ""))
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


def reading_out(item):
    """Convierte una lectura de DynamoDB al formato que consume el front-end."""
    out = dict(item)
    out["timestamp"] = out.pop("ts")
    return out


def handle(event):
    route = event.get("routeKey", "")
    sid = ((event.get("pathParameters") or {}).get("id") or "").upper()
    query = event.get("queryStringParameters") or {}

    if route == "GET /shipments/{id}/latest":
        items = T_TELEMETRY.query(KeyConditionExpression=Key("shipment_id").eq(sid), ScanIndexForward=False, Limit=1)["Items"]
        return resp(200, reading_out(items[0])) if items else resp(404, {"error": "El envío aún no tiene lecturas"})
    if route == "GET /shipments/{id}/telemetry":
        try:
            limit = min(max(int(query.get("limit", 500)), 1), 1000)
        except ValueError:
            return resp(400, {"error": "limit debe ser numérico"})
        items = T_TELEMETRY.query(KeyConditionExpression=Key("shipment_id").eq(sid), ScanIndexForward=False, Limit=limit)["Items"]
        return resp(200, [reading_out(i) for i in reversed(items)])
    return resp(404, {"error": "Ruta no encontrada"})
