"""Pruebas unitarias de las reglas de negocio (no requieren AWS)."""
from decimal import Decimal

from agrotrack.domain import auth, receipts, telemetry
from agrotrack.domain import shipments as rules

VALID = {
    "shipment_id": "env-2026-010", "product": "Aguacate Hass", "origin": "Uruapan", "destination": "Guadalajara",
    "device_id": "AGT-ESP32-001", "temp_min": 4, "temp_max": 8, "hum_min": 85, "hum_max": 95,
}


def test_envio_valido_se_normaliza():
    errors, item = rules.build_new(VALID, "ana@correo.com")
    assert errors == []
    assert item["shipment_id"] == "ENV-2026-010"
    assert item["status"] == "EN_TRANSITO" and item["receipt_status"] == "PENDIENTE"
    assert item["created_by"] == "ana@correo.com"


def test_envio_con_rangos_invertidos_se_rechaza():
    errors, _ = rules.build_new({**VALID, "temp_min": 9, "hum_max": 101}, "")
    assert "temp_min debe ser menor que temp_max" in errors
    assert any("humedad" in e for e in errors)


def test_envio_sin_campos_obligatorios():
    errors, _ = rules.build_new({"shipment_id": "x"}, "")
    assert len(errors) >= 5


def test_no_se_edita_un_envio_entregado():
    errors, _ = rules.build_update({"product": "Fresa"}, {**VALID, "status": "ENTREGADO"})
    assert errors


def test_edicion_conserva_valores_no_enviados():
    current = {**VALID, "status": "EN_REVISION", "temp_min": Decimal("4")}
    errors, fields = rules.build_update({"destination": "CDMX"}, current)
    assert errors == [] and fields["destination"] == "CDMX" and fields["product"] == "Aguacate Hass"


def test_estado_invalido():
    errors, _ = rules.build_status_change({"status": "PERDIDO"}, {**VALID, "status": "EN_TRANSITO"})
    assert errors


def test_no_se_elimina_un_envio_en_transito():
    assert rules.delete_error({"status": "EN_TRANSITO"})
    assert rules.delete_error({"status": "CANCELADO"}) is None


def test_roles():
    admin = {"groups": {"ADMIN"}}
    operador = {"groups": {"OPERADOR"}}
    sin_rol = {"groups": set()}
    assert auth.require_role(admin, auth.ADMIN) is None
    assert auth.require_role(operador, auth.ADMIN)
    assert auth.require_role(sin_rol, auth.ADMIN, auth.OPERADOR) == "Tu cuenta no tiene un rol asignado"


def test_alertas_por_rango():
    assert telemetry.alert_kind("TEMP", 10, 4, 8) == "TEMP_ALTA"
    assert telemetry.alert_kind("HUM", 80, 85, 95) == "HUM_BAJA"
    assert telemetry.alert_kind("TEMP", 6, 4, 8) is None


def test_comprobante():
    _, item = rules.build_new(VALID, "ana@correo.com")
    item["created_at"] = "2026-12-10T18:00:00Z"
    html = receipts.render(item, "2026-12-10T18:00:05Z")
    assert receipts.folio(item) == "CMP-ENV-2026-010-20261210"
    assert "Aguacate Hass" in html and "10/12/2026 12:00" in html
