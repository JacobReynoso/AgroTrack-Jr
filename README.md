# AgroTrack

**Monitoreo inteligente de productos agrícolas durante su transporte.**

AgroTrack registra la temperatura, la humedad y la ubicación de un envío agrícola desde un nodo ESP32 instalado en el vehículo. Las lecturas llegan a AWS por HTTPS, se guardan en DynamoDB y se consultan en un panel web con mapa en tiempo real. Cuando una lectura sale del rango permitido para el producto (por ejemplo, aguacate de 5 a 8 °C), el sistema abre una alerta para que el responsable de logística actúe antes de que la carga se dañe.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet&logoColor=white)
![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-Python_3.12-FF9900?logo=awslambda&logoColor=white)
![API Gateway](https://img.shields.io/badge/API_Gateway-HTTP_API-FF4F8B?logo=amazonapigateway&logoColor=white)
![DynamoDB](https://img.shields.io/badge/DynamoDB-bajo_demanda-4053D6?logo=amazondynamodb&logoColor=white)
![ESP32](https://img.shields.io/badge/ESP32-C%2B%2B_/_PlatformIO-E7352C?logo=espressif&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

---

## Diagrama de arquitectura

```mermaid
flowchart LR
    A["ESP32<br/>SHT31 + GPS NEO-6M"] -- "HTTPS POST /telemetry<br/>JSON cada 60 s" --> B["Amazon API Gateway<br/>HTTP API (stage prod)"]
    B --> C1["Lambda<br/>ingest_telemetry"]
    B --> C2["Lambda<br/>get_shipments"]
    B --> C3["Lambda<br/>get_telemetry"]
    C1 --> D[("DynamoDB<br/>devices · shipments<br/>telemetry · alerts")]
    C2 --> D
    C3 --> D
    E["Frontend<br/>React + Leaflet"] -- "HTTPS (axios)<br/>consulta cada 30 s" --> B
```

Flujo del dato: `ESP32 -> HTTPS/API Gateway -> AWS Lambda -> DynamoDB -> Frontend (React + Leaflet)`.

| Función Lambda | Rutas que atiende |
|---|---|
| `ingest_telemetry` | `POST /telemetry` |
| `get_shipments` | `GET /shipments`, `POST /shipments`, `GET /shipments/{id}`, `PATCH /shipments/{id}/status`, `GET /devices`, `GET /alerts` |
| `get_telemetry` | `GET /shipments/{id}/latest`, `GET /shipments/{id}/telemetry` |

La especificación completa está en [`backend/docs/openapi-spec.json`](backend/docs/openapi-spec.json) (OpenAPI 3.0).

---

## Estructura del proyecto

```
AgroTrack-Jr/
├── backend/
│   ├── lambdas/
│   │   ├── ingest_telemetry/   # Valida lecturas, evita duplicados y abre/cierra alertas
│   │   ├── get_shipments/      # Envíos, dispositivos y alertas del panel
│   │   └── get_telemetry/      # Última lectura e historial de un envío
│   ├── docs/openapi-spec.json  # Contrato de la API
│   ├── scripts/                # Despliegue con AWS CLI, carga de datos y simulador
│   └── data/                   # Datos simulados en JSON
├── frontend/                   # SPA en React 18 + Vite + Tailwind + Leaflet
│   └── src/
│       ├── components/         # common, dashboard, map, shipments
│       ├── pages/              # Home, Shipments, ShipmentDetail, RegisterShipment
│       ├── services/api.js     # Única capa que llama a API Gateway
│       ├── hooks/              # useApi (consultas y polling), useShipment, useMap
│       └── router/             # Rutas con react-router-dom
├── firmware/                   # Nodo ESP32 (PlatformIO)
│   ├── include/config.h.example
│   ├── src/main.cpp
│   └── platformio.ini
└── docs/img/                   # Capturas usadas en este README
```

- **`/backend`**: cada Lambda vive en su propia carpeta con su `requirements.txt`. Los nombres de las tablas y los orígenes permitidos se leen de variables de entorno; no hay nombres ni credenciales fijas en el código. Las respuestas usan códigos HTTP adecuados (200, 201, 400, 404, 409 y 500) y el encabezado `Access-Control-Allow-Origin` para los orígenes permitidos.
- **`/frontend`**: panel con cuatro secciones: inicio (indicadores y alertas), envíos con mapa Leaflet y gráficas, registro de envíos y modificación de estado. Las peticiones HTTP están separadas de la interfaz en `src/services/`.
- **`/firmware`**: lee el SHT31 y el GPS, se reconecta solo al Wi-Fi, valida el fix GPS antes de enviar coordenadas y transmite JSON por HTTPS POST cada 60 segundos.

> **Datos simulados.** Por indicación del docente, las pruebas se hicieron sin hardware: las lecturas provienen de [`backend/data/agrotrack_simulado.json`](backend/data/agrotrack_simulado.json) y del script `simulador_vivo.py`, que envían el mismo JSON que produciría el ESP32. El firmware no se probó en un dispositivo físico.

---

## Tecnologías utilizadas

| Capa | Tecnologías |
|---|---|
| Firmware | ESP32, C++ (Arduino framework), PlatformIO, Adafruit SHT31, TinyGPSPlus, ArduinoJson |
| Backend | AWS Lambda (Python 3.12, boto3), Amazon API Gateway (HTTP API), Amazon DynamoDB, AWS IAM |
| Frontend | React 18, Vite 5, react-router-dom, axios, Tailwind CSS, Leaflet / react-leaflet, Recharts, react-hot-toast |
| Hospedaje | Amazon S3 (bucket privado) + Amazon CloudFront con Origin Access Control |

---

## Guía de instalación y ejecución

### Requisitos

- Node.js 18 o superior y npm
- AWS CLI v2 con una cuenta configurada (o AWS CloudShell)
- PlatformIO (VS Code) o Arduino IDE con el paquete de placas ESP32, solo para el firmware

### 1. Desplegar el backend

```bash
git clone https://github.com/JacobReynoso/AgroTrack-Jr.git
cd AgroTrack-Jr
chmod +x backend/scripts/*.sh

# Crea las 4 tablas, los 3 roles IAM, las 3 Lambdas y la HTTP API con stage prod
ALLOWED_ORIGINS="http://localhost:5173" ./backend/scripts/deploy_backend.sh

# (Opcional) Carga los datos simulados a través de la API
python3 backend/scripts/seed_data.py
```

El script guarda la URL de la API en `backend/api_url.txt` (ignorado por git).

### 2. Ejecutar el frontend en local

```bash
cd frontend
cp .env.example .env          # escribir la URL de la API en VITE_API_GATEWAY_URL
npm install
npm run dev                   # http://localhost:5173
```

Para generar la versión de producción:

```bash
npm run build                 # genera frontend/dist/
```

`backend/scripts/deploy_frontend.sh` compila el proyecto y lo publica en un bucket S3 privado con CloudFront (OAC), devolviendo `index.html` en los errores 403/404 para que funcionen las rutas de la SPA.

### 3. Compilar y cargar el firmware

```bash
cd firmware
cp include/config.h.example include/config.h   # completar Wi-Fi, URL, IDs y certificado
pio run                                        # compilar
pio run -t upload && pio device monitor        # cargar al ESP32 y ver el monitor serie
```

### 4. Probar la ingesta sin hardware

```bash
python3 backend/scripts/simulador_vivo.py 10   # envía 10 lecturas, una cada 30 s
```

---

## Variables de entorno

### `frontend/.env.example`

| Variable | Descripción |
|---|---|
| `VITE_API_GATEWAY_URL` | URL base del stage `prod` de API Gateway, por ejemplo `https://<api-id>.execute-api.us-east-2.amazonaws.com/prod`. Vite la inserta al compilar; el frontend nunca contiene credenciales de AWS. |

Se copia como `frontend/.env`, que no se sube al repositorio.

### `firmware/include/config.h.example`

| Constante | Descripción |
|---|---|
| `WIFI_SSID`, `WIFI_PASSWORD` | Red Wi-Fi del vehículo o del punto de acceso móvil |
| `API_URL` | Endpoint completo de ingesta (`.../prod/telemetry`) |
| `DEVICE_ID`, `SHIPMENT_ID` | Dispositivo y envío registrados en el backend |
| `SEND_INTERVAL_MS` | Intervalo de transmisión (60000 ms) |
| `GPS_RX_PIN`, `GPS_TX_PIN`, `GPS_BAUD`, `SHT31_ADDRESS` | Conexión del GPS (UART2) y del SHT31 (I2C) |
| `ROOT_CA` | Certificado Amazon Root CA 1 para validar el TLS de API Gateway |

Se copia como `firmware/include/config.h`, que está en `.gitignore` para que nunca se suban contraseñas ni tokens.

### Variables de las funciones Lambda

`DEVICES_TABLE`, `SHIPMENTS_TABLE`, `TELEMETRY_TABLE`, `ALERTS_TABLE` y `ALLOWED_ORIGINS`. Las define `deploy_backend.sh` al crear cada función.

---

## Evidencias visuales

**Mapa Leaflet con la última posición, ventana emergente y polilínea del recorrido**

![Mapa Leaflet](docs/img/mapa-leaflet.jpg)

**Monitoreo en tiempo real:** al llegar nuevas lecturas, el mapa se actualiza solo en la siguiente consulta de 30 segundos.

![Monitoreo en tiempo real](docs/img/tiempo-real.jpg)

**Gráficas de temperatura y humedad con los límites del envío**

![Gráficas](docs/img/graficas.jpg)

**Incidencias:** panel general con indicadores y alerta abierta de temperatura alta.

![Panel e incidencias](docs/img/panel-incidencias.jpg)

**Diseño responsivo a 390 px de ancho**

![Vista móvil](docs/img/responsivo.jpg)

---

## Créditos y licencia

- **Alumno:** Jacob Emanuel Reynoso
- **Institución:** Tecnológico Superior de Jalisco (TecMM), Campus La Huerta, Ingeniería en Sistemas Computacionales
- **Asignatura:** Despliegue en la nube, 7mo semestre
- **Docente:** Juan Carlos Rodríguez

Distribuido bajo la licencia [MIT](LICENSE).
