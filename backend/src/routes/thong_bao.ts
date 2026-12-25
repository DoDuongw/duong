import { Router, Request, Response, NextFunction } from 'express';
import { LichSuThongBao } from '../models/LichSuThongBao';
import { NhatKyThongBao } from '../models/NhatKyThongBao';
import { LanUongThuoc } from '../models/LanUongThuoc';
import { Thuoc } from '../models/Thuoc';
import { ThietBi } from '../models/ThietBi';
import { firebasePushSender } from '../services/dich_vu_thong_bao';
import { ok } from '../middlewares/xu_ly_loi';
import { currentUserId, currentTimezone, requireAuthMiddleware } from '../middlewares/xac_thuc';
import { treatmentSuffix } from '../utils/lieu_trinh';

const router = Router();
router.use(requireAuthMiddleware);

interface NotificationItem {
  id: string;
  lan_uong_thuoc_id: string | null;
  loai: string;
  tieu_de: string;
  noi_dung: string;
  du_lieu: Record<string, unknown> | null;
  gui_luc: string;
  trang_thai: 'sent' | 'failed' | 'expired';
  loi: string | null;
}

function historyToJson(item: any): NotificationItem {
  return {
    id: String(item._id),
    lan_uong_thuoc_id: item.lan_uong_thuoc_id ? String(item.lan_uong_thuoc_id) : null,
    loai: item.loai,
    tieu_de: item.tieu_de,
    noi_dung: item.noi_dung,
    du_lieu: item.du_lieu ?? null,
    gui_luc: item.gui_luc.toISOString(),
    trang_thai: item.trang_thai ?? 'sent',
    loi: item.loi ?? null,
  };
}

function formatTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Tái tạo nội dung cho các NhatKyThongBao cũ (trước khi có LichSuThongBao),
 * để tab "Thông báo" vẫn có dữ liệu lịch sử.
 */
function legacyToJson(
  log: any,
  dose: any,
  medication: any,
  timezone: string,
): NotificationItem | null {
  const name = medication?.ten_thuoc ?? 'Thuốc';
  const time = dose?.thoi_gian_du_kien ? formatTime(dose.thoi_gian_du_kien, timezone) : '';
  const dosage = medication?.lieu_luong ? ` — ${medication.lieu_luong}` : '';
  const instructions = medication?.huong_dan ? ` (${medication.huong_dan})` : '';
  // progress: nhãn "Ngày thứ X/Y" để thông báo cũ cũng hiển thị tiến độ liệu trình
  const progress = treatmentSuffix(medication, dose?.thoi_gian_du_kien ?? new Date(), timezone);

  let title = 'Thông báo';
  let body = '';
  switch (log.loai) {
    case 'scheduled_reminder':
      title = 'Đến giờ uống thuốc';
      body = `${name}${time ? ` — ${time}` : ''}${dosage}${instructions}${progress}`;
      break;
    case 'overdue':
      title = 'Quá giờ uống thuốc';
      body = `Bạn chưa xác nhận đã uống ${name}.${progress}`;
      break;
    case 'snooze':
      title = 'Nhắc lại: uống thuốc';
      body = `Đến giờ uống lại ${name}.${progress}`;
      break;
    case 'wellness_check':
      title = 'Hỏi thăm sức khỏe';
      body = `Bạn cảm thấy thế nào sau khi uống ${name}? Hãy theo dõi sức khỏe và báo cho người thân nếu thấy bất thường.`;
      break;
    default:
      // relative_alert thuộc về người thân, không phải lịch sử của chủ hồ sơ.
      return null;
  }

  return {
    id: String(log._id),
    lan_uong_thuoc_id: log.lan_uong_thuoc_id ? String(log.lan_uong_thuoc_id) : null,
    loai: log.loai,
    tieu_de: title,
    noi_dung: body,
    du_lieu: log.lan_uong_thuoc_id ? { type: log.loai, doseId: String(log.lan_uong_thuoc_id) } : null,
    gui_luc: log.gui_luc.toISOString(),
    trang_thai: log.trang_thai === 'sent' ? 'sent' : log.trang_thai === 'expired' ? 'expired' : 'failed',
    loi: log.loi ?? null,
  };
}

/**
 * GET /notifications — lịch sử push của chính người dùng.
 * Kết hợp bảng lịch sử mới và NhatKyThongBao cũ (tái tạo nội dung) để
 * không bị trống với dữ liệu phát sinh trước khi nâng cấp.
 * Query: `page`, `pageSize`.
 */
// GET /api/v1/notifications: lịch sử thông báo push của chính người dùng (mới + legacy), phân trang; requireAuthMiddleware; quyền: chủ tài khoản
// Endpoint GET /: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Lấy userId/timezone từ token, giới hạn pageSize tối đa 50
    const userId = currentUserId(req);
    const timezone = currentTimezone(req);
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20)));

    // Truy vấn LichSuThongBao của chính userId và lập khóa (doseId:loai) để chống trùng với dữ liệu cũ
    // Không dùng lean(): lean trả tên field thật và bỏ qua alias/toJSON transform.
    const historyRows = await LichSuThongBao.find({ nguoi_dung_id: userId })
      // sort() không dịch alias → dùng tên field thật.
      .sort({ gui_luc: -1 });
    const historyItems = historyRows.map(historyToJson);
    const historyKeys = new Set(historyItems.map((item) => `${item.lan_uong_thuoc_id ?? 'null'}:${item.loai}`));

    // Lấy lần uống + tên thuốc của người dùng để tái tạo nội dung thông báo legacy
    const doses = await LanUongThuoc.find({ nguoi_dung_id: userId }).select('_id thuoc_id thoi_gian_du_kien');
    const doseById = new Map(doses.map((d: any) => [String(d._id), d]));
    const doseIds = doses.map((d: any) => d._id);
    const medicationIds = Array.from(new Set(doses.map((d: any) => String(d.thuoc_id)).filter(Boolean)));
    const medications = await Thuoc.find({ _id: { $in: medicationIds } }).select('_id ten_thuoc lieu_luong huong_dan');
    const medicationById = new Map(medications.map((m: any) => [String(m._id), m]));

    // Lấy tối đa 500 NhatKyThongBao cũ (không phải relative_alert) thuộc các lần uống trên
    const logs = doseIds.length
      ? await NhatKyThongBao.find({
          lan_uong_thuoc_id: { $in: doseIds },
          loai: { $in: ['scheduled_reminder', 'overdue', 'snooze', 'wellness_check'] },
        })
          .sort({ gui_luc: -1 })
          .limit(500)
      : [];

    // Bỏ qua log đã có trong bảng lịch sử mới hoặc trùng trong chính lô legacy
    const legacyItems: NotificationItem[] = [];
    const seenLegacyKeys = new Set<string>();
    for (const log of logs as any[]) {
      const dose = doseById.get(String(log.lan_uong_thuoc_id));
      if (!dose) continue;
      const key = `${String(log.lan_uong_thuoc_id)}:${log.loai}`;
      if (historyKeys.has(key) || seenLegacyKeys.has(key)) continue;
      seenLegacyKeys.add(key);
      // timezone dùng để định dạng giờ uống theo múi giờ người dùng
      const item = legacyToJson(log, dose, medicationById.get(String(dose.thuoc_id)), timezone);
      if (item) legacyItems.push(item);
    }

    // Gộp, sắp xếp mới nhất trước rồi cắt trang
    const merged = [...historyItems, ...legacyItems].sort(
      (a, b) => new Date(b.gui_luc).getTime() - new Date(a.gui_luc).getTime(),
    );
    const total = merged.length;
    const items = merged.slice((page - 1) * pageSize, page * pageSize);

    ok(res, { items, page, pageSize, total });
  } catch (e) {
    next(e);
  }
});

/**
 * POST /notifications/test — gửi một push thử tới các thiết bị đang hoạt động
 * của chính người dùng. Dùng để kiểm tra quyền/token Web Push hoặc app native.
 */
// POST /api/v1/notifications/test: gửi push thử tới mọi thiết bị đang hoạt động của chính người dùng; requireAuthMiddleware; quyền: chủ tài khoản
// Endpoint POST /test: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    // Chỉ lấy thiết bị active và đã bật thông báo của chính userId
    const devices = await ThietBi.find({
      nguoi_dung_id: userId,
      trang_thai: 'active',
      bat_thong_bao: true,
    });

    // Không có thiết bị nào → trả về sớm với sent = 0
    if (!devices.length) {
      ok(res, {
        sent: 0,
        failed: 0,
        total: 0,
        message: 'Chưa có thiết bị đăng ký nhận thông báo. Hãy bật thông báo trên thiết bị này trước.',
      });
      return;
    }

    // tag = test-<timestamp> để gom/đè thông báo thử trên cùng thiết bị
    const tag = `test-${Date.now()}`;
    const title = 'Thông báo thử';
    const body = 'Nếu bạn thấy thông báo này, push đã hoạt động trên thiết bị này.';
    // Gọi Firebase sender cho toàn bộ fcm_token; trả kết quả ok/invalid từng token
    const results = await firebasePushSender(
      devices.map((device) => device.fcm_token),
      {
        title,
        body,
        tag,
        data: { type: 'test', title, body, tag, url: '/thong_bao' },
      },
    );

    // Đánh dấu token không còn hợp lệ thành 'invalid' để không gửi lại lần sau
    const invalidTokens = results.filter((result) => result.invalid).map((result) => result.token);
    if (invalidTokens.length) {
      await ThietBi.updateMany({ fcm_token: { $in: invalidTokens } }, { $set: { trang_thai: 'invalid' } });
    }

    // Tổng hợp số gửi thành công/thất bại kèm lỗi rút gọn (chỉ 16 ký tự đầu của token)
    const sent = results.filter((result) => result.ok).length;
    const failed = results.length - sent;
    ok(res, {
      sent,
      failed,
      total: results.length,
      message:
        sent > 0
          ? 'Đã gửi thông báo thử. Kiểm tra notification trên thiết bị.'
          : 'Chưa gửi được thông báo. Kiểm tra quyền thông báo/token của thiết bị.',
      errors: results
        .filter((result) => !result.ok)
        .map((result) => ({ token: result.token.slice(0, 16), error: result.error ?? 'unknown' })),
    });
  } catch (e) {
    next(e);
  }
});

export { router as notificationsRouter };
