import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';
import { client } from '../lib/api';

interface User {
  id: string;
  email: string;
  name?: string;
  role: string;
  last_login?: string;
  /** From /users/me/profile: numeric firm id if the user belongs to a firm. */
  firm_id?: number | null;
  /** From /users/me/profile: super admin flag. */
  is_super_admin?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  refetch: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

/**
 * Decode a JWT payload without verification (for reading claims only).
 * Returns null if the token is malformed.
 */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = parts[1];
    const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetch the current user's profile essentials (role, firm_id, is_super_admin)
   * from the backend and merge them into the given base user object. Silently
   * falls back to the base user if the call fails so auth is never blocked.
   */
  const enrichWithProfile = async (base: User): Promise<User> => {
    try {
      const resp = await client.apiCall.invoke({
        method: 'GET',
        url: '/api/v1/users/me/profile',
        data: {},
      });
      const data = resp.data as {
        role?: string | null;
        firm_id?: number | null;
        is_super_admin?: boolean;
      };
      return {
        ...base,
        role: data?.role || base.role,
        firm_id: data?.firm_id ?? null,
        is_super_admin: !!data?.is_super_admin,
      };
    } catch {
      return base;
    }
  };

  const checkAuthStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      // First try the built-in Atoms Cloud auth (Google OIDC flow)
      try {
        const resp = await client.auth.me();
        if (resp?.data) {
          const base = resp.data as User;
          const enriched = await enrichWithProfile(base);
          setUser(enriched);
          return;
        }
      } catch {
        // Built-in auth not available, fall through
      }

      // Fall back to custom email/password JWT token in localStorage
      const token = localStorage.getItem('token');
      if (token) {
        const payload = decodeJwtPayload(token);
        if (payload && payload.sub) {
          // Check if token is expired
          const exp = payload.exp as number | undefined;
          if (exp && Date.now() / 1000 > exp) {
            // Token expired, clear it
            localStorage.removeItem('token');
            setUser(null);
            return;
          }

          const base: User = {
            id: payload.sub as string,
            email: (payload.email as string) || '',
            name: (payload.name as string) || undefined,
            role: (payload.role as string) || 'user',
            last_login: (payload.last_login as string) || undefined,
          };
          const enriched = await enrichWithProfile(base);
          setUser(enriched);
          return;
        }
      }

      setUser(null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async () => {
    try {
      setError(null);
      await client.auth.toLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const logout = async () => {
    try {
      setError(null);
      // Clear custom JWT token
      localStorage.removeItem('token');
      localStorage.setItem('isLougOutManual', 'true');
      // Also try built-in logout
      try {
        await client.auth.logout();
      } catch {
        // Ignore if built-in auth not available
      }
      setUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logout failed');
    }
  };

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const value: AuthContextType = {
    user,
    loading,
    error,
    login,
    logout,
    refetch: checkAuthStatus,
    isAdmin: user?.role === 'admin',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};