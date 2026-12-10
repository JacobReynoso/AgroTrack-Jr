"""Pruebas de las rutas de envíos con la capa de datos sustituida por un diccionario en memoria."""
import json

import pytest

from agrotrack.handlers import shipments as handler


@pytest.fixture
def store(monkeypatch):
    data = {}
    db = handler.db
    monkeypatch.setattr(db, "get_shipment", lambda sid: data.get(sid))
    monkeypatch.setattr(db, "list_shipments", lambda: list(data.values()))
    monkeypatch.setattr(db, "get_device", lambda d: {"device_id": d} if d.startswith("AGT") else None)
    monkeypatch.setattr(db, "insert_shipment", lambda item: data.setdefault(item["shipment_id"], item) is item)
    monkeypatch.setattr(db, "update_shipment", lambda sid, f: data[sid].update(f) or data[sid])
    monkeypatch.setattr(db, "delete_shipment", lambda sid: data.pop(sid))
    monkeypatch.setattr(handler.storage, "delete_receipt", lambda sid: None)
    return data


def call(route, groups="[OPERADOR]", sid=None, body=None):
    event = {
        "routeKey": route,
        "pathParameters": {"id": sid} if sid else None,
        "body": json.dumps(body) if body is not None else None,
        "requestContext": {"authorizer": {"jwt": {"claims": {"email": "u@correo.com", "cognito:groups": groups}}}},
    }
    res = handler.lambda_handler(event, None)
    return res["statusCode"], json.loads(res["body"])


NEW = {"shipment_id": "ENV-1", "product": "Fresa", "origin": "Zamora", "destination": "CDMX",
       "device_id": "AGT-1", "temp_min": 1, "temp_max": 4, "hum_min": 85, "hum_max": 95}


def test_crud_completo(store):
    assert call("POST /shipments", body=NEW)[0] == 201
    assert call("POST /shipments", body=NEW)[0] == 409
    assert call("GET /shipments")[1][0]["shipment_id"] == "ENV-1"
    assert call("PUT /shipments/{id}", "[ADMIN]", "env-1", {"destination": "Querétaro"})[1]["destination"] == "Querétaro"
    assert call("DELETE /shipments/{id}", "[ADMIN]", "ENV-1")[0] == 409  # en tránsito
    assert call("PATCH /shipments/{id}/status", sid="ENV-1", body={"status": "CANCELADO"})[0] == 200
    assert call("DELETE /shipments/{id}", "[ADMIN]", "ENV-1")[0] == 200
    assert call("GET /shipments/{id}", sid="ENV-1")[0] == 404


def test_operador_no_edita_ni_elimina(store):
    call("POST /shipments", body=NEW)
    assert call("PUT /shipments/{id}", "[OPERADOR]", "ENV-1", {"product": "Mango"})[0] == 403
    assert call("DELETE /shipments/{id}", "[OPERADOR]", "ENV-1")[0] == 403


def test_usuario_sin_rol(store):
    assert call("GET /shipments", groups="")[0] == 403


def test_comprobante_pendiente(store):
    call("POST /shipments", body=NEW)
    status, body = call("GET /shipments/{id}/receipt", sid="ENV-1")
    assert status == 409 and "generando" in body["error"]


def test_dispositivo_inexistente(store):
    assert call("POST /shipments", body={**NEW, "device_id": "XYZ"})[0] == 400
