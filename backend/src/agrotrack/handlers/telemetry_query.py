"""Lambda agrotrack-get-telemetry: última lectura e historial de un envío.

Rutas protegidas: GET /shipments/{id}/latest y GET /shipments/{id}/telemetry.
"""
from agrotrack.domain import auth
from agrotrack.infrastructure import dynamodb as db
from agrotrack.infrastructure.http import HttpError, current_user, handle


def reading_out(item):
    out = dict(item)
    out["timestamp"] = out.pop("ts")
    return out


def router(event):
    msg = auth.require_role(current_user(event), auth.ADMIN, auth.OPERADOR)
    if msg:
        raise HttpError(403, msg)
    route = event.get("routeKey", "")
    sid = ((event.get("pathParameters") or {}).get("id") or "").upper()
    query = event.get("queryStringParameters") or {}

    if route == "GET /shipments/{id}/latest":
        items = db.readings(sid, 1)
        if not items:
            raise HttpError(404, "El envío aún no tiene lecturas")
        return 200, reading_out(items[0])
    if route == "GET /shipments/{id}/telemetry":
        try:
            limit = min(max(int(query.get("limit", 500)), 1), 1000)
        except ValueError:
            raise HttpError(400, "limit debe ser numérico")
        return 200, [reading_out(i) for i in reversed(db.readings(sid, limit))]
    raise HttpError(404, "Ruta no encontrada")


def lambda_handler(event, context):
    return handle(event, router)
