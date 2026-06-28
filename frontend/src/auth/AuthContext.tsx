// Auth context — wraps both email/password JWT and Emergent Google session
// tokens. The backend treats them identically through Bearer auth.

import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import { Platform } from "react-native";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import api, { getToken, setToken } from "@/src/api/client";

export interface User {
  user_id: string;
  email: string;
  display_name?: string;
  photo?: string | null;
  college?: string | null;
  branch?: string | null;
  semester?: string | null;
  goals?: string[];
  onboarded?: boolean;
  auth_providers?: string[];
}

interface AuthShape {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: User) => void;
}

const AuthContext = createContext<AuthShape | null>(null);

const EMERGENT_AUTH_URL = "https://auth.emergentagent.com/";
const EMERGENT_SESSION_DATA = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refresh = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setUserState(null);
      return;
    }
    try {
      const data = await api.get<{ user: User }>("/auth/me");
      setUserState(data.user);
    } catch {
      await setToken(null);
      setUserState(null);
    }
  }, []);

  // Process ?session_id= from web redirects on app mount.
  const processWebSessionId = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== "web") return false;
    const hash = window.location.hash || "";
    const search = window.location.search || "";
    let sessionId: string | null = null;
    const fromHash = hash.match(/session_id=([^&]+)/);
    const fromQuery = search.match(/session_id=([^&]+)/);
    if (fromHash) sessionId = decodeURIComponent(fromHash[1]);
    else if (fromQuery) sessionId = decodeURIComponent(fromQuery[1]);
    if (!sessionId) return false;
    try {
      await exchangeSessionId(sessionId);
    } catch (e) {
      console.warn("session exchange failed", e);
    }
    // clean URL
    window.history.replaceState(null, "", window.location.pathname);
    return true;
  }, []);

  const exchangeSessionId = useCallback(async (sessionId: string) => {
    const resp = await fetch(EMERGENT_SESSION_DATA, {
      headers: { "X-Session-ID": sessionId },
    });
    if (!resp.ok) throw new Error("Invalid session_id");
    const data = await resp.json();
    const sessionToken: string = data.session_token;
    // Persist server-side and pull user
    await setToken(sessionToken);
    const me = await api.post<{ token: string; user: User }>("/auth/google/session", {
      session_token: sessionToken,
    });
    await setToken(me.token);
    setUserState(me.user);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const consumed = await processWebSessionId();
        if (!consumed) {
          await refresh();
        } else {
          // refresh in case state still needs sync
          await refresh();
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refresh, processWebSessionId]);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await api.post<{ token: string; user: User }>("/auth/login", { email, password });
    await setToken(data.token);
    setUserState(data.user);
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    const data = await api.post<{ token: string; user: User }>("/auth/register", {
      email,
      password,
      display_name: displayName,
    });
    await setToken(data.token);
    setUserState(data.user);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (Platform.OS === "web") {
      const redirectUrl = window.location.origin + "/";
      window.location.href = `${EMERGENT_AUTH_URL}?redirect=${encodeURIComponent(redirectUrl)}`;
      return;
    }
    const redirectUrl = Linking.createURL("auth");
    const authUrl = `${EMERGENT_AUTH_URL}?redirect=${encodeURIComponent(redirectUrl)}`;
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type !== "success" || !result.url) return;
    const m = result.url.match(/session_id=([^&]+)/);
    if (!m) return;
    await exchangeSessionId(decodeURIComponent(m[1]));
  }, [exchangeSessionId]);

  const signOut = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    await setToken(null);
    setUserState(null);
    router.replace("/(auth)/login");
  }, [router]);

  const setUser = useCallback((u: User) => setUserState(u), []);

  const value = useMemo<AuthShape>(
    () => ({ user, loading, signIn, signUp, signInWithGoogle, signOut, refresh, setUser }),
    [user, loading, signIn, signUp, signInWithGoogle, signOut, refresh, setUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthShape {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
