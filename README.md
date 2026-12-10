# AgroTrack

**Monitoreo inteligente de productos agrícolas durante su transporte.**

![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)
![AWS Amplify](https://img.shields.io/badge/AWS_Amplify-Hosting-FF9900?logo=awsamplify&logoColor=white)
![Amazon Cognito](https://img.shields.io/badge/Amazon_Cognito-JWT-DD344C?logo=amazonaws&logoColor=white)
![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-Python_3.12-FF9900?logo=awslambda&logoColor=white)
![DynamoDB](https://img.shields.io/badge/DynamoDB-bajo_demanda-4053D6?logo=amazondynamodb&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

**Producción:** https://main.dlt19hzylntwm.amplifyapp.com

---

## Resumen ejecutivo

AgroTrack registra la temperatura, la humedad y la ubicación de envíos agrícolas desde un nodo ESP32 instalado en el vehículo. Las lecturas llegan a AWS por HTTPS, se guardan en DynamoDB y se consultan en un panel web con mapa. Cuando una lectura sale del rango del producto (por ejemplo, aguacate de 5 a 8 °C), el sistema abre una alerta.

El MVP permite completar el flujo de negocio de principio a fin: **registrarse → iniciar sesión → consultar el catálogo de envíos → registrar un envío → recibir la confirmación con su comprobante**. Se organiza en tres módulos de backend:

| Módulo | Qué hace | Servicios |
|---|---|---|
| 1. Autenticación y roles | Registro con verificación por correo, inicio de sesión y protección de rutas según el rol (`ADMIN` u `OPERADOR`) | Amazon Cognito, autorizador JWT de API Gateway, Lambda `post-confirmation` |
| 2. Gestión principal (CRUD) | Alta, consulta, edición, cambio de estado y eliminación de envíos | Lambda `get-shipments`, DynamoDB |
| 3. Transaccional / asíncrono | Registro de envíos con reglas de validación; una tarea desacoplada genera el comprobante y lo guarda en S3. La ingesta de telemetría abre y cierra alertas por rango | DynamoDB Streams, Lambda `generate-receipt`, Amazon S3, Lambda `ingest-telemetry` |

| Acción | ADMIN | OPERADOR |
|---|:---:|:---:|
| Consultar envíos, mapa, alertas y comprobantes | ✓ | ✓ |
| Registrar envíos y actualizar su estado | ✓ | ✓ |
| Editar todos los datos de un envío (`PUT`) | ✓ | — |
| Eliminar envíos (`DELETE`) | ✓ | — |

Las cuentas nuevas reciben el rol `OPERADOR`; el rol `ADMIN` lo asigna un administrador.

---

## Diagrama de arquitectura híbrida

```mermaid
flowchart LR
    subgraph Cliente["Cliente (navegador)"]
        U["SPA React 18<br/>AWS Amplify Hosting · HTTPS"]
    end
    subgraph Nube["Servidor (AWS, us-east-2)"]
        COG["Amazon Cognito<br/>User Pool agrotrack-users"]
        API["API Gateway HTTP API<br/>stage prod + autorizador JWT"]
        L1["Lambda get-shipments"]
        L2["Lambda get-telemetry"]
        L3["Lambda ingest-telemetry"]
        L4["Lambda generate-receipt"]
        L5["Lambda post-confirmation"]
        DB[("DynamoDB<br/>devices · shipments<br/>telemetry · alerts")]
        S3[("S3 privado<br/>comprobantes")]
    end
    ESP["ESP32 / simulador"] -- "POST /telemetry" --> API
    GH["GitHub (main)"] -- "build automático" --> U
    U -- "SignUp / InitiateAuth" --> COG
    COG -- "PostConfirmation" --> L5
    U -- "Bearer IdToken" --> API
    API --> L1 & L2 & L3
    L1 & L2 & L3 --> DB
    DB -- "Stream INSERT" --> L4
    L4 --> S3
    L4 --> DB
    L1 -- "URL prefirmada" --> S3
```

### Qué funciona en el cliente y qué en el servidor

| Cliente (navegador) | Servidor (AWS) |
|---|---|
| Interfaz en React: rutas, formularios, mapa Leaflet y gráficas | Validación definitiva de los datos y reglas de negocio (Lambdas) |
| Validación previa de formularios para dar respuesta inmediata | Autenticación, emisión y verificación de tokens (Cognito y autorizador JWT) |
| Sesión del usuario: guarda el IdToken y lo renueva con el RefreshToken | Autorización por rol en cada ruta (`ADMIN` / `OPERADOR`) |
| Ocultar opciones y rutas que no corresponden al rol | Persistencia en DynamoDB y comprobantes en S3 |
| Estados de carga, mensajes de error y consulta periódica (30 s) | Tarea asíncrona del comprobante y alertas de telemetría |

El navegador nunca recibe credenciales de AWS: solo el token del usuario y URLs prefirmadas de corta duración.

---

## Stack tecnológico

| Capa | Tecnología | Versión |
|---|---|---|
| Frontend | React / React DOM | 18.3.1 |
| | Vite + @vitejs/plugin-react | 5.4.21 / 4.7.0 |
| | React Router DOM | 6.30.6 |
| | Tailwind CSS | 3.4.19 |
| | axios | 1.21.1 |
| | Leaflet / react-leaflet | 1.9.4 / 4.2.1 |
| | Recharts | 2.15.4 |
| | react-hot-toast | 2.6.1 |
| Backend | Python (runtime de AWS Lambda) con boto3 | 3.12 |
| | Amazon API Gateway | HTTP API, payload 2.0 |
| | Amazon Cognito | User Pool con grupos |
| | Amazon DynamoDB | Bajo demanda, con Streams |
| | Amazon S3 | Bucket privado |
| Hospedaje | AWS Amplify Hosting | Build desde GitHub (`main`) |
| Pruebas | pytest | 8 |
| Firmware | ESP32 (Arduino framework, PlatformIO) | — |

Identidad gráfica: logotipo de hoja en `frontend/public/favicon.svg`, paleta verde `agro` (`#14532d` a `#f0fdf4`, definida en `tailwind.config.js`) y tipografía del sistema (sans-serif de Tailwind). Diseño *mobile-first* con menú desplegable en pantallas pequeñas.

---

## Árbol de directorios

```
AgroTrack-Jr/
├── backend/
│   ├── src/agrotrack/
│   │   ├── config/            # settings.py: variables de entorno
│   │   ├── domain/            # Lógica de negocio sin AWS: envíos, roles, telemetría, comprobantes
│   │   ├── infrastructure/    # Adaptadores: HTTP (API Gateway), DynamoDB y S3
│   │   └── handlers/          # Punto de entrada de cada Lambda
│   ├── docs/openapi-spec.json # Documentación de los endpoints (OpenAPI 3.0)
│   ├── tests/                 # Pruebas unitarias (pytest)
│   ├── scripts/               # Despliegue con AWS CLI, carga de datos y simulador
│   └── data/                  # Datos simulados en JSON
├── frontend/
│   ├── public/favicon.svg     # Logotipo
│   └── src/
│       ├── components/        # auth, common, dashboard, map, shipments
│       ├── context/           # AuthContext: sesión y rol del usuario
│       ├── hooks/             # useApi, useShipment, useMap
│       ├── pages/             # Login, SignUp, Home, Shipments, ShipmentDetail, RegisterShipment, EditShipment
│       ├── router/            # Rutas públicas, privadas y de ADMIN
│       └── services/          # api.js (API Gateway) y cognito.js (autenticación)
├── firmware/                  # Nodo ESP32 (PlatformIO)
└── docs/img/                  # Capturas usadas en este README
```

| Handler | Función Lambda | Rutas o evento |
|---|---|---|
| `handlers/shipments.py` | `agrotrack-get-shipments` | `GET/POST /shipments`, `GET/PUT/DELETE /shipments/{id}`, `PATCH /shipments/{id}/status`, `GET /shipments/{id}/receipt`, `GET /devices`, `GET /alerts` |
| `handlers/telemetry_query.py` | `agrotrack-get-telemetry` | `GET /shipments/{id}/latest`, `GET /shipments/{id}/telemetry` |
| `handlers/telemetry_ingest.py` | `agrotrack-ingest-telemetry` | `POST /telemetry` (sin sesión, la usa el dispositivo) |
| `handlers/receipt_worker.py` | `agrotrack-generate-receipt` | Stream de `agrotrack-shipments` (eventos `INSERT`) |
| `handlers/post_confirmation.py` | `agrotrack-post-confirmation` | Disparador *Post confirmation* de Cognito |

---

## Variables de entorno

### Frontend (`frontend/.env.example`)

| Variable | Descripción | Ejemplo |
|---|---|---|
| `VITE_API_GATEWAY_URL` | URL base del stage `prod` | `https://<api-id>.execute-api.us-east-2.amazonaws.com/prod` |
| `VITE_COGNITO_REGION` | Región del User Pool | `us-east-2` |
| `VITE_COGNITO_USER_POOL_ID` | ID del User Pool (referencia) | `us-east-2_XXXXXXXXX` |
| `VITE_COGNITO_CLIENT_ID` | ID del cliente web (sin secreto) | `xxxxxxxxxxxxxxxxxxxxxxxxxx` |

En local se copian a `frontend/.env`; en producción se definen en **Amplify → Hosting → Environment variables**. Ninguno es secreto: Vite los inserta en el código del navegador al compilar.

### Funciones Lambda (las define `deploy_backend.sh`)

| Variable | Descripción |
|---|---|
| `DEVICES_TABLE`, `SHIPMENTS_TABLE`, `TELEMETRY_TABLE`, `ALERTS_TABLE` | Nombres de las tablas de DynamoDB |
| `RECEIPTS_BUCKET` | Bucket privado de comprobantes |
| `ALLOWED_ORIGINS` | Orígenes permitidos para CORS, separados por coma |
| `DEFAULT_GROUP` | Rol asignado al confirmar el registro (`OPERADOR`) |

### Firmware (`firmware/include/config.h.example`)

`WIFI_SSID`, `WIFI_PASSWORD`, `API_URL`, `DEVICE_ID`, `SHIPMENT_ID`, `SEND_INTERVAL_MS`, pines del GPS y del SHT31, y `ROOT_CA`. El archivo `config.h` está en `.gitignore`.

---

## Guía de instalación

### Requisitos

- Node.js 18 o superior y npm
- Python 3.12 (solo para las pruebas del backend)
- AWS CLI v2 con una cuenta configurada, o AWS CloudShell

### 1. Desplegar el backend

```bash
git clone https://github.com/JacobReynoso/AgroTrack-Jr.git
cd AgroTrack-Jr
chmod +x backend/scripts/*.sh
ALLOWED_ORIGINS="https://main.<app-id>.amplifyapp.com,http://localhost:5173" ./backend/scripts/deploy_backend.sh
```

El script se puede ejecutar de nuevo para actualizar el código: crea lo que falta (tablas, bucket, roles IAM, Lambdas, User Pool, grupos, autorizador JWT y rutas) y actualiza lo existente. Al final escribe `backend/outputs.env` con las variables del frontend.

Para dar el rol de administrador a un usuario ya registrado:

```bash
aws cognito-idp admin-add-user-to-group --user-pool-id <pool-id> --username <correo> --group-name ADMIN
```

### 2. Ejecutar el frontend en local

```bash
cd frontend
cp ../backend/outputs.env .env
npm install
npm run dev        # http://localhost:5173
```

### 3. Pruebas del backend

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

### 4. Desplegar el frontend en AWS Amplify

1. En **AWS Amplify → Create new app → GitHub**, seleccionar el repositorio y la rama `main`, y marcar el monorepo con la carpeta `frontend`.
2. Configuración de compilación: `npm ci` y `npm run build`, con salida en `dist`.
3. Agregar las cuatro variables `VITE_*` en *Environment variables*.
4. En *Rewrites and redirects*, redirigir `/<*>` a `/index.html` (200) para las rutas de la SPA.
5. Agregar la URL de Amplify a `ALLOWED_ORIGINS` y ejecutar de nuevo `deploy_backend.sh`.

### 5. Probar la ingesta sin hardware

```bash
python3 backend/scripts/simulador_vivo.py 10   # 10 lecturas, una cada 30 s
```

> **Datos simulados.** Por indicación del docente, las lecturas provienen de [`backend/data/agrotrack_simulado.json`](backend/data/agrotrack_simulado.json) y de `simulador_vivo.py`, que envían el mismo JSON que produciría el ESP32. El firmware no se probó en un dispositivo físico.

---

## Flujo de ramas y CI/CD

```mermaid
gitGraph
    commit id: "base"
    branch feature/modulo
    checkout feature/modulo
    commit id: "feat"
    commit id: "test"
    checkout main
    merge feature/modulo id: "Pull request"
    commit id: "Amplify: build y deploy"
```

| Rama | Uso |
|---|---|
| `main` | Producción. Amplify compila y publica automáticamente cada cambio que llega a esta rama. |
| `feature/<descripcion>` | Desarrollo de cada funcionalidad. Se integra a `main` mediante *pull request*. |

Los commits siguen el formato *Conventional Commits* (`feat`, `fix`, `refactor`, `test`, `docs`, `build`). El backend se publica con `deploy_backend.sh` desde AWS CloudShell.

La API está documentada en [`backend/docs/openapi-spec.json`](backend/docs/openapi-spec.json); se puede abrir en https://editor.swagger.io.

---

## Evidencias visuales

**Mapa Leaflet con la última posición y el recorrido**

![Mapa Leaflet](docs/img/mapa-leaflet.jpg)

**Gráficas de temperatura y humedad con los límites del envío**

![Gráficas](docs/img/graficas.jpg)

**Panel general con indicadores y alerta abierta**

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
