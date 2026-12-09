import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api, apiClient } from '../services/api';
import { signInWithGoogle, signOutFirebase } from '../lib/firebase';

const DEFAULT_AUTH_STATE = {
  user: null,
  token: null,
  loading: false,
  isAuthenticated: false,
  isAdmin: false,
  loginWithGoogle: async () => ({ success: false, message: 'Auth context unavailable.' }),
  logout: async () => {},
};

const AuthContext =
  globalThis.__vendraAdminAuthContext ||
  (globalThis.__vendraAdminAuthContext = createContext(DEFAULT_AUTH_STATE));

const ADMIN_ROLES = [
  'admin',
  'super_admin',
  'ops_admin',
  'catalog_admin',
  'finance_admin',
  'support_admin',
];

const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes auto-lock for security

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('vendra_admin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    const saved = localStorage.getItem('vendra_admin_token');
    return saved && saved !== 'demo-vendra-jwt-token' && saved !== 'null' ? saved : null;
  });

  const [loading, setLoading] = useState(false);
  const lastActivityRef = useRef(Date.now());

  const logout = useCallback(async () => {
    const currentToken = localStorage.getItem('vendra_admin_token');
    try {
      await apiClient.post('/auth/logout', {}, currentToken
        ? { headers: { Authorization: `Bearer ${currentToken}` } }
        : undefined);
    } catch {
      // Local logout must complete if the API is unavailable.
    } finally {
      try {
        await signOutFirebase();
      } catch (error) {
        console.warn('Firebase sign-out failed; clearing the local Admin session.', error);
      }
      setUser(null);
      setToken(null);
      localStorage.removeItem('vendra_admin_token');
      localStorage.removeItem('vendra_admin_user');
      delete apiClient.defaults.headers.common['Authorization'];
    }
  }, []);

  // Update Axios headers whenever token changes
  useEffect(() => {
    if (token) {
      localStorage.setItem('vendra_admin_token', token);
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      localStorage.removeItem('vendra_admin_token');
      delete apiClient.defaults.headers.common['Authorization'];
    }
  }, [token]);

  // Persist user
  useEffect(() => {
    if (user) {
      localStorage.setItem('vendra_admin_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('vendra_admin_user');
    }
  }, [user]);

  // Security: Auto Inactivity Logout Timer
  useEffect(() => {
    if (!token) return;

    const updateActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    activityEvents.forEach((ev) => window.addEventListener(ev, updateActivity, { passive: true }));

    const interval = setInterval(() => {
      const now = Date.now();
      if (now - lastActivityRef.current > INACTIVITY_TIMEOUT_MS) {
        console.warn('Admin session timed out due to 30 minutes of inactivity.');
        logout();
        alert('Your admin session has expired due to 30 minutes of inactivity. Please log in again.');
      }
    }, 60 * 1000); // Check every minute

    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, updateActivity));
      clearInterval(interval);
    };
  }, [token, logout]);

  const loginWithGoogle = async () => {
    setLoading(true);
    try {
      const idToken = await signInWithGoogle();
      const authData = await api.loginWithGoogle({ idToken });
      const receivedUser = authData?.user;
      const receivedToken = authData?.accessToken || authData?.token;

      const role = (receivedUser?.role || '').toLowerCase();
      if (!receivedUser || !receivedToken || !ADMIN_ROLES.includes(role)) {
        if (receivedToken) {
          try {
            await apiClient.post('/auth/logout', {}, {
              headers: { Authorization: `Bearer ${receivedToken}` },
            });
          } catch {
            // The account is still denied access to the Admin panel.
          }
        }
        await signOutFirebase();
        return {
          success: false,
          message: 'Access denied. This Google account does not have Admin privileges.',
        };
      }

      localStorage.setItem('vendra_admin_token', receivedToken);
      localStorage.setItem('vendra_admin_user', JSON.stringify(receivedUser));
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${receivedToken}`;
      setUser(receivedUser);
      setToken(receivedToken);
      lastActivityRef.current = Date.now();
      return { success: true };
    } catch (err) {
      try {
        await signOutFirebase();
      } catch (signOutError) {
        console.warn('Firebase sign-out after failed Admin login failed.', signOutError);
      }
      const msg = err.response?.data?.message || err.message || 'Google sign-in could not be completed.';
      return { success: false, message: msg };
    } finally {
      setLoading(false);
    }
  };

  const isAdmin = user && ADMIN_ROLES.includes((user.role || '').toLowerCase());

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loginWithGoogle,
        logout,
        loading,
        isAuthenticated: !!token && isAdmin,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext) || DEFAULT_AUTH_STATE;
