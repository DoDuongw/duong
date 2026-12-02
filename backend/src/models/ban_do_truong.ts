/**
 * Bản đồ tên kỹ thuật hiện có trong MongoDB -> tên tiếng Việt dùng trong code/API.
 *
 * Mục đích: giữ nguyên dữ liệu và collection thật trong MongoDB, nhưng code/API
 * dùng tên dễ đọc. Mongoose alias + `translateAliases` sẽ dịch tự động.
 *
 * KHÔNG đổi: _id, createdAt, updatedAt, __v, firebase_uid, fcm_token,
 * code_hash, client_request_id, event_key và các giá trị enum.
 */

export const MODEL_TO_COLLECTION: Record<string, string> = {
  NguoiDung: 'users',
  Thuoc: 'medications',
  LichUongThuoc: 'medicationschedules',
  LanUongThuoc: 'doseoccurrences',
  NhatKySucKhoe: 'healthlogs',
  KetNoiNguoiThan: 'familyconnections',
  LoiMoiNguoiThan: 'familyinvites',
  ThietBi: 'devices',
  NhatKyThongBao: 'notificationlogs',
  LichSuThongBao: 'notificationhistories',
  NhatKyHeThong: 'auditlogs',
  PhienBanLich: 'scheduleversions',
};

export const COLLECTION_TO_MODEL: Record<string, string> = Object.fromEntries(
  Object.entries(MODEL_TO_COLLECTION).map(([model, collection]) => [collection, model]),
);

/** Tên collection tiếng Việt sẽ dùng sau khi migration. */
export const MODEL_TO_VI_COLLECTION: Record<string, string> = {
  NguoiDung: 'nguoi_dung',
  Thuoc: 'thuoc',
  LichUongThuoc: 'lich_uong_thuoc',
  LanUongThuoc: 'lan_uong_thuoc',
  NhatKySucKhoe: 'nhat_ky_suc_khoe',
  KetNoiNguoiThan: 'ket_noi_nguoi_than',
  LoiMoiNguoiThan: 'loi_moi_nguoi_than',
  ThietBi: 'thiet_bi',
  NhatKyThongBao: 'nhat_ky_thong_bao',
  LichSuThongBao: 'lich_su_thong_bao',
  NhatKyHeThong: 'nhat_ky_he_thong',
  PhienBanLich: 'phien_ban_lich',
};

export const OLD_TO_NEW_COLLECTION: Record<string, string> = Object.fromEntries(
  Object.entries(MODEL_TO_COLLECTION).map(([model, collection]) => [
    collection,
    MODEL_TO_VI_COLLECTION[model],
  ]),
);

export const FIELD_MAP: Record<string, Record<string, string>> = {
  users: {
    phone: 'so_dien_thoai',
    display_name: 'ho_ten',
    address: 'dia_chi',
    timezone: 'mui_gio',
    preferences: 'tuy_chon',
    health_info: 'thong_tin_suc_khoe',
    role: 'vai_tro',
    disabled_at: 'thoi_gian_vo_hieu_hoa',
    date_of_birth: 'ngay_sinh',
    email_verified_at: 'thoi_gian_xac_minh_email',
  },
  user_health_info: {
    weight_kg: 'can_nang_kg',
    height_cm: 'chieu_cao_cm',
    blood_pressure: 'huyet_ap',
    heart_rate: 'nhip_tim',
    blood_sugar: 'duong_huyet',
    notes: 'ghi_chu',
    updated_at: 'cap_nhat_luc',
  },
  medications: {
    user_id: 'nguoi_dung_id',
    name: 'ten_thuoc',
    image_url: 'anh_url',
    dosage_text: 'lieu_luong',
    instructions: 'huong_dan',
    start_date: 'ngay_bat_dau',
    end_date: 'ngay_ket_thuc',
    status: 'trang_thai',
    created_by: 'nguoi_tao_id',
    updated_by: 'nguoi_cap_nhat_id',
  },
  medicationschedules: {
    medication_id: 'thuoc_id',
    user_id: 'nguoi_dung_id',
    time_of_day: 'gio_uong',
    recurrence_rule: 'quy_tac_lap',
    effective_from: 'hieu_luc_tu',
    effective_to: 'hieu_luc_den',
    status: 'trang_thai',
    current_version: 'phien_ban_hien_tai',
  },
  doseoccurrences: {
    schedule_id: 'lich_uong_thuoc_id',
    medication_id: 'thuoc_id',
    user_id: 'nguoi_dung_id',
    scheduled_at: 'thoi_gian_du_kien',
    reminded_at: 'thoi_gian_nhac',
    status: 'trang_thai',
    confirmed_at: 'thoi_gian_xac_nhan',
    is_late_confirmation: 'xac_nhan_tre',
    cannot_take_reason: 'ly_do_khong_uong',
    snoozed_until: 'hoan_den',
    snooze_count: 'so_lan_hoan',
    schedule_version: 'phien_ban_lich',
  },
  healthlogs: {
    user_id: 'nguoi_dung_id',
    dose_id: 'lan_uong_thuoc_id',
    medication_id: 'thuoc_id',
    medication_name: 'ten_thuoc',
    kind: 'loai',
    scheduled_at: 'thoi_gian_du_kien',
    confirmed_at: 'thoi_gian_xac_nhan',
    asked_at: 'thoi_gian_hoi',
    question: 'cau_hoi',
    answer: 'cau_tra_loi',
    answer_note: 'ghi_chu_tra_loi',
    answered_at: 'thoi_gian_tra_loi',
  },
  familyconnections: {
    owner_id: 'chu_so_huu_id',
    relative_id: 'nguoi_than_id',
    invite_id: 'loi_moi_id',
    status: 'trang_thai',
    permissions: 'quyen',
    connected_at: 'thoi_gian_ket_noi',
    revoked_at: 'thoi_gian_huy',
  },
  familyconnection_permissions: {
    view_schedule: 'xem_lich',
    manage_medication: 'quan_ly_thuoc',
    relative_alerts: 'canh_bao_nguoi_than',
  },
  familyinvites: {
    owner_id: 'chu_so_huu_id',
    expires_at: 'het_han_luc',
    status: 'trang_thai',
  },
  devices: {
    user_id: 'nguoi_dung_id',
    platform: 'nen_tang',
    user_agent: 'trinh_duyet',
    notifications_enabled: 'bat_thong_bao',
    last_seen_at: 'lan_cuoi_thay',
    status: 'trang_thai',
  },
  notificationlogs: {
    dose_id: 'lan_uong_thuoc_id',
    device_id: 'thiet_bi_id',
    channel: 'kenh',
    kind: 'loai',
    sent_at: 'gui_luc',
    status: 'trang_thai',
    error: 'loi',
  },
  notificationhistories: {
    user_id: 'nguoi_dung_id',
    dose_id: 'lan_uong_thuoc_id',
    kind: 'loai',
    title: 'tieu_de',
    body: 'noi_dung',
    data: 'du_lieu',
    status: 'trang_thai',
    error: 'loi',
    sent_at: 'gui_luc',
  },
  auditlogs: {
    user_id: 'nguoi_dung_id',
    entity: 'doi_tuong',
    entity_id: 'doi_tuong_id',
    action: 'hanh_dong',
    details: 'chi_tiet',
  },
  scheduleversions: {
    schedule_id: 'lich_uong_thuoc_id',
    version: 'phien_ban',
    snapshot: 'anh_chup',
    changed_by: 'nguoi_thay_doi_id',
  },
};

/** Dịch object từ tên tiếng Việt sang tên field thật trong MongoDB. */
export function toDbFields<T extends Record<string, unknown>>(input: T, schemaKey: string): T {
  const map = FIELD_MAP[schemaKey] ?? {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const dbKey = Object.entries(map).find(([, vn]) => vn === key)?.[0] ?? key;
    out[dbKey] = value;
  }
  return out as T;
}

/** Dịch object từ tên field thật trong MongoDB sang tên tiếng Việt. */
export function fromDbFields<T extends Record<string, unknown>>(input: T, schemaKey: string): T {
  const map = FIELD_MAP[schemaKey] ?? {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[map[key] ?? key] = value;
  }
  return out as T;
}
