"""Roles del sistema y reglas de autorización."""
ADMIN = "ADMIN"
OPERADOR = "OPERADOR"
ROLES = {ADMIN, OPERADOR}


def require_role(user, *allowed):
    """Devuelve un mensaje de error si el usuario no tiene alguno de los roles permitidos."""
    if not user["groups"] & ROLES:
        return "Tu cuenta no tiene un rol asignado"
    if not user["groups"] & set(allowed):
        return f"Esta acción requiere el rol {' o '.join(allowed)}"
    return None
