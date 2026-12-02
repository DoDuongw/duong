import { Schema, model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface ScheduleVersionDoc extends Document {
  lich_uong_thuoc_id: string;
  phien_ban: number;
  anh_chup: Record<string, unknown>;
  nguoi_thay_doi_id: string;
}

const scheduleVersionSchema = vnSchema<ScheduleVersionDoc>(
  {
    lich_uong_thuoc_id: objectId({
      ref: 'LichUongThuoc',
      required: true,
    }),
    phien_ban: { type: Number, required: true },
    anh_chup: { type: Schema.Types.Mixed, required: true },
    nguoi_thay_doi_id: objectId({ ref: 'NguoiDung', required: true }),
  },
  { timestamps: { createdAt: true, updatedAt: false } },
  'scheduleversions',
);

// Index dùng tên path thật trong MongoDB để chắc chắn khớp index hiện có.
scheduleVersionSchema.index({ lich_uong_thuoc_id: 1, phien_ban: 1 }, { unique: true });

scheduleVersionSchema.virtual('lich_uong_thuoc', {
  ref: 'LichUongThuoc',
  localField: 'lich_uong_thuoc_id',
  foreignField: '_id',
  justOne: true,
});
scheduleVersionSchema.virtual('nguoi_thay_doi', {
  ref: 'NguoiDung',
  localField: 'nguoi_thay_doi_id',
  foreignField: '_id',
  justOne: true,
});

export const PhienBanLich = model<ScheduleVersionDoc>(
  'PhienBanLich',
  scheduleVersionSchema,
  MODEL_TO_VI_COLLECTION.PhienBanLich,
);
