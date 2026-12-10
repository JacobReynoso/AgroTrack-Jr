"""Lambda agrotrack-get-shipments: CRUD de envíos, dispositivos, alertas y comprobantes.

Rutas protegidas con el autorizador JWT (Amazon Cognito):
GET/POST /shipments · GET/PUT/DELETE /shipments/{id} · PATCH /shipments/{id}/status
GET /shipments/{id}/receipt · GET /devices · GET /alerts
"""
from agrotrack.domain import auth
from agrotrack.domain import shipments as rules
from agrotrack.infrastructure import dynamodb as db
from agrotrack.infrastructure import storage
from agrotrack.infrastructure.http import HttpError, current_user, handle, parse_body

ANY = (auth.ADMIN, auth.OPERADOR)


def _authorize(user, *roles):
    msg = auth.require_role(user, *roles)
    if msg:
        raise HttpError(403, msg)


def _find(sid):
    item = db.get_shipment(sid)
    if not item:
        raise HttpError(404, f"Envío {sid} no encontrado")
    return item


def _check(errors):
    if errors:
        raise HttpError(400, "Datos inválidos", errors)


def _device_exists(device_id):
    if not db.get_device(device_id):
        raise HttpError(400, f"El dispositivo {device_id} no está registrado")


def router(event):
    route = event.get("routeKey", "")
    sid = ((event.get("pathParameters") or {}).get("id") or "").upper()
    query = event.get("queryStringParameters") or {}
    user = current_user(event)
    _authorize(user, *ANY)

    if route == "GET /shipments":
        return 200, db.list_shipments()
    if route == "GET /shipments/{id}":
        return 200, _find(sid)
    if route == "GET /devices":
        return 200, db.list_devices()
    if route == "GET /alerts":
        return 200, db.list_alerts((query.get("status") or "").upper() or None)

    if route == "POST /shipments":
        errors, item = rules.build_new(parse_body(event), user["email"])
        _check(errors)
        _device_exists(item["device_id"])
        if not db.insert_shipment(item):
            raise HttpError(409, f"El envío {item['shipment_id']} ya existe")
        # La Lambda agrotrack-generate-receipt genera el comprobante de forma asíncrona (DynamoDB Streams).
        return 201, item

    if route == "PATCH /shipments/{id}/status":
        errors, fields = rules.build_status_change(parse_body(event), _find(sid))
        _check(errors)
        return 200, db.update_shipment(sid, fields)

    if route == "PUT /shipments/{id}":
        _authorize(user, auth.ADMIN)
        body = parse_body(event)
        errors, fields = rules.build_update(body, _find(sid))
        _check(errors)
        _device_exists(fields["device_id"])
        return 200, db.update_shipment(sid, fields)

    if route == "DELETE /shipments/{id}":
        _authorize(user, auth.ADMIN)
        msg = rules.delete_error(_find(sid))
        if msg:
            raise HttpError(409, msg)
        db.delete_shipment(sid)
        storage.delete_receipt(sid)
        return 200, {"deleted": sid}

    if route == "GET /shipments/{id}/receipt":
        item = _find(sid)
        if item.get("receipt_status") != "GENERADO":
            raise HttpError(409, "El comprobante aún se está generando, intenta en unos segundos")
        return 200, {"folio": item["receipt_folio"], "url": storage.receipt_url(item["receipt_key"]), "expires_in": 300}

    raise HttpError(404, "Ruta no encontrada")


def lambda_handler(event, context):
    return handle(event, router)
