import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface FamilyPermissions {
  xem_lich: boolean;
  quan_ly_thuoc: boolean;
  canh_bao_nguoi_than: boolean;
}

export interface FamilyConnectionDoc extends Document {
  chu_so_huu_id: string;
  nguoi_than_id: string;
  loi_moi_id: string;
  trang_thai: 'active' | 'revoked';
  quyen: FamilyPermissions;
  thoi_gian_ket_noi: Date;
  thoi_gian_huy: Date | null;
}

const permissionsSchema = vnSchema<FamilyPermissions>(
  {
    xem_lich: { type: Boolean, default: true },
    quan_ly_thuoc: { type: Boolean, default: false },
    // Nhận thông báo khi chủ hồ sơ bỏ lỡ thuốc (NOTIFICATION_PLAN §3.4) — mặc định bật
    canh_bao_nguoi_than: { type: Boolean, default: true },
  },
  { _id: false },
  'familyconnection_permissions',
);

const familyConnectionSchema = vnSchema<FamilyConnectionDoc>(
  {
    chu_so_huu_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    nguoi_than_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    loi_moi_id: objectId({ ref: 'LoiMoiNguoiThan', required: true }),
    trang_thai: {
      type: String,
      enum: ['active', 'revoked'],
      default: 'active',
    },
    quyen: {
      type: permissionsSchema,
      required: true,
      default: () => ({ xem_lich: true, quan_ly_thuoc: false, canh_bao_nguoi_than: true }),
    },
    thoi_gian_ket_noi: { type: Date, required: true },
    thoi_gian_huy: { type: Date, default: null },
  },
  { timestamps: true },
  'familyconnections',
);

// Index dùng tên path thật trong MongoDB để chắc chắn khớp index hiện có.
familyConnectionSchema.index(
  { chu_so_huu_id: 1, nguoi_than_id: 1 },
  { unique: true, partialFilterExpression: { trang_thai: 'active' } },
);

familyConnectionSchema.virtual('chu_so_huu', {
  ref: 'NguoiDung',
  localField: 'chu_so_huu_id',
  foreignField: '_id',
  justOne: true,
});
familyConnectionSchema.virtual('nguoi_than', {
  ref: 'NguoiDung',
  localField: 'nguoi_than_id',
  foreignField: '_id',
  justOne: true,
});
familyConnectionSchema.virtual('loi_moi', {
  ref: 'LoiMoiNguoiThan',
  localField: 'loi_moi_id',
  foreignField: '_id',
  justOne: true,
});

export const KetNoiNguoiThan = model<FamilyConnectionDoc>(
  'KetNoiNguoiThan',
  familyConnectionSchema,
  MODEL_TO_VI_COLLECTION.KetNoiNguoiThan,
);
