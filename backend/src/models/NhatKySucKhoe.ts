import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

/** Câu trả lời nhanh cho push hỏi thăm sức khỏe. */
type HealthAnswer = 'good' | 'tired' | 'dizzy' | 'unwell' | 'other';

/**
 * Nhật ký sức khỏe: mỗi push hỏi thăm sau khi uống thuốc được lưu thành một mục
 * để người dùng xem lại và trả lời cảm giác của mình.
 */
export interface HealthLogDoc extends Document {
  nguoi_dung_id: string;
  lan_uong_thuoc_id: string | null;
  thuoc_id: string | null;
  ten_thuoc: string | null;
  loai: 'wellness_check' | 'note';
  thoi_gian_du_kien: Date | null;
  thoi_gian_xac_nhan: Date | null;
  thoi_gian_hoi: Date;
  cau_hoi: string;
  cau_tra_loi: HealthAnswer | null;
  ghi_chu_tra_loi: string | null;
  thoi_gian_tra_loi: Date | null;
}

const healthLogSchema = vnSchema<HealthLogDoc>(
  {
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    lan_uong_thuoc_id: objectId({ ref: 'LanUongThuoc', default: null }),
    thuoc_id: objectId({ ref: 'Thuoc', default: null }),
    ten_thuoc: { type: String, default: null },
    loai: {
      type: String,
      enum: ['wellness_check', 'note'],
      required: true,
    },
    thoi_gian_du_kien: { type: Date, default: null },
    thoi_gian_xac_nhan: { type: Date, default: null },
    thoi_gian_hoi: { type: Date, required: true, index: true },
    cau_hoi: { type: String, required: true },
    cau_tra_loi: {
      type: String,
      enum: ['good', 'tired', 'dizzy', 'unwell', 'other', null],
      default: null,
    },
    ghi_chu_tra_loi: { type: String, default: null },
    thoi_gian_tra_loi: { type: Date, default: null },
  },
  { timestamps: false },
  'healthlogs',
);

// Index dùng tên path thật trong MongoDB để chắc chắn khớp index hiện có.
healthLogSchema.index({ nguoi_dung_id: 1, thoi_gian_hoi: -1 });
/** Mỗi lần uống chỉ có một mục hỏi thăm (idempotent khi cron chạy lại). */
healthLogSchema.index(
  { lan_uong_thuoc_id: 1 },
  { unique: true, partialFilterExpression: { lan_uong_thuoc_id: { $type: 'objectId' } } },
);

healthLogSchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});
healthLogSchema.virtual('thuoc', {
  ref: 'Thuoc',
  localField: 'thuoc_id',
  foreignField: '_id',
  justOne: true,
});
healthLogSchema.virtual('lan_uong_thuoc', {
  ref: 'LanUongThuoc',
  localField: 'lan_uong_thuoc_id',
  foreignField: '_id',
  justOne: true,
});

export const NhatKySucKhoe = model<HealthLogDoc>(
  'NhatKySucKhoe',
  healthLogSchema,
  MODEL_TO_VI_COLLECTION.NhatKySucKhoe,
);
