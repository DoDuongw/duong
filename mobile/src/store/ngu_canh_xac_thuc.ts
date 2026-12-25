import { createContext, useContext } from "react";
import type { UserProfile } from "../types";

export type AuthUser = {
  uid: string;
  email: string;
  emailVerified: boolean;
  /** true khi đang dùng tài khoản khách (chưa liên kết email/mật khẩu) */
  isAnonymous?: boolean;
} | null;

export type AuthContextValue = {
  initializing: boolean;
  user: AuthUser;
  profile: UserProfile | null;
  timezone: string;
  phone: string | null;
  configured: boolean;
  error: string | null;
  /** Đang dùng tài khoản khách chưa liên kết */
  isGuest: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  /** Đăng nhập (hoặc liên kết nếu đang là khách) bằng Google */
  loginWithGoogle: () => Promise<void>;
  register: (
    identifier: string,
    password: string,
    extra?: { so_dien_thoai?: string; dia_chi?: string; ho_ten?: string; ngay_sinh?: string },
  ) => Promise<void>;
  /** Bắt đầu dùng ngay, không cần đăng ký */
  startGuest: () => Promise<void>;
  /** Liên kết tài khoản khách hiện tại với email/số điện thoại + mật khẩu */
  linkGuestAccount: (
    identifier: string,
    password: string,
    extra?: { so_dien_thoai?: string; dia_chi?: string; ho_ten?: string; ngay_sinh?: string },
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: (seed?: { ho_ten?: string; so_dien_thoai?: string; dia_chi?: string; ngay_sinh?: string; mui_gio?: string }) => Promise<void>;
  clearError: () => void;
  resendVerification: () => Promise<void>;
  reloadUser: () => Promise<void>;
  sendPasswordReset: (identifier: string) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// H?m useAuth: th?c hi?n "useAuth" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
