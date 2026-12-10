"""AgroTrack - carga de datos simulados (JSON) a través de la API."""
import json, os, subprocess, sys, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # carpeta backend/
def api_url():
    """URL de la API tomada de backend/outputs.env (lo genera deploy_backend.sh)."""
    for line in open(os.path.join(BASE, "outputs.env")):
        if line.startswith("VITE_API_GATEWAY_URL="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("No se encontró VITE_API_GATEWAY_URL en backend/outputs.env")


API = sys.argv[1] if len(sys.argv) > 1 else api_url()
# POST /shipments requiere sesión: exportar AGROTRACK_TOKEN con el IdToken de un usuario ADMIN u OPERADOR.
TOKEN = os.environ.get("AGROTRACK_TOKEN", "")
DATA = json.load(open(os.path.join(BASE, "data", "agrotrack_simulado.json")))


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {TOKEN}"} if TOKEN else {})},
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
print("1) Registro de dispositivos en DynamoDB")
for dev in DATA["devices"]:
    item = {"device_id": {"S": dev["device_id"]}, "model": {"S": dev["model"]}, "registered_at": {"S": now.strftime("%Y-%m-%dT%H:%M:%SZ")}}
    subprocess.run(["aws", "dynamodb", "put-item", "--table-name", "agrotrack-devices", "--item", json.dumps(item)], check=True)
    print("   ", dev["device_id"])

for s in DATA["shipments"]:
    sid = s["shipment"]["shipment_id"]
    code, body = call("POST", "/shipments", s["shipment"])
    print(f"2) POST /shipments {sid} -> {code}")
    readings = []
    for r in s["readings"]:
        r = dict(r)
        ts = now - timedelta(minutes=r.pop("minutes_ago"))
        readings.append({"device_id": s["shipment"]["device_id"], "shipment_id": sid,
                         "timestamp": ts.strftime("%Y-%m-%dT%H:%M:%SZ"), **r})
    code, body = call("POST", "/telemetry", readings)
    print(f"3) POST /telemetry {sid} ({len(readings)} lecturas) -> {code}, guardadas: {body.get('stored')}")
    alerts = sorted({a for x in body.get("results", []) for a in x["result"].get("alerts", [])})
    print("   alertas generadas:", alerts or "ninguna")
    if s["final_status"] != "EN_TRANSITO":
        code, body = call("PATCH", f"/shipments/{sid}/status", {"status": s["final_status"]})
        print(f"4) PATCH /shipments/{sid}/status -> {code}, estado: {body.get('status')}")
