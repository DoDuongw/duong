export type DoseStatus = 'pending' | 'snoozed' | 'confirmed' | 'cannot_take' | 'overdue' | 'missed';

export type UserRole = 'user' | 'manager' | 'admin';

export type MedicationStatus = 'active' | 'discontinued';

type ScheduleStatus = 'active' | 'archived';

export interface UserPreferences {
  fontScale?: 'sm' | 'md' | 'lg';
  snoozeMinutes?: number;
  snoozeMax?: number;
  [key: string]: unknown;
}

export type GioiTinh = 'nam' | 'nu' | 'khac';

export interface UserHealthInfo {
  gioi_tinh?: GioiTinh | null;
  can_nang_kg?: number | null;
  chieu_cao_cm?: number | null;
  huyet_ap?: string | null;
  nhip_tim?: number | null;
  duong_huyet?: number | null;
  ghi_chu?: string | null;
  cap_nhat_luc?: string | null;
}

export interface UserProfile {
  id: string;
  so_dien_thoai: string | null;
  ho_ten: string | null;
  dia_chi?: string | null;
  ngay_sinh?: string | null;
  mui_gio: string;
  tuy_chon: UserPreferences | null;
  thong_tin_suc_khoe?: UserHealthInfo | null;
  vai_tro?: UserRole;
  emailVerified?: boolean;
}

export interface MedicationSchedule {
  id: string;
  thuoc_id: string;
  gio_uong: string;
  quy_tac_lap: string;
  hieu_luc_tu: string;
  hieu_luc_den: string | null;
  trang_thai: ScheduleStatus;
  phien_ban_hien_tai: number;
}

export interface Medication {
  id: string;
  ten_thuoc: string;
  anh_url?: string | null;
  lieu_luong?: string | null;
  huong_dan?: string | null;
  ngay_bat_dau: string;
  ngay_ket_thuc?: string | null;
  trang_thai: MedicationStatus;
  schedules?: MedicationSchedule[];
}

export interface MedicationInput {
  ten_thuoc: string;
  anh_url?: string;
  lieu_luong?: string;
  huong_dan?: string;
  ngay_bat_dau: string;
  ngay_ket_thuc?: string;
  schedules?: { gio_uong: string; quy_tac_lap?: string }[];
}

export interface Dose {
  id: string;
  lich_uong_thuoc_id: string;
  thuoc_id: string;
  thoi_gian_du_kien: string;
  trang_thai: DoseStatus;
  thoi_gian_xac_nhan: string | null;
  xac_nhan_tre: boolean;
  ly_do_khong_uong: string | null;
  hoan_den: string | null;
  so_lan_hoan: number;
}

/** Tiến độ liệu trình của một thuốc: ngày thứ mấy, đã dùng bao lâu, còn lại bao nhiêu ngày. */
export interface TreatmentInfo {
  ngay_thu: number;
  tong_ngay: number | null;
  so_ngay_da_dung: number;
  con_lai_ngay: number | null;
  nhan: string;
}

/** Một dòng tóm tắt liệu trình của từng thuốc đang dùng (do GET /doses/today trả về). */
export interface TreatmentProgressItem extends TreatmentInfo {
  thuoc_id: string;
  ten_thuoc: string;
  ngay_bat_dau: string;
  ngay_ket_thuc: string | null;
}

export interface DoseWithMedication extends Dose {
  ten_thuoc: string | null;
  anh_url?: string | null;
  lieu_luong?: string | null;
  huong_dan?: string | null;
  canAct?: boolean;
  mui_gio?: string;
  lieu_trinh?: TreatmentInfo | null;
}

export interface TodayDoses {
  date: string;
  doses: DoseWithMedication[];
  lieu_trinh?: TreatmentProgressItem[];
  stats: { confirmed: number; remaining: number; total: number };
}

export interface DayDoses {
  date: string;
  doses: DoseWithMedication[];
}

export interface DoseRangeDay {
  date: string;
  total: number;
  confirmed: number;
  remaining: number;
  missed: number;
  cannotTake: number;
}

export interface DoseRange {
  from: string;
  to: string;
  days: DoseRangeDay[];
}

export interface HistoryItem extends Dose {
  ten_thuoc: string | null;
  thoi_gian_nhac: string | null;
}

export interface HistoryPage {
  items: HistoryItem[];
  page: number;
  pageSize: number;
  total: number;
}

/** Câu trả lời nhanh trong nhật ký sức khỏe. */
export type HealthAnswer = 'good' | 'tired' | 'dizzy' | 'unwell' | 'other';

/** Một mục nhật ký sức khỏe (push hỏi thăm sau khi uống thuốc). */
export interface HealthLogItem {
  id: string;
  lan_uong_thuoc_id: string | null;
  thuoc_id: string | null;
  ten_thuoc: string | null;
  loai: 'wellness_check' | 'note';
  thoi_gian_du_kien: string | null;
  thoi_gian_xac_nhan: string | null;
  thoi_gian_hoi: string;
  cau_hoi: string;
  cau_tra_loi: HealthAnswer | null;
  ghi_chu_tra_loi: string | null;
  thoi_gian_tra_loi: string | null;
}

export interface HealthLogPage {
  items: HealthLogItem[];
  page: number;
  pageSize: number;
  total: number;
}

/** Loại push đã gửi cho người dùng. */
type NotificationKind =
  | 'scheduled_reminder'
  | 'overdue'
  | 'snooze'
  | 'relative_alert'
  | 'wellness_check'
  | 'sync';

/** Một thông báo push người dùng đã nhận (tab "Thông báo"). */
export interface NotificationHistoryItem {
  id: string;
  lan_uong_thuoc_id: string | null;
  loai: NotificationKind | string;
  tieu_de: string;
  noi_dung: string;
  du_lieu: Record<string, unknown> | null;
  gui_luc: string;
  trang_thai: 'sent' | 'failed' | 'expired';
  loi: string | null;
}

export interface NotificationHistoryPage {
  items: NotificationHistoryItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface FamilyPermissions {
  xem_lich: boolean;
  quan_ly_thuoc: boolean;
  canh_bao_nguoi_than: boolean;
}

export interface FamilyConnectionItem {
  id: string;
  role: 'owner' | 'relative';
  user: { id: string; ho_ten: string | null; so_dien_thoai: string | null; mui_gio: string | null };
  quyen: FamilyPermissions;
  thoi_gian_ket_noi: string;
}

export interface FamilyInviteCreated {
  code: string;
  het_han_luc: string;
}

export interface FamilyAlertItem {
  id: string;
  lan_uong_thuoc_id: string;
  chu_so_huu_id: string;
  ownerName: string;
  ownerTimezone: string;
  ten_thuoc: string;
  anh_url?: string | null;
  thoi_gian_du_kien: string;
  trang_thai: string;
  ly_do_khong_uong: string | null;
  gui_luc: string;
  deliveryStatus: 'sent' | 'failed' | 'expired';
  deliveryError: string | null;
}

export interface AdminSummary {
  users: number;
  disabledUsers: number;
  activeMedications: number;
  doses24h: number;
  confirmed24h: number;
  activeConnections: number;
  activeDevices: number;
  failedNotifications24h: number;
}

export interface AdminUserItem {
  id: string;
  ho_ten: string | null;
  vai_tro: UserRole;
  disabled: boolean;
  createdAt: string;
}

export interface AdminUserPage {
  items: AdminUserItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface AdminFailedNotification {
  loai: string;
  kenh: string;
  /** Nhãn lỗi kỹ thuật đã tổng hợp, không gắn với người nhận cụ thể. */
  loi: string;
  errorCode: string | null;
  count: number;
}

export interface AdminAuditItem {
  id: string;
  hanh_dong: string;
  createdAt: string;
}

export interface AdminDeviceItem {
  id: string;
  userId: string;
  userName: string | null;
  userPhone: string | null;
  nen_tang: string;
  trinh_duyet: string | null;
  trang_thai: string;
  bat_thong_bao: boolean;
  lan_cuoi_thay: string | null;
  createdAt: string;
}
