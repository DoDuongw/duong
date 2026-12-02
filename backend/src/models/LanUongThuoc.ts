import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export type DoseStatus = 'pending' | 'confirmed' | 'overdue' | 'snoozed' | 'missed' | 'cannot_take';

export interface DoseOccurrenceDoc extends Document {
  lich_uong_thuoc_id: string;
  thuoc_id: string;
  nguoi_dung_id: string;
  thoi_gian_du_kien: Date;
  thoi_gian_nhac: Date | null;
  trang_thai: DoseStatus;
  thoi_gian_xac_nhan: Date | null;
  xac_nhan_tre: boolean;
  ly_do_khong_uong: string | null;
  hoan_den: Date | null;
  so_lan_hoan: number;
  phien_ban_lich: number;
  /** Giữ nguyên tên field thật (không đổi sang tiếng Việt). */
  client_request_id: string | null;
}

const doseSchema = vnSchema<DoseOccurrenceDoc>(
  {
    lich_uong_thuoc_id: objectId({
      ref: 'LichUongThuoc',
      required: true,
    }),
    thuoc_id: objectId({ ref: 'Thuoc', required: true }),
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true }),
    thoi_gian_du_kien: { type: Date, required: true },
    thoi_gian_nhac: { type: Date, default: null },
    trang_thai: {
      type: String,
      enum: ['pending', 'confirmed', 'overdue', 'snoozed', 'missed', 'cannot_take'],
      default: 'pending',
    },
    thoi_gian_xac_nhan: { type: Date, default: null },
    xac_nhan_tre: { type: Boolean, default: false },
    ly_do_khong_uong: { type: String, default: null },
    hoan_den: { type: Date, default: null },
    so_lan_hoan: { type: Number, default: 0 },
    phien_ban_lich: { type: Number, required: true, default: 1 },
    client_request_id: { type: String, default: null },
  },
  { timestamps: true },
  'doseoccurrences',
);

// Index dùng tên path thật trong MongoDB để chắc chắn khớp index hiện có.
doseSchema.index({ lich_uong_thuoc_id: 1, thoi_gian_du_kien: 1 }, { unique: true });
doseSchema.index({ nguoi_dung_id: 1, thoi_gian_du_kien: 1 });
doseSchema.index({ nguoi_dung_id: 1, trang_thai: 1 });

doseSchema.virtual('lich_uong_thuoc', {
  ref: 'LichUongThuoc',
  localField: 'lich_uong_thuoc_id',
  foreignField: '_id',
  justOne: true,
});
doseSchema.virtual('thuoc', {
  ref: 'Thuoc',
  localField: 'thuoc_id',
  foreignField: '_id',
  justOne: true,
});
doseSchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});

export const LanUongThuoc = model<DoseOccurrenceDoc>(
  'LanUongThuoc',
  doseSchema,
  MODEL_TO_VI_COLLECTION.LanUongThuoc,
);
