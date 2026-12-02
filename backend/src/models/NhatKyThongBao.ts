import { model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

export interface NotificationLogDoc extends Document {
  lan_uong_thuoc_id: string;
  thiet_bi_id: string | null;
  kenh: 'fcm' | 'in_app';
  loai: 'scheduled_reminder' | 'overdue' | 'snooze' | 'relative_alert' | 'wellness_check' | 'sync';
  gui_luc: Date;
  trang_thai: 'sent' | 'failed' | 'expired';
  loi: string | null;
}

const notificationLogSchema = vnSchema<NotificationLogDoc>(
  {
    lan_uong_thuoc_id: objectId({ ref: 'LanUongThuoc', required: true, index: true }),
    thiet_bi_id: objectId({ ref: 'ThietBi', default: null }),
    kenh: { type: String, enum: ['fcm', 'in_app'], required: true },
    loai: {
      type: String,
      enum: ['scheduled_reminder', 'overdue', 'snooze', 'relative_alert', 'wellness_check', 'sync'],
      required: true,
    },
    gui_luc: { type: Date, required: true },
    trang_thai: {
      type: String,
      enum: ['sent', 'failed', 'expired'],
      required: true,
    },
    loi: { type: String, default: null },
  },
  { timestamps: false },
  'notificationlogs',
);

notificationLogSchema.virtual('lan_uong_thuoc', {
  ref: 'LanUongThuoc',
  localField: 'lan_uong_thuoc_id',
  foreignField: '_id',
  justOne: true,
});
notificationLogSchema.virtual('thiet_bi', {
  ref: 'ThietBi',
  localField: 'thiet_bi_id',
  foreignField: '_id',
  justOne: true,
});

export const NhatKyThongBao = model<NotificationLogDoc>(
  'NhatKyThongBao',
  notificationLogSchema,
  MODEL_TO_VI_COLLECTION.NhatKyThongBao,
);
