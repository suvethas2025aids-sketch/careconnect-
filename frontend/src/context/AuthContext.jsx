import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    localStorage.removeItem('careconnect-token');
    api.get('/auth/profile')
      .then(({ data }) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    notice,
    setNotice,
    async signIn(credentials) {
      const { data } = await api.post('/auth/login', credentials);
      setUser(data.user);
      return data;
    },
    async signUp(details) {
      const { data } = await api.post('/auth/register', details);
      setUser(data.user);
      return data;
    },
    async refreshUser() {
      const { data } = await api.get('/auth/profile');
      setUser(data.user);
      return data.user;
    },
    async signOut() {
      try {
        await api.post('/auth/logout');
      } catch {
        // Clear local state regardless of network status
      }
      setUser(null);
    }
  }), [user, loading, notice]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
