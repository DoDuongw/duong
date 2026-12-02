import { Schema, model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface AuditLogDoc extends Document {
  nguoi_dung_id: string;
  doi_tuong: string;
  doi_tuong_id: string;
  hanh_dong: string;
  chi_tiet: Record<string, unknown> | null;
}

const auditLogSchema = vnSchema<AuditLogDoc>(
  {
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    doi_tuong: { type: String, required: true },
    doi_tuong_id: objectId({ required: true }),
    hanh_dong: { type: String, required: true },
    chi_tiet: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
  'auditlogs',
);

auditLogSchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});

export const NhatKyHeThong = model<AuditLogDoc>(
  'NhatKyHeThong',
  auditLogSchema,
  MODEL_TO_VI_COLLECTION.NhatKyHeThong,
);
