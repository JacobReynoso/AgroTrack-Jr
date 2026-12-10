"""AgroTrack - simulador que envía una lectura nueva cada 30 s para probar la actualización del mapa."""
import json, os, random, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # carpeta backend/
def api_url():
    """URL de la API tomada de backend/outputs.env (lo genera deploy_backend.sh)."""
    for line in open(os.path.join(BASE, "outputs.env")):
        if line.startswith("VITE_API_GATEWAY_URL="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("No se encontró VITE_API_GATEWAY_URL en backend/outputs.env")


API = api_url()
ship = json.load(open(os.path.join(BASE, "data", "agrotrack_simulado.json")))["shipments"][0]
count = int(sys.argv[1]) if len(sys.argv) > 1 else 4
for lat, lon in ship["simulator_route"][:count]:
    body = {"device_id": "AGT-ESP32-001", "shipment_id": ship["shipment"]["shipment_id"],
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "latitude": lat, "longitude": lon, "temperature_c": round(random.uniform(5.6, 6.4), 1),
            "humidity_pct": round(random.uniform(86, 91), 1), "speed_kmh": round(random.uniform(60, 85), 1), "gps_valid": True}
    req = urllib.request.Request(API + "/telemetry", data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            print(body["timestamp"], lat, lon, body["temperature_c"], "°C", body["humidity_pct"], "% ->", r.status, r.read().decode())
    except urllib.error.HTTPError as e:
        print("Error", e.code, e.read().decode())
    time.sleep(30)
