// Cliente mínimo de Amazon Cognito (API pública de User Pools, sin dependencias externas).
const REGION = import.meta.env.VITE_COGNITO_REGION;
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID;
const ENDPOINT = `https://cognito-idp.${REGION}.amazonaws.com/`;
const STORAGE_KEY = 'agrotrack.session';
export const SESSION_EXPIRED = 'agrotrack:session-expired';

const MESSAGES = {
  UsernameExistsException: 'Ya existe una cuenta con ese correo.',
  InvalidPasswordException: 'La contraseña debe tener al menos 8 caracteres, con mayúsculas, minúsculas y números.',
  CodeMismatchException: 'El código de verificación es incorrecto.',
  ExpiredCodeException: 'El código expiró. Solicita uno nuevo.',
  NotAuthorizedException: 'Correo o contraseña incorrectos.',
  UserNotConfirmedException: 'Tu cuenta aún no está verificada. Ingresa el código que enviamos a tu correo.',
  LimitExceededException: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  TooManyRequestsException: 'Demasiadas solicitudes. Espera un momento.',
  InvalidParameterException: 'Revisa los datos capturados.',
};

async function call(action, body) {
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify({ ClientId: CLIENT_ID, ...body }),
    });
  } catch {
    throw { code: 'Network', message: 'No se pudo conectar con el servicio de autenticación.' };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = (data.__type || '').split('#').pop();
    throw { code, message: MESSAGES[code] || data.message || 'No se pudo completar la operación.' };
  }
  return data;
}

export const decodeToken = (token) => {
  const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(decodeURIComponent(escape(atob(payload))));
};

const saveSession = (result, refreshToken) => {
  const session = {
    idToken: result.IdToken,
    refreshToken: result.RefreshToken || refreshToken,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
};

export const loadSession = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
};

export const clearSession = () => localStorage.removeItem(STORAGE_KEY);

export const signUp = (name, email, password) =>
  call('SignUp', {
    Username: email,
    Password: password,
    UserAttributes: [{ Name: 'email', Value: email }, { Name: 'name', Value: name }],
  });

export const confirmSignUp = (email, code) => call('ConfirmSignUp', { Username: email, ConfirmationCode: code });

export const resendCode = (email) => call('ResendConfirmationCode', { Username: email });

export async function signIn(email, password) {
  const data = await call('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    AuthParameters: { USERNAME: email, PASSWORD: password },
  });
  return saveSession(data.AuthenticationResult);
}

let refreshing = null;

/** Devuelve un IdToken vigente; lo renueva con el RefreshToken si está por expirar. */
export async function getValidIdToken() {
  const session = loadSession();
  if (!session) return null;
  if (session.expiresAt - Date.now() > 60000) return session.idToken;
  refreshing ??= call('InitiateAuth', {
    AuthFlow: 'REFRESH_TOKEN_AUTH',
    AuthParameters: { REFRESH_TOKEN: session.refreshToken },
  })
    .then((data) => saveSession(data.AuthenticationResult, session.refreshToken).idToken)
    .catch(() => {
      clearSession();
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}
