import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  type Auth,
  type Unsubscribe,
  type User,
} from "firebase/auth";
import * as FirebaseAuth from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { firebaseConfig, isFirebaseConfigured } from "../config";
import { normalizePhone, phoneToInternalEmail } from "../utils/dien_thoai";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  if (Platform.OS === "web") {
    auth = getAuth(app);
  } else {
    // Trên Android/iOS, getAuth() mặc định chỉ lưu phiên trong bộ nhớ: đóng app là
    // mất đăng nhập (và tài khoản khách sẽ không thể mở lại). Dùng AsyncStorage để
    // giữ phiên qua các lần mở app.
    const getReactNativePersistence = (FirebaseAuth as unknown as {
      getReactNativePersistence?: (storage: unknown) => unknown;
    }).getReactNativePersistence;
    if (getReactNativePersistence) {
      try {
        auth = initializeAuth(app, {
          persistence: getReactNativePersistence(AsyncStorage) as never,
        });
      } catch {
        auth = getAuth(app);
      }
    } else {
      auth = getAuth(app);
    }
  }
}

export { isFirebaseConfigured };

// H?m getFirebaseApp: th?c hi?n "getFirebaseApp" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function getFirebaseApp(): FirebaseApp | null {
  return app;
}

// H?m ensureAuth: th?c hi?n "ensureAuth" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function ensureAuth(): Auth {
  if (!auth) {
    throw new Error("Firebase chưa được cấu hình");
  }
  return auth;
}

// H?m toFirebaseEmail: th?c hi?n "toFirebaseEmail" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
function toFirebaseEmail(identifier: string): string {
  const trimmed = identifier.trim();
  const asPhone = normalizePhone(trimmed);
  return asPhone ? phoneToInternalEmail(asPhone) : trimmed;
}

// H?m isInternalMedEmail: th?c hi?n "isInternalMedEmail" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function isInternalMedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.toLowerCase().endsWith("@med.local");
}

// H?m signIn: th?c hi?n "signIn" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function signIn(identifier: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(ensureAuth(), toFirebaseEmail(identifier), password);
}

// H?m signUp: th?c hi?n "signUp" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function signUp(identifier: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(ensureAuth(), toFirebaseEmail(identifier), password);
  return cred.user;
}

/**
 * Tạo tài khoản khách ngay trên thiết bị (Firebase Anonymous Auth).
 * Tài khoản này dùng đầy đủ tính năng như tài khoản thường và được giữ qua
 * các lần mở app nhờ persistence ở trên.
 */
export async function signInAsGuest(): Promise<User> {
  const cred = await signInAnonymously(ensureAuth());
  return cred.user;
}

/**
 * Nâng cấp tài khoản khách thành tài khoản email/mật khẩu mà vẫn giữ nguyên UID.
 * Nhờ vậy toàn bộ dữ liệu đã lưu trên backend (thuốc, lịch, người thân…) được giữ lại.
 */
export async function linkGuestToAccount(identifier: string, password: string): Promise<User> {
  const current = ensureAuth().currentUser;
  if (!current) throw new Error("Không có tài khoản khách đang sử dụng.");
  if (!current.isAnonymous) throw new Error("Tài khoản này đã được liên kết trước đó.");
  const credential = EmailAuthProvider.credential(toFirebaseEmail(identifier), password);
  const result = await linkWithCredential(current, credential);
  try {
    await result.user.reload();
  } catch {
    // ignore reload errors; email is already attached to the account
  }
  return ensureAuth().currentUser ?? result.user;
}

/**
 * Đăng nhập bằng Google.
 * - Web/PWA: mở cửa sổ chọn tài khoản Google của Firebase (popup).
 * - Nếu đang là tài khoản khách: liên kết luôn tài khoản Google vào UID hiện tại
 *   để giữ nguyên toàn bộ dữ liệu (thuốc, lịch, người thân) thay vì tạo tài khoản mới.
 * - Trên app di động (Expo Go) cần development build + Google Client ID, nên báo
 *   rõ để người dùng chuyển sang web hoặc dùng email/số điện thoại.
 */
export async function signInWithGoogle(): Promise<User> {
  const authInstance = ensureAuth();
  if (Platform.OS !== "web") {
    const err = new Error(
      "Đăng nhập Google trên ứng dụng di động cần bản development build và Google Client ID. Trong lúc chờ, bạn có thể dùng Google trên bản web hoặc đăng nhập bằng email/số điện thoại.",
    );
    (err as any).code = "auth/google-native-unavailable";
    throw err;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const current = authInstance.currentUser;
  if (current?.isAnonymous) {
    const result = await linkWithPopup(current, provider);
    try {
      await result.user.reload();
    } catch {
      // ignore reload errors; Google credential is already linked
    }
    return authInstance.currentUser ?? result.user;
  }
  const result = await signInWithPopup(authInstance, provider);
  return result.user;
}

// H?m signOut: th?c hi?n "signOut" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function signOut(): Promise<void> {
  if (auth) await firebaseSignOut(auth);
}

// Xác minh email được gửi qua backend (Nodemailer + mẫu HTML riêng).
// Xem requestVerificationEmail() trong services/diem_cuoi.ts

// H?m sendPasswordReset: th?c hi?n "sendPasswordReset" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function sendPasswordReset(identifier: string): Promise<void> {
  const email = toFirebaseEmail(identifier);
  if (isInternalMedEmail(email)) {
    const err = new Error("Tài khoản đăng ký bằng số điện thoại không thể tự khôi phục qua email.");
    (err as any).code = "auth/phone-account-reset-not-allowed";
    throw err;
  }
  await sendPasswordResetEmail(ensureAuth(), email);
}

// H?m reloadCurrentUser: th?c hi?n "reloadCurrentUser" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function reloadCurrentUser(): Promise<User | null> {
  const current = auth?.currentUser;
  if (!current) return null;
  await current.reload();
  try {
    await current.getIdToken(true);
  } catch {
    // ignore token refresh errors; reload still updates profile fields
  }
  return auth?.currentUser ?? current;
}

/**
 * Đổi mật khẩu của chính tài khoản đang đăng nhập.
 * Bắt buộc xác nhận bằng mật khẩu hiện tại (reauthenticate) trước khi đặt mật khẩu mới.
 */
export async function changeOwnPassword(currentPassword: string, newPassword: string): Promise<void> {
  const current = ensureAuth().currentUser;
  if (!current) throw new Error("Không có người dùng đang đăng nhập");
  const email = current.email;
  if (!email) throw new Error("Tài khoản không có email xác thực. Vui lòng đăng nhập lại.");
  const cred = EmailAuthProvider.credential(email, currentPassword);
  try {
    await reauthenticateWithCredential(current, cred);
  } catch (e: any) {
    const code = e?.code || "";
    if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") {
      throw new Error("Mật khẩu hiện tại không đúng.");
    }
    if (code === "auth/too-many-requests") {
      throw new Error("Thử sai quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.");
    }
    throw new Error(e?.message || "Không xác nhận được mật khẩu hiện tại.");
  }
  try {
    await updatePassword(current, newPassword);
  } catch (e: any) {
    const code = e?.code || "";
    if (code === "auth/weak-password") {
      throw new Error("Mật khẩu mới quá yếu. Vui lòng dùng ít nhất 8 ký tự.");
    }
    if (code === "auth/requires-recent-login") {
      throw new Error("Phiên đăng nhập quá cũ. Vui lòng đăng xuất, đăng nhập lại rồi đổi mật khẩu.");
    }
    throw new Error(e?.message || "Không thể đổi mật khẩu.");
  }
}

// H?m getIdToken: th?c hi?n "getIdToken" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function getIdToken(): Promise<string | null> {
  if (!auth?.currentUser) return null;
  return auth.currentUser.getIdToken();
}

// H?m onAuthChange: th?c hi?n "onAuthChange" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function onAuthChange(
  callback: (user: { uid: string; email: string; emailVerified: boolean; isAnonymous: boolean } | null) => void,
): Unsubscribe {
  const authInstance = auth;
  if (authInstance === null) {
    callback(null);
    return () => undefined;
  }
  return onAuthStateChanged(authInstance, (user) => {
    callback(
      user
        ? {
            uid: user.uid,
            email: user.email ?? "",
            emailVerified: user.emailVerified,
            isAnonymous: user.isAnonymous,
          }
        : null,
    );
  });
}
