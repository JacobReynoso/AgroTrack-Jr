"""Comprobante de registro de envío (documento HTML imprimible)."""
from datetime import datetime, timedelta, timezone
from html import escape

MX = timezone(timedelta(hours=-6))  # hora del centro de México (sin horario de verano desde 2022)


def local(iso):
    dt = datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(MX)
    return dt.strftime("%d/%m/%Y %H:%M")


def folio(shipment):
    """Folio del comprobante: CMP-<id>-<fecha de registro>."""
    return f"CMP-{shipment['shipment_id']}-{str(shipment['created_at'])[:10].replace('-', '')}"


def render(shipment, generated_at):
    s = {k: escape(str(v)) for k, v in shipment.items()}
    rows = [
        ("Identificador del envío", s["shipment_id"]),
        ("Producto", s["product"]),
        ("Origen", s["origin"]),
        ("Destino", s["destination"]),
        ("Dispositivo IoT", s["device_id"]),
        ("Rango de temperatura", f"{s['temp_min']} a {s['temp_max']} °C"),
        ("Rango de humedad", f"{s['hum_min']} a {s['hum_max']} %"),
        ("Estado inicial", s["status"]),
        ("Registrado por", s.get("created_by") or "—"),
        ("Fecha de registro", local(shipment["created_at"])),
        ("Observaciones", s.get("observations") or "—"),
    ]
    body = "".join(f"<tr><th>{k}</th><td>{v}</td></tr>" for k, v in rows)
    return f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Comprobante {escape(folio(shipment))}</title>
<style>
body{{font-family:Arial,Helvetica,sans-serif;color:#1e293b;max-width:720px;margin:32px auto;padding:0 16px}}
header{{border-bottom:3px solid #15803d;padding-bottom:12px;margin-bottom:20px}}
h1{{color:#14532d;margin:0;font-size:24px}} p.sub{{margin:4px 0 0;color:#64748b}}
table{{width:100%;border-collapse:collapse}} th,td{{text-align:left;padding:8px;border-bottom:1px solid #e2e8f0;font-size:14px}}
th{{width:38%;color:#334155}} footer{{margin-top:24px;font-size:12px;color:#64748b}}
</style></head><body>
<header><h1>AgroTrack · Comprobante de registro de envío</h1>
<p class="sub">Folio {escape(folio(shipment))}</p></header>
<table>{body}</table>
<footer>Comprobante generado automáticamente el {local(generated_at)} (hora del centro de México).</footer>
</body></html>"""
