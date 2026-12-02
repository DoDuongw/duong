import { Schema, model, Document } from 'mongoose';
import { objectId, vnSchema } from './tro_giup_schema';
import { MODEL_TO_VI_COLLECTION } from './ban_do_truong';

/**
 * Lịch sử thông báo push theo người nhận.
 * Khác với `NhatKyThongBao` (dùng để chống trùng/gửi lại theo dose + kind),
 * mỗi bản ghi ở đây là một thông báo đã được tạo cho người dùng,
 * kèm tiêu đề/nội dung và trạng thái gửi để hiển thị trong tab "Thông báo".
 */
export interface NotificationHistoryDoc extends Document {
  nguoi_dung_id: string;
  /** Khóa sự kiện (thường là payload.tag) — chống ghi trùng khi retry/cron lặp. */
  event_key: string;
  lan_uong_thuoc_id: string | null;
  loai: string;
  tieu_de: string;
  noi_dung: string;
  du_lieu: Record<string, unknown> | null;
  trang_thai: 'sent' | 'failed' | 'expired';
  loi: string | null;
  gui_luc: Date;
}

const notificationHistorySchema = vnSchema<NotificationHistoryDoc>(
  {
    nguoi_dung_id: objectId({ ref: 'NguoiDung', required: true, index: true }),
    event_key: { type: String, required: true },
    lan_uong_thuoc_id: objectId({ ref: 'LanUongThuoc', default: null }),
    loai: { type: String, required: true },
    tieu_de: { type: String, required: true },
    noi_dung: { type: String, required: true },
    du_lieu: { type: Schema.Types.Mixed, default: null },
    trang_thai: {
      type: String,
      enum: ['sent', 'failed', 'expired'],
      required: true,
      default: 'sent',
    },
    loi: { type: String, default: null },
    gui_luc: { type: Date, required: true, index: true },
  },
  { timestamps: false },
  'notificationhistories',
);

// Index dùng tên path thật trong MongoDB để chắc chắn khớp index hiện có.
notificationHistorySchema.index({ nguoi_dung_id: 1, gui_luc: -1 });
notificationHistorySchema.index({ nguoi_dung_id: 1, event_key: 1 }, { unique: true });

notificationHistorySchema.virtual('nguoi_dung', {
  ref: 'NguoiDung',
  localField: 'nguoi_dung_id',
  foreignField: '_id',
  justOne: true,
});
notificationHistorySchema.virtual('lan_uong_thuoc', {
  ref: 'LanUongThuoc',
  localField: 'lan_uong_thuoc_id',
  foreignField: '_id',
  justOne: true,
});

export const LichSuThongBao = model<NotificationHistoryDoc>(
  'LichSuThongBao',
  notificationHistorySchema,
  MODEL_TO_VI_COLLECTION.LichSuThongBao,
);
