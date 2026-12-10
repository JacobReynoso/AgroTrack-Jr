import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as cognito from '../services/cognito';

const AuthContext = createContext(null);

const toUser = (session) => {
  if (!session?.idToken) return null;
  const claims = cognito.decodeToken(session.idToken);
  const groups = claims['cognito:groups'] || [];
  return {
    email: claims.email,
    name: claims.name || claims.email,
    groups,
    role: groups.includes('ADMIN') ? 'ADMIN' : groups.includes('OPERADOR') ? 'OPERADOR' : null,
  };
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => toUser(cognito.loadSession()));

  const logout = useCallback(() => {
    cognito.clearSession();
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener(cognito.SESSION_EXPIRED, logout);
    return () => window.removeEventListener(cognito.SESSION_EXPIRED, logout);
  }, [logout]);

  const value = useMemo(() => ({
    user,
    isAdmin: user?.role === 'ADMIN',
    login: async (email, password) => {
      const u = toUser(await cognito.signIn(email, password));
      setUser(u);
      return u;
    },
    logout,
    signUp: cognito.signUp,
    confirmSignUp: cognito.confirmSignUp,
    resendCode: cognito.resendCode,
  }), [user, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
