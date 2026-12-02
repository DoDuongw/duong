import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface DeviceDoc extends Document {
  nguoi_dung_id: string;
  /** Giữ nguyên tên field thật (không đổi sang tiếng Việt). */
  fcm_token: string;
  nen_tang: 'web' | 'android' | 'ios';
  trinh_duyet: string | null;
  bat_thong_bao: boolean;
  lan_cuoi_thay: Date | null;
  trang_thai: 'active' | 'invalid';
}

const deviceSchema = vnSchema<DeviceDoc>(
  {
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    fcm_token: { type: String, required: true, unique: true },
    nen_tang: {
      type: String,
      enum: ['web', 'android', 'ios'],
      required: true,
    },
    trinh_duyet: { type: String, default: null },
    bat_thong_bao: { type: Boolean, default: true },
    lan_cuoi_thay: { type: Date, default: null },
    trang_thai: {
      type: String,
      enum: ['active', 'invalid'],
      default: 'active',
    },
  },
  { timestamps: true },
  'devices',
);

deviceSchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});

export const ThietBi = model<DeviceDoc>('ThietBi', deviceSchema, MODEL_TO_VI_COLLECTION.ThietBi);
