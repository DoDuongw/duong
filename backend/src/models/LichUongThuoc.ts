import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface ScheduleDoc extends Document {
  thuoc_id: string;
  nguoi_dung_id: string;
  gio_uong: string;
  quy_tac_lap: string;
  hieu_luc_tu: string;
  hieu_luc_den: string | null;
  trang_thai: 'active' | 'archived';
  phien_ban_hien_tai: number;
}

const scheduleSchema = vnSchema<ScheduleDoc>(
  {
    thuoc_id: objectId({ ref: 'Thuoc', required: true, index: true }),
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    gio_uong: { type: String, required: true },
    quy_tac_lap: { type: String, required: true, default: 'daily' },
    hieu_luc_tu: { type: String, required: true },
    hieu_luc_den: { type: String, default: null },
    trang_thai: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
    },
    phien_ban_hien_tai: { type: Number, default: 1 },
  },
  { timestamps: true },
  'medicationschedules',
);

// Index dùng tên path thật trong MongoDB để chắc chắn khớp index hiện có.
scheduleSchema.index({ nguoi_dung_id: 1, trang_thai: 1, hieu_luc_tu: 1 });

scheduleSchema.virtual('thuoc', {
  ref: 'Thuoc',
  localField: 'thuoc_id',
  foreignField: '_id',
  justOne: true,
});
scheduleSchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});

export const LichUongThuoc = model<ScheduleDoc>(
  'LichUongThuoc',
  scheduleSchema,
  MODEL_TO_VI_COLLECTION.LichUongThuoc,
);
