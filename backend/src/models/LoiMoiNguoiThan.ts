import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface FamilyInviteDoc extends Document {
  chu_so_huu_id: string;
  /** Giữ nguyên tên field thật (không đổi sang tiếng Việt). */
  code_hash: string;
  het_han_luc: Date;
  trang_thai: 'pending' | 'accepted' | 'revoked' | 'expired';
}

const familyInviteSchema = vnSchema<FamilyInviteDoc>(
  {
    chu_so_huu_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    code_hash: { type: String, required: true, unique: true },
    het_han_luc: { type: Date, required: true },
    trang_thai: {
      type: String,
      enum: ['pending', 'accepted', 'revoked', 'expired'],
      default: 'pending',
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
  'familyinvites',
);

familyInviteSchema.virtual('chu_so_huu', {
  ref: 'NguoiDung',
  localField: 'chu_so_huu_id',
  foreignField: '_id',
  justOne: true,
});

export const LoiMoiNguoiThan = model<FamilyInviteDoc>(
  'LoiMoiNguoiThan',
  familyInviteSchema,
  MODEL_TO_VI_COLLECTION.LoiMoiNguoiThan,
);
