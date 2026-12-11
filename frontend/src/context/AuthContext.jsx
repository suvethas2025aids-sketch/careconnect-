import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('careconnect-token');
    if (!token) {
      setLoading(false);
      return;
    }
    api.get('/auth/profile')
      .then(({ data }) => setUser(data.user))
      .catch(() => {
        localStorage.removeItem('careconnect-token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    notice,
    setNotice,
    async signIn(credentials) {
      const { data } = await api.post('/auth/login', credentials);
      localStorage.setItem('careconnect-token', data.token);
      setUser(data.user);
      return data;
    },
    async signUp(details) {
      const { data } = await api.post('/auth/register', details);
      localStorage.setItem('careconnect-token', data.token);
      setUser(data.user);
      return data;
    },
    async refreshUser() {
      const { data } = await api.get('/auth/profile');
      setUser(data.user);
      return data.user;
    },
    signOut() {
      localStorage.removeItem('careconnect-token');
      setUser(null);
    }
  }), [user, loading, notice]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
