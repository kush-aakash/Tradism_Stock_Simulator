import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('tradesim_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [ready, setReady] = useState(true);

  useEffect(() => {
    if (user) localStorage.setItem('tradesim_user', JSON.stringify(user));
    else localStorage.removeItem('tradesim_user');
  }, [user]);

  async function login(username, password) {
    const data = await api.login({ username, password });
    localStorage.setItem('tradesim_token', data.token);
    setUser(data.user);
    return data.user;
  }

  async function signup(username, email, password) {
    const data = await api.signup({ username, email, password });
    localStorage.setItem('tradesim_token', data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem('tradesim_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, login, signup, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
