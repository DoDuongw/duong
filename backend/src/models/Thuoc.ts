import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface MedicationDoc extends Document {
  nguoi_dung_id: string;
  ten_thuoc: string;
  anh_url: string | null;
  lieu_luong: string | null;
  huong_dan: string | null;
  ngay_bat_dau: string;
  ngay_ket_thuc: string | null;
  trang_thai: 'active' | 'discontinued';
  nguoi_tao_id: string;
  nguoi_cap_nhat_id: string | null;
}

const medicationSchema = vnSchema<MedicationDoc>(
  {
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    ten_thuoc: { type: String, required: true, maxlength: 200 },
    anh_url: { type: String, default: null },
    lieu_luong: { type: String, default: null },
    huong_dan: { type: String, default: null },
    ngay_bat_dau: { type: String, required: true },
    ngay_ket_thuc: { type: String, default: null },
    trang_thai: {
      type: String,
      enum: ['active', 'discontinued'],
      default: 'active',
    },
    nguoi_tao_id: objectId({ ref: 'NguoiDung', required: true }),
    nguoi_cap_nhat_id: objectId({ ref: 'NguoiDung', default: null }),
  },
  { timestamps: true },
  'medications',
);

medicationSchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});
medicationSchema.virtual('nguoi_tao', {
  ref: 'NguoiDung',
  localField: 'nguoi_tao_id',
  foreignField: '_id',
  justOne: true,
});
medicationSchema.virtual('nguoi_cap_nhat', {
  ref: 'NguoiDung',
  localField: 'nguoi_cap_nhat_id',
  foreignField: '_id',
  justOne: true,
});

export const Thuoc = model<MedicationDoc>('Thuoc', medicationSchema, MODEL_TO_VI_COLLECTION.Thuoc);
