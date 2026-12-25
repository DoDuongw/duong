import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { ApiError } from "../services/api";
import { getProfile, requestVerificationEmail, syncProfile } from "../services/diem_cuoi";
import {
  isFirebaseConfigured,
  linkGuestToAccount as firebaseLinkGuestToAccount,
  onAuthChange,
  reloadCurrentUser,
  sendPasswordReset as firebaseSendPasswordReset,
  signIn as firebaseSignIn,
  signInAsGuest as firebaseSignInAsGuest,
  signInWithGoogle as firebaseSignInWithGoogle,
  signOut as firebaseSignOut,
  signUp as firebaseSignUp,
} from "../services/firebase";
import { disablePushNotifications, registerDevicePushToken } from "../services/thong_bao";
import { AuthContext, type AuthContextValue, type AuthUser } from "./ngu_canh_xac_thuc";
import { firebaseAuthMessage } from "../utils/loi_firebase";
import type { UserProfile } from "../types";

const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

// Component/H?m AuthProvider: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export function AuthProvider({ children }: { children: ReactNode }) {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<AuthUser>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inflight = useRef<Promise<void> | null>(null);

  const loadProfile = useCallback(async (seed?: { ho_ten?: string; so_dien_thoai?: string; dia_chi?: string; ngay_sinh?: string; mui_gio?: string }) => {
    if (inflight.current) return inflight.current;
    const run = (async () => {
      try {
        setProfile(await getProfile());
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 404)) {
          try {
            setProfile(await syncProfile(seed as any));
          } catch {
            // ignore
          }
        }
      }
    })();
    inflight.current = run;
    try {
      await run;
    } finally {
      inflight.current = null;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthChange((nextUser) => {
      setUser(nextUser as AuthUser);
      if (!nextUser) {
        setProfile(null);
        setInitializing(false);
        void disablePushNotifications();
        return;
      }
      void loadProfile()
        .then(() => {
          void registerDevicePushToken();
        })
        .finally(() => setInitializing(false));
    });
    return unsubscribe;
  }, [loadProfile]);

  useEffect(() => {
    if (!user) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void registerDevicePushToken();
    });
    return () => sub.remove();
  }, [user]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      setError(null);
      try {
        await firebaseSignIn(identifier, password);
        await loadProfile();
        void registerDevicePushToken();
      } catch (e) {
        setError(firebaseAuthMessage(e));
        throw e;
      }
    },
    [loadProfile],
  );

  const loginWithGoogle = useCallback(async () => {
    setError(null);
    try {
      const firebaseUser = await firebaseSignInWithGoogle();
      const displayName = firebaseUser?.displayName?.trim() || undefined;

      // Tạo hồ sơ kèm tên Google (nếu chưa có hồ sơ trên máy chủ).
      await loadProfile(displayName ? { ho_ten: displayName } : undefined);

      // `onAuthChange` có thể đã tạo hồ sơ trước khi popup trả về, khiến tên ở
      // bước trên bị bỏ qua. Chỉ bổ sung khi hồ sơ còn trống tên để không ghi đè
      // tên người dùng đã tự đặt.
      if (displayName) {
        try {
          const current = await getProfile();
          if (!current.ho_ten) {
            setProfile(await syncProfile({ ho_ten: displayName }));
          }
        } catch {
          // best-effort
        }
      }

      void registerDevicePushToken();
    } catch (e) {
      const message = firebaseAuthMessage(e);
      setError(message);
      throw new Error(message);
    }
  }, [loadProfile]);

  const register = useCallback(
    async (
      identifier: string,
      password: string,
      extra?: { so_dien_thoai?: string; dia_chi?: string; ho_ten?: string; ngay_sinh?: string },
    ) => {
      setError(null);
      try {
        await firebaseSignUp(identifier, password);
        try {
          await requestVerificationEmail();
        } catch {
          // Không chặn đăng ký nếu gửi mail xác minh thất bại.
        }
        try {
          setProfile(await syncProfile(extra as any));
        } catch {
          await loadProfile(extra as any);
        }
        void registerDevicePushToken();
      } catch (e) {
        setError(firebaseAuthMessage(e));
        throw e;
      }
    },
    [loadProfile],
  );

  const startGuest = useCallback(async () => {
    setError(null);
    try {
      await firebaseSignInAsGuest();
      try {
        setProfile(await syncProfile({}));
      } catch {
        // Không tạo được hồ sơ trên máy chủ → đăng xuất để tránh trạng thái nửa vời
        try {
          await firebaseSignOut();
        } catch {
          // ignore
        }
        setUser(null);
        setProfile(null);
        throw new Error(
          "Không kết nối được máy chủ nên chưa mở được tài khoản khách. Vui lòng kiểm tra mạng rồi thử lại.",
        );
      }
      void registerDevicePushToken();
    } catch (e) {
      const message = firebaseAuthMessage(e);
      setError(message);
      throw new Error(message);
    }
  }, []);

  const linkGuestAccount = useCallback(
    async (
      identifier: string,
      password: string,
      extra?: { so_dien_thoai?: string; dia_chi?: string; ho_ten?: string; ngay_sinh?: string },
    ) => {
      setError(null);
      try {
        const linked = await firebaseLinkGuestToAccount(identifier, password);
        try {
          await requestVerificationEmail();
        } catch {
          // ignore (tài khoản nội bộ bằng SĐT không gửi email xác minh)
        }
        try {
          setProfile(await syncProfile(extra as any));
        } catch {
          await loadProfile(extra as any);
        }
        setUser({
          uid: linked.uid,
          email: linked.email ?? "",
          emailVerified: !!linked.emailVerified,
          isAnonymous: linked.isAnonymous,
        });
        void registerDevicePushToken();
      } catch (e) {
        const message = firebaseAuthMessage(e);
        setError(message);
        throw new Error(message);
      }
    },
    [loadProfile],
  );

  const logout = useCallback(async () => {
    setError(null);
    try {
      // Hủy token Web Push trước khi mất phiên đăng nhập (cần auth để gọi backend).
      await disablePushNotifications();
    } catch {
      // best-effort
    }
    try {
      await firebaseSignOut();
    } catch {
      // clear local session even if remote sign-out fails
    } finally {
      setUser(null);
      setProfile(null);
    }
  }, []);

  const resendVerification = useCallback(async () => {
    setError(null);
    try {
      await requestVerificationEmail();
    } catch (e) {
      const message = e instanceof Error ? e.message : firebaseAuthMessage(e);
      setError(message);
      throw e;
    }
  }, []);

  const reloadUser = useCallback(async () => {
    setError(null);
    try {
      const refreshed = await reloadCurrentUser();
      if (refreshed) {
        // Always construct a new object so React re-renders verification-dependent UI
        setUser({
          uid: refreshed.uid,
          email: refreshed.email ?? "",
          emailVerified: !!refreshed.emailVerified,
          isAnonymous: refreshed.isAnonymous,
        });
      }
    } catch (e) {
      setError(firebaseAuthMessage(e));
      throw e;
    }
  }, []);

  const sendPasswordReset = useCallback(async (identifier: string) => {
    setError(null);
    try {
      await firebaseSendPasswordReset(identifier);
    } catch (e) {
      setError(firebaseAuthMessage(e));
      throw e;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      initializing,
      user,
      profile,
      timezone: profile?.mui_gio ?? DEFAULT_TIMEZONE,
      phone: profile?.so_dien_thoai ?? null,
      configured: isFirebaseConfigured,
      error,
      isGuest: !!user?.isAnonymous,
      login,
      loginWithGoogle,
      register,
      startGuest,
      linkGuestAccount,
      logout,
      refreshProfile: loadProfile,
      clearError: () => setError(null),
      resendVerification,
      reloadUser,
      sendPasswordReset,
    }),
    [
      initializing,
      user,
      profile,
      error,
      login,
      loginWithGoogle,
      register,
      startGuest,
      linkGuestAccount,
      logout,
      loadProfile,
      resendVerification,
      reloadUser,
      sendPasswordReset,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
