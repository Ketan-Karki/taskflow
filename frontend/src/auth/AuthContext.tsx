import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { refreshSession, setAccessToken, setSessionExpiredHandler } from "@/api/client";
import { authApi } from "@/api/endpoints";
import type { TokenResponse, User } from "@/api/types";

interface AuthState {
  user: User | null;
  /** True until the initial silent refresh has finished. */
  bootstrapping: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const queryClient = useQueryClient();

  const accept = useCallback((tokens: TokenResponse) => {
    setAccessToken(tokens.access_token);
    setUser(tokens.user);
  }, []);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  // On page load, the refresh cookie (if any) restores the session without a login.
  useEffect(() => {
    setSessionExpiredHandler(clear);
    refreshSession()
      .then((tokens) => tokens && accept(tokens))
      .finally(() => setBootstrapping(false));
  }, [accept, clear]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      bootstrapping,
      login: async (email, password) => accept(await authApi.login(email, password)),
      register: async (name, email, password) => accept(await authApi.register(name, email, password)),
      logout: async () => {
        await authApi.logout().catch(() => undefined);
        clear();
      },
    }),
    [user, bootstrapping, accept, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
