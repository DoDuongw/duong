import { Schema, model, Document } from 'mongoose';
import { vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

/** Vai trò tài khoản: người dùng · quản lý vận hành · quản trị hệ thống */
export type UserRole = 'user' | 'manager' | 'admin';

export type GioiTinh = 'nam' | 'nu' | 'khac';

export interface UserHealthInfo {
  gioi_tinh: GioiTinh | null;
  can_nang_kg: number | null;
  chieu_cao_cm: number | null;
  huyet_ap: string | null;
  nhip_tim: number | null;
  duong_huyet: number | null;
  ghi_chu: string | null;
  cap_nhat_luc: Date | null;
}

export interface UserDoc extends Document {
  firebase_uid: string;
  so_dien_thoai: string | null;
  ho_ten: string | null;
  dia_chi: string | null;
  mui_gio: string;
  tuy_chon: Record<string, unknown> | null;
  /** Thông tin sức khỏe tự khai (không bắt buộc) */
  thong_tin_suc_khoe: UserHealthInfo | null;
  /**
   * 'user' = người dùng thường;
   * 'manager' = quản lý vận hành (xem dashboard, khóa/mở tài khoản người dùng);
   * 'admin' = quản trị hệ thống (toàn quyền khu vực /admin).
   */
  vai_tro: UserRole;
  /** null = đang hoạt động; có ngày = bị quản trị khóa (không đăng nhập/gọi API được) */
  thoi_gian_vo_hieu_hoa: Date | null;
  /** Ngày sinh (bắt buộc) */
  ngay_sinh: Date;
  /** null = chưa xác minh email; có ngày = đã xác minh email */
  thoi_gian_xac_minh_email: Date | null;
}

const healthInfoSchema = vnSchema<UserHealthInfo>(
  {
    gioi_tinh: { type: String, enum: ['nam', 'nu', 'khac'], default: null },
    can_nang_kg: { type: Number, default: null },
    chieu_cao_cm: { type: Number, default: null },
    huyet_ap: { type: String, default: null },
    nhip_tim: { type: Number, default: null },
    duong_huyet: { type: Number, default: null },
    ghi_chu: { type: String, default: null },
    cap_nhat_luc: { type: Date, default: null },
  },
  { _id: false },
  'user_health_info',
);

const userSchema = vnSchema<UserDoc>(
  {
    firebase_uid: { type: String, required: true, unique: true },
    so_dien_thoai: { type: String, default: null },
    ho_ten: { type: String, default: null },
    dia_chi: { type: String, default: null },
    mui_gio: { type: String, default: 'Asia/Ho_Chi_Minh' },
    tuy_chon: { type: Schema.Types.Mixed, default: null },
    thong_tin_suc_khoe: {
      type: healthInfoSchema,
      default: null,
    },
    vai_tro: {
      type: String,
      enum: ['user', 'manager', 'admin'],
      default: 'user',
    },
    thoi_gian_vo_hieu_hoa: { type: Date, default: null },
    ngay_sinh: { type: Date, required: true },
    thoi_gian_xac_minh_email: { type: Date, default: null },
  },
  { timestamps: true },
  'users',
);

export const NguoiDung = model<UserDoc>(
  'NguoiDung',
  userSchema,
  MODEL_TO_VI_COLLECTION.NguoiDung,
);
