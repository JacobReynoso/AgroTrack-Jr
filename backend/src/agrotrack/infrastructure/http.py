"""Adaptador HTTP para API Gateway (payload 2.0): respuestas JSON, CORS, cuerpo y usuario autenticado."""
import json
from decimal import Decimal

from agrotrack.config import settings


class HttpError(Exception):
    """Error controlado que se convierte en una respuesta HTTP."""

    def __init__(self, status, message, details=None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.details = details or []


def to_json(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    return str(o)


def response(event, status, body):
    headers = {"Content-Type": "application/json"}
    origin = (event.get("headers") or {}).get("origin", "")
    if origin in settings.ALLOWED_ORIGINS:
        headers["Access-Control-Allow-Origin"] = origin
    return {"statusCode": status, "headers": headers, "body": json.dumps(body, ensure_ascii=False, default=to_json)}


def parse_body(event, allow_list=False):
    raw = event.get("body")
    if not raw:
        return {}
    try:
        data = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        raise HttpError(400, "El cuerpo debe ser JSON válido")
    if not isinstance(data, dict) and not (allow_list and isinstance(data, list)):
        raise HttpError(400, "El cuerpo debe ser un objeto JSON")
    return data


def current_user(event):
    """Usuario del token JWT validado por el autorizador de API Gateway (Amazon Cognito)."""
    claims = ((event.get("requestContext") or {}).get("authorizer") or {}).get("jwt", {}).get("claims") or {}
    raw = claims.get("cognito:groups", "")
    if isinstance(raw, list):
        groups = raw
    else:  # API Gateway entrega la lista como texto: "[ADMIN OPERADOR]"
        groups = str(raw).strip("[]").replace(",", " ").split()
    return {"sub": claims.get("sub", ""), "email": claims.get("email", ""), "groups": set(groups)}


def handle(event, router):
    """Ejecuta la ruta y convierte los errores en respuestas uniformes."""
    try:
        status, body = router(event)
        return response(event, status, body)
    except HttpError as err:
        body = {"error": err.message}
        if err.details:
            body["details"] = err.details
        return response(event, err.status, body)
    except Exception as exc:  # error no previsto: se registra en CloudWatch y no se exponen detalles
        print(f"ERROR {type(exc).__name__}: {exc}")
        return response(event, 500, {"error": "Error interno del servidor"})
