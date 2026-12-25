import fs from 'fs';
import path from 'path';
import admin from 'firebase-admin';
import { env } from './moi_truong';
import { serviceUnavailable } from '../utils/loi';

// Trạng thái đã khởi tạo Firebase Admin chưa (tránh initializeApp nhiều lần)
let initialized = false;
// Project ID đã nạp được, dùng cho mục đích hiển thị/chẩn đoán
let loadedProjectId: string | null = null;

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

/** Tìm file service account: ưu tiên đường dẫn tính từ thư mục đang chạy, rồi từ gốc backend/ */
// resolveServiceAccountPath: tìm đường dẫn tuyệt đối của file service account (đường dẫn nhập vào), ưu tiên theo thư mục chạy rồi theo gốc backend; trả về đường dẫn đầy đủ
function resolveServiceAccountPath(filePath: string): string {
  // Thử resolve tương đối theo thư mục làm việc hiện tại (process.cwd())
  const fromCwd = path.resolve(process.cwd(), filePath);
  // Nếu tồn tại thì dùng luôn
  if (fs.existsSync(fromCwd)) return fromCwd;
  // Nếu không có thì resolve theo gốc backend/ (tính từ src/config)
  return path.resolve(__dirname, '../..', filePath);
}

/**
 * Cách 2: nạp nguyên file JSON tải từ Firebase Console
 * (Project settings → Service accounts → Generate new private key).
 */
// initFromServiceAccountFile: đọc file JSON service account, khởi tạo Firebase Admin; trả về true nếu thành công, false nếu lỗi
function initFromServiceAccountFile(filePath: string): boolean {
  // Bọc try/catch để lỗi đọc/parse file không làm sập server
  try {
    // Tìm đường dẫn tuyệt đối của file service account
    const full = resolveServiceAccountPath(filePath);
    // Đọc và parse JSON thành thông tin tài khoản dịch vụ
    const raw = JSON.parse(fs.readFileSync(full, 'utf8')) as ServiceAccountJson;
    // Validate đủ 3 trường bắt buộc trước khi cấp credentials
    if (!raw.project_id || !raw.client_email || !raw.private_key) {
      console.error(`[firebase] File ${full} thiếu project_id / client_email / private_key`);
      return false;
    }
    // Khởi tạo Firebase Admin với chứng chỉ từ file JSON
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: raw.project_id,
        clientEmail: raw.client_email,
        privateKey: raw.private_key,
      }),
    });
    // Lưu project ID để phục vụ kiểm tra trạng thái
    loadedProjectId = raw.project_id;
    console.log(`[firebase] Đã nạp service account từ ${full}`);
    // Báo khởi tạo thành công
    return true;
  } catch (e) {
    // Ghi log lỗi đọc/parse và trả về false để thử cách cấu hình khác
    console.error(`[firebase] Không đọc được "${filePath}": ${(e as Error).message}`);
    return false;
  }
}

// initFirebase: khởi tạo Firebase Admin một lần duy nhất từ file service account hoặc 3 biến môi trường
function initFirebase(): void {
  // Nếu đã khởi tạo thì bỏ qua để tránh lỗi initializeApp trùng
  if (initialized) return;

  // Cách 2 (tiện hơn): FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json
  // Ưu tiên nạp từ đường dẫn file service account trong biến môi trường
  if (env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    initialized = initFromServiceAccountFile(env.FIREBASE_SERVICE_ACCOUNT_PATH);
    return;
  }

  // Cách 1: điền 3 biến rời trong .env
  // Chỉ khởi tạo khi đủ project ID, client email và private key
  if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    // .env thường lưu private key với ký tự \n literal nên cần chuyển thành xuống dòng thật
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
    // Lưu project ID đã nạp
    loadedProjectId = env.FIREBASE_PROJECT_ID;
    // Đánh dấu Firebase đã sẵn sàng
    initialized = true;
  }
}

/**
 * Trả về Firebase Cloud Messaging nếu Admin đã cấu hình, ngược lại `null`.
 * Tầng gọi (notificationService) tự xử lý khi chưa cấu hình thay vì ném lỗi.
 */
// getMessagingOrNull: trả về dịch vụ FCM nếu Firebase đã cấu hình, ngược lại null (không ném lỗi)
export function getMessagingOrNull(): admin.messaging.Messaging | null {
  // Đảm bảo đã thử khởi tạo Firebase
  initFirebase();
  // Chưa cấu hình thì trả về null để tầng gọi tự xử lý
  if (!initialized) return null;
  // Trả về client Firebase Cloud Messaging
  return admin.messaging();
}

// verifyIdToken: xác thực ID token Firebase, trả về uid và trạng thái xác minh email; ném lỗi nếu chưa cấu hình
export async function verifyIdToken(token: string): Promise<{ uid: string; emailVerified?: boolean }> {
  // Đảm bảo đã thử khởi tạo Firebase
  initFirebase();
  // Nếu chưa cấu hình thì ném lỗi có mã FIREBASE_NOT_CONFIGURED
  if (!initialized) {
    const err = new Error('Firebase Admin chưa được cấu hình');
    (err as Error & { code?: string }).code = 'FIREBASE_NOT_CONFIGURED';
    throw err;
  }
  // Giải mã và kiểm tra chữ ký/hạn của ID token trên Firebase Auth
  const decoded = await admin.auth().verifyIdToken(token);
  // Trả về uid và cờ email_verified (ép về boolean)
  return { uid: decoded.uid, emailVerified: !!(decoded as any).email_verified };
}

/** Firebase Admin đã sẵn sàng chưa (đã nạp credentials) */
// isFirebaseReady: khởi tạo nếu cần và trả về trạng thái sẵn sàng của Firebase Admin
export function isFirebaseReady(): boolean {
  // Thử khởi tạo trước khi kiểm tra
  initFirebase();
  // Trả về cờ đã khởi tạo thành công
  return initialized;
}

/** Project ID đã nạp từ service account hoặc biến môi trường (không phải bí mật). */
// getFirebaseProjectId: trả về project ID Firebase đã nạp, hoặc null nếu chưa cấu hình
export function getFirebaseProjectId(): string | null {
  // Thử khởi tạo trước khi đọc project ID
  initFirebase();
  // Trả về project ID đã lưu
  return loadedProjectId;
}

// requireAuth: lấy client Firebase Auth sau khi đảm bảo đã khởi tạo, ném lỗi nếu chưa cấu hình
function requireAuth(): admin.auth.Auth {
  // Thử khởi tạo Firebase Admin
  initFirebase();
  // Chưa cấu hình thì ném lỗi kèm mã FIREBASE_NOT_CONFIGURED
  if (!initialized) {
    const err = new Error('Firebase Admin chưa được cấu hình');
    (err as Error & { code?: string }).code = 'FIREBASE_NOT_CONFIGURED';
    throw err;
  }
  // Trả về client Firebase Auth
  return admin.auth();
}

/** Khóa/mở tài khoản phía Firebase — chặn cả việc đăng nhập lại */
// setFirebaseUserDisabled: cập nhật trạng thái khóa/mở tài khoản Firebase theo uid và cờ disabled
export async function setFirebaseUserDisabled(uid: string, disabled: boolean): Promise<void> {
  // Gọi Firebase Auth updateUser để khóa hoặc mở đăng nhập
  await requireAuth().updateUser(uid, { disabled });
}

/** Thu hồi refresh token — phiên cũ hết hiệu lực (ID token tối đa 1 giờ) */
// revokeFirebaseRefreshTokens: thu hồi mọi refresh token của uid, làm vô hiệu phiên đăng nhập cũ
export async function revokeFirebaseRefreshTokens(uid: string): Promise<void> {
  // Gọi Firebase Auth revokeRefreshTokens
  await requireAuth().revokeRefreshTokens(uid);
}

/** Tìm uid theo email Firebase (dùng cho script cấp quyền admin đầu tiên) */
// getFirebaseUserByEmail: tra cứu uid theo email, trả về null nếu không tìm thấy người dùng
export async function getFirebaseUserByEmail(email: string): Promise<{ uid: string } | null> {
  // Bọc try/catch để phân biệt lỗi "không tìm thấy" và lỗi hệ thống
  try {
    // Tìm người dùng theo email trên Firebase Auth
    const user = await requireAuth().getUserByEmail(email);
    // Trả về uid nếu có
    return { uid: user.uid };
  } catch (err) {
    // Email chưa tồn tại thì trả về null, lỗi khác thì ném tiếp
    if ((err as { code?: string }).code === 'auth/user-not-found') return null;
    throw err;
  }
}

// getFirebaseUserByUid: lấy thông tin email và trạng thái xác minh email của uid, trả về null nếu không có
export async function getFirebaseUserByUid(
  uid: string,
): Promise<{ uid: string; email: string | null; emailVerified: boolean } | null> {
  // Bọc try/catch để xử lý riêng trường hợp không tìm thấy uid
  try {
    // Tra cứu người dùng theo uid trên Firebase Auth
    const user = await requireAuth().getUser(uid);
    // Trả về uid, email (có thể null) và cờ emailVerified
    return { uid: user.uid, email: user.email ?? null, emailVerified: !!user.emailVerified };
  } catch (err) {
    // Không tìm thấy uid thì trả về null, lỗi khác ném tiếp
    if ((err as { code?: string }).code === 'auth/user-not-found') return null;
    throw err;
  }
}

// generateVerificationLink: tạo link xác minh email của Firebase kèm URL quay về continueUrl
export async function generateVerificationLink(email: string, continueUrl: string): Promise<string> {
  // handleCodeInApp=false để mở link trong trình duyệt thay vì app
  return requireAuth().generateEmailVerificationLink(email, {
    url: continueUrl,
    handleCodeInApp: false,
  });
}

// generatePasswordResetLink: tạo link đặt lại mật khẩu của Firebase kèm URL quay về continueUrl
export async function generatePasswordResetLink(email: string, continueUrl: string): Promise<string> {
  // handleCodeInApp=false để mở link trong trình duyệt thay vì app
  return requireAuth().generatePasswordResetLink(email, {
    url: continueUrl,
    handleCodeInApp: false,
  });
}

export interface FirebaseUserDetail {
  email: string | null;
  emailVerified: boolean;
}

// getFirebaseUserDetails: lấy email/trạng thái xác minh của tối đa 100 uid, trả về map uid -> thông tin (mặc định null/false)
export async function getFirebaseUserDetails(uids: string[]): Promise<Record<string, FirebaseUserDetail>> {
  // Khởi tạo map kết quả
  const result: Record<string, FirebaseUserDetail> = {};
  // Không có uid nào thì trả về map rỗng
  if (uids.length === 0) return result;
  // Lấy client Firebase Auth
  const auth = requireAuth();
  // Firebase getUsers giới hạn 100 uid mỗi lần nên cắt lấy tối đa 100 uid đầu
  const batch = uids.slice(0, 100);
  // Gán giá trị mặc định cho mọi uid trước khi gọi Firebase
  for (const uid of batch) result[uid] = { email: null, emailVerified: false };
  // Bắt lỗi để vẫn trả về kết quả mặc định nếu gọi Firebase thất bại
  try {
    // Chuyển danh sách uid thành mảng định danh cho getUsers
    const identifiers = batch.map((uid) => ({ uid }));
    // Gọi Firebase Auth lấy thông tin hàng loạt
    const found = await auth.getUsers(identifiers as any);
    // Cập nhật thông tin cho các uid tìm thấy được
    for (const user of found.users) {
      result[user.uid] = { email: user.email ?? null, emailVerified: !!user.emailVerified };
    }
    // Các uid không tồn tại giữ nguyên giá trị mặc định
    for (const notFound of (found as any).notFound ?? []) {
      if (notFound?.uid) {
        result[notFound.uid] = { email: null, emailVerified: false };
      }
    }
  } catch {
    // fallback
  }
  // Trả về map thông tin của các uid
  return result;
}

// deleteFirebaseUser: xóa tài khoản Firebase theo uid, bỏ qua nếu tài khoản đã không còn tồn tại
export async function deleteFirebaseUser(uid: string): Promise<void> {
  // Lấy client Firebase Auth
  const auth = requireAuth();
  // Bọc try/catch để xử lý riêng lỗi tài khoản không tồn tại
  try {
    // Gọi xóa người dùng trên Firebase Auth
    await auth.deleteUser(uid);
  } catch (err: any) {
    // Đã xóa hoặc chưa từng tồn tại thì coi như thành công
    if (err?.code === 'auth/user-not-found') {
      return;
    }
    // Lỗi khác chuyển thành lỗi 503 cho tầng gọi
    throw serviceUnavailable('Không thể xóa tài khoản xác thực Firebase');
  }
}
