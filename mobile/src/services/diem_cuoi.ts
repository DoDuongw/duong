import { Platform } from "react-native";
import { File } from "expo-file-system";
import { apiFetch } from "./api";
import { API_BASE } from "../config";
import { getIdToken } from "./firebase";
import type {
  AdminAuditItem,
  AdminDeviceItem,
  AdminFailedNotification,
  AdminSummary,
  AdminUserPage,
  DayDoses,
  Dose,
  DoseRange,
  DoseWithMedication,
  FamilyConnectionItem,
  FamilyAlertItem,
  FamilyInviteCreated,
  FamilyPermissions,
  HistoryPage,
  HealthAnswer,
  HealthLogItem,
  HealthLogPage,
  Medication,
  MedicationInput,
  MedicationSchedule,
  MedicationStatus,
  NotificationHistoryPage,
  TodayDoses,
  UserHealthInfo,
  UserPreferences,
  UserProfile,
  UserRole,
} from "../types";

export function newClientRequestId(): string {
  if (typeof crypto !== "undefined" && typeof (crypto as any).randomUUID === "function") {
    return (crypto as any).randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function query(params: Record<string, string | number | undefined | null>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") searchParams.append(key, String(value));
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

export function getProfile(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/users/me");
}

export function syncProfile(input?: {
  ho_ten?: string;
  so_dien_thoai?: string;
  dia_chi?: string;
  mui_gio?: string;
  ngay_sinh?: string;
  thong_tin_suc_khoe?: UserHealthInfo | null;
}): Promise<UserProfile> {
  return apiFetch<UserProfile>("/users/me/sync", { method: "POST", body: input ?? {} });
}

export function updateProfile(input: {
  ho_ten?: string;
  so_dien_thoai?: string | null;
  dia_chi?: string | null;
  mui_gio?: string;
  ngay_sinh?: string;
  thong_tin_suc_khoe?: UserHealthInfo | null;
}): Promise<UserProfile> {
  return apiFetch<UserProfile>("/users/me", { method: "PATCH", body: input });
}

export function requestVerificationEmail(): Promise<{ sent: boolean; reason?: string }> {
  return apiFetch<{ sent: boolean; reason?: string }>("/users/me/send-verification-email", {
    method: "POST",
    body: {},
  });
}

export function updateNotificationSettings(input: {
  snoozeMinutes?: number;
  snoozeMax?: number;
}): Promise<{ tuy_chon: UserPreferences | null }> {
  return apiFetch("/users/me/notification-settings", { method: "PATCH", body: input });
}

export function listMedications(status: MedicationStatus, ownerId?: string): Promise<Medication[]> {
  return apiFetch<Medication[]>(`/medications${query({ status, ownerId })}`);
}

export function getMedication(id: string): Promise<Medication> {
  return apiFetch<Medication>(`/medications/${id}`);
}

export function createMedication(input: MedicationInput): Promise<Medication> {
  return apiFetch<Medication>("/medications", { method: "POST", body: input });
}

export interface MedicationUpdate {
  ten_thuoc?: string;
  anh_url?: string;
  lieu_luong?: string;
  huong_dan?: string;
  ngay_bat_dau?: string;
  ngay_ket_thuc?: string | null;
}

export function updateMedication(id: string, input: MedicationUpdate): Promise<Medication> {
  return apiFetch<Medication>(`/medications/${id}`, { method: "PATCH", body: input });
}

export function discontinueMedication(
  id: string,
  reason?: string,
): Promise<{ id: string; trang_thai: MedicationStatus; removedFutureDoses: number }> {
  return apiFetch(`/medications/${id}/discontinue`, {
    method: "POST",
    body: reason ? { ly_do_khong_uong: reason } : {},
  });
}

export function addSchedule(
  medicationId: string,
  input: { gio_uong: string; quy_tac_lap?: string; hieu_luc_tu?: string; hieu_luc_den?: string | null },
): Promise<MedicationSchedule> {
  return apiFetch<MedicationSchedule>(`/medications/${medicationId}/schedules`, {
    method: "POST",
    body: input,
  });
}

export function removeSchedule(scheduleId: string): Promise<{ id: string; trang_thai: string; removedFutureDoses: number }> {
  return apiFetch(`/medications/schedules/${scheduleId}`, { method: "DELETE" });
}

export function updateSchedule(
  scheduleId: string,
  input: { gio_uong: string; quy_tac_lap?: string; hieu_luc_tu: string; hieu_luc_den?: string | null },
): Promise<MedicationSchedule & { regeneratedDoses: number }> {
  return apiFetch(`/medications/schedules/${scheduleId}`, { method: "PUT", body: input });
}

export function getTodayDoses(): Promise<TodayDoses> {
  return apiFetch<TodayDoses>("/doses/today");
}

export function getDosesByDate(date: string, ownerId?: string): Promise<DayDoses> {
  return apiFetch<DayDoses>(`/doses${query({ date, ownerId })}`);
}

export function getDoseRange(from: string, to: string, ownerId?: string): Promise<DoseRange> {
  return apiFetch<DoseRange>(`/doses/range${query({ from, to, ownerId })}`);
}

export function getDose(id: string): Promise<DoseWithMedication> {
  return apiFetch<DoseWithMedication>(`/doses/${id}`);
}

export function confirmDose(id: string, clientRequestId: string): Promise<Dose> {
  return apiFetch<Dose>(`/doses/${id}/confirm`, { method: "POST", body: { client_request_id: clientRequestId } });
}

export function snoozeDose(id: string): Promise<Dose> {
  return apiFetch<Dose>(`/doses/${id}/snooze`, { method: "POST", body: {} });
}

export function cannotTakeDose(id: string, reason: string): Promise<Dose> {
  return apiFetch<Dose>(`/doses/${id}/cannot-take`, { method: "POST", body: { ly_do_khong_uong: reason } });
}

export function registerDevice(input: {
  fcm_token: string;
  nen_tang: "android" | "ios" | "web";
  trinh_duyet?: string;
}): Promise<{ id: string; nen_tang: string }> {
  return apiFetch("/users/devices/register", { method: "POST", body: input });
}

export function unregisterDevice(fcmToken: string): Promise<{ removed: boolean }> {
  return apiFetch("/users/devices/unregister", { method: "DELETE", body: { fcm_token: fcmToken } });
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function imageMimeFromName(name: string): string {
  const ext = (name.split(".").pop() || "jpg").toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

/**
 * Tải ảnh thuốc lên backend (lưu cục bộ), trả về URL công khai.
 * Không dùng Firebase Storage để tránh lỗi bucket/rules trên môi trường dev.
 *
 * Expo SDK 58 dùng fetch mới của Expo. Fetch này không nhận FormData part dạng
 * `{ uri, name, type }` của React Native (lỗi "Unsupported FormDataPart
 * implementation"), nên trên native ta đọc file bằng expo-file-system và gửi
 * một Blob-like object có `bytes()`.
 */
export async function uploadMedicationImage(localUri: string): Promise<string> {
  const form = new FormData();
  if (Platform.OS === "web") {
    const response = await fetch(localUri);
    if (!response.ok) throw new Error("Không đọc được file ảnh để tải lên.");
    const blob = await response.blob();
    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error("Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn 8MB.");
    }
    const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    form.append("file", blob, `medication.${ext}`);
  } else {
    const file = new File(localUri);
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error("Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn 8MB.");
    }
    const name = file.name || `medication-${Date.now()}.jpg`;
    const type = file.type || imageMimeFromName(name);
    form.append("file", { name, type, bytes: () => file.bytes() } as any);
  }

  const token = await getIdToken();
  const response = await fetch(`${API_BASE}/uploads/medication-image`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  const json = (await response.json().catch(() => null)) as any;
  if (!response.ok || !json?.success) {
    throw new Error(json?.error?.message || "Không tải ảnh lên được. Vui lòng thử lại.");
  }
  return String(json.data.url);
}

export interface HistoryQuery {
  from?: string;
  to?: string;
  medicationId?: string;
  ownerId?: string;
  page?: number;
  pageSize?: number;
}

export function getHistory(params: HistoryQuery): Promise<HistoryPage> {
  return apiFetch<HistoryPage>(`/history${query({ ...params })}`);
}

export interface HealthLogQuery {
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export function getHealthLogs(params: HealthLogQuery = {}): Promise<HealthLogPage> {
  return apiFetch<HealthLogPage>(`/health-logs${query({ ...params })}`);
}

export function answerHealthLog(
  id: string,
  input: { cau_tra_loi: HealthAnswer; ghi_chu_tra_loi?: string | null },
): Promise<HealthLogItem> {
  return apiFetch<HealthLogItem>(`/health-logs/${id}`, { method: "PATCH", body: input });
}

export function getNotificationHistory(
  params: { page?: number; pageSize?: number } = {},
): Promise<NotificationHistoryPage> {
  return apiFetch<NotificationHistoryPage>(`/notifications${query({ ...params })}`);
}

export function sendTestPush(): Promise<{
  sent: number;
  failed: number;
  /** Có thể thiếu ở backend cũ; luôn tính dự phòng `sent + failed`. */
  total?: number;
  message: string;
  errors?: { token: string; error: string }[];
}> {
  return apiFetch("/notifications/test", { method: "POST", body: {} });
}

export function createFamilyInvite(): Promise<FamilyInviteCreated> {
  return apiFetch<FamilyInviteCreated>("/family/invites", { method: "POST", body: {} });
}

export function acceptFamilyInvite(
  code: string,
): Promise<{
  id: string;
  chu_so_huu: { id: string; ho_ten: string | null };
  quyen: FamilyPermissions;
  thoi_gian_ket_noi: string;
}> {
  return apiFetch<{
    id: string;
    chu_so_huu: { id: string; ho_ten: string | null };
    quyen: FamilyPermissions;
    thoi_gian_ket_noi: string;
  }>(`/family/invites/${code}/accept`, { method: "POST", body: {} });
}

export function listFamilyConnections(): Promise<FamilyConnectionItem[]> {
  return apiFetch<FamilyConnectionItem[]>("/family/connections");
}

/** Cảnh báo bỏ lỡ thuốc mà người thân đã nhận (kể cả khi push thất bại). */
export function getFamilyAlerts(): Promise<FamilyAlertItem[]> {
  return apiFetch<FamilyAlertItem[]>("/family/alerts");
}

export function updateFamilyPermissions(
  connectionId: string,
  permissions: { xem_lich?: boolean; quan_ly_thuoc?: boolean; canh_bao_nguoi_than?: boolean },
): Promise<{ id: string; quyen: FamilyPermissions }> {
  return apiFetch(`/family/connections/${connectionId}/permissions`, { method: "PATCH", body: permissions });
}

export function revokeFamilyConnection(connectionId: string): Promise<{ id: string; trang_thai: string }> {
  return apiFetch(`/family/connections/${connectionId}`, { method: "DELETE" });
}

export function getAdminSummary(): Promise<AdminSummary> {
  return apiFetch<AdminSummary>("/admin/summary");
}

export function getAdminUsers(params: { q?: string; page?: number; pageSize?: number }): Promise<AdminUserPage> {
  return apiFetch<AdminUserPage>(`/admin/users${query(params)}`);
}

export function setAdminUserDisabled(id: string, disabled: boolean): Promise<{ id: string; disabled: boolean }> {
  return apiFetch(`/admin/users/${id}/status`, { method: "PATCH", body: { disabled } });
}

export function setAdminUserRole(id: string, role: UserRole): Promise<{ id: string; vai_tro: UserRole }> {
  return apiFetch(`/admin/users/${id}/role`, { method: "PATCH", body: { vai_tro: role } });
}

export function deleteAdminUser(id: string): Promise<{ id: string; deleted: true }> {
  return apiFetch(`/admin/users/${id}`, { method: "DELETE" });
}

export function getAdminNotifications(limit = 20): Promise<AdminFailedNotification[]> {
  return apiFetch<AdminFailedNotification[]>(`/admin/notifications${query({ limit })}`);
}

export function getAdminAuditLogs(limit = 20): Promise<AdminAuditItem[]> {
  return apiFetch<AdminAuditItem[]>(`/admin/audit-logs${query({ limit })}`);
}

export function getAdminDevices(limit = 30): Promise<AdminDeviceItem[]> {
  return apiFetch<AdminDeviceItem[]>(`/admin/devices${query({ limit })}`);
}
