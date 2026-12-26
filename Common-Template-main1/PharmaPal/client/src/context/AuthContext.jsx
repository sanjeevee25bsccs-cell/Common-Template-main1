import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getToken, setToken } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState({ currency_symbol: '$', pharmacy_name: 'PharmaPal Care Pharmacy' });
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshMeta = useCallback(async () => {
    try {
      const [settingsRes, alertsRes] = await Promise.all([
        api.get('/settings'),
        api.get('/alerts'),
      ]);
      if (settingsRes?.settings) setSettings(settingsRes.settings);
      if (typeof alertsRes?.unread_count === 'number') setUnreadCount(alertsRes.unread_count);
    } catch {
      // ignore meta refresh failures silently
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.user);
        return refreshMeta();
      })
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [refreshMeta]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    setToken(res.token);
    setUser(res.user);
    await refreshMeta();
    return res.user;
  };

  const register = async (name, email, password) => {
    const res = await api.post('/auth/register', { name, email, password });
    setToken(res.token);
    setUser(res.user);
    await refreshMeta();
    return res.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        setSettings,
        unreadCount,
        setUnreadCount,
        refreshMeta,
        loading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
