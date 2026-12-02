import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { LanUongThuoc, DoseOccurrenceDoc } from '../models/LanUongThuoc';
import { Thuoc } from '../models/Thuoc';
import { ok } from '../middlewares/xu_ly_loi';
import { currentTimezone, currentUserId, requireAuthMiddleware } from '../middlewares/xac_thuc';
import { resolveOwnerAccess } from '../middlewares/truy_cap_nguoi_than';
import { badRequest, notFound } from '../utils/loi';
import { confirmDose, snoozeDose, cannotTakeDose, generateUpcomingDoses } from '../services/dich_vu_lan_uong';
import { notifyRelativeAlert, firebasePushSender } from '../services/dich_vu_thong_bao';
import { endOfLocalDayUtc, localYmd, startOfLocalDayUtc, todayLocal } from '../utils/thoi_gian';
import { env } from '../config/moi_truong';

const router = Router();
router.use(requireAuthMiddleware);

function isValidYmdString(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const y = +m[1];
  const mo = +m[2];
  const d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function doseToJson(d: DoseOccurrenceDoc) {
  return {
    id: d._id,
    lich_uong_thuoc_id: d.lich_uong_thuoc_id,
    thuoc_id: d.thuoc_id,
    thoi_gian_du_kien: d.thoi_gian_du_kien.toISOString(),
    trang_thai: d.trang_thai,
    thoi_gian_xac_nhan: d.thoi_gian_xac_nhan ? d.thoi_gian_xac_nhan.toISOString() : null,
    xac_nhan_tre: d.xac_nhan_tre,
    ly_do_khong_uong: d.ly_do_khong_uong,
    hoan_den: d.hoan_den ? d.hoan_den.toISOString() : null,
    so_lan_hoan: d.so_lan_hoan,
  };
}

async function fetchDosesWithMedication(userId: string, from: Date, to: Date) {
  const doses = await LanUongThuoc.find({
    nguoi_dung_id: userId,
    thoi_gian_du_kien: { $gte: from, $lte: to },
  })
    // sort() không dịch alias → dùng tên field thật.
    .sort({ thoi_gian_du_kien: 1 });

  const medIds = [...new Set(doses.map((d) => d.thuoc_id.toString()))];
  const meds = await Thuoc.find({ _id: { $in: medIds } });
  const medMap = new Map(meds.map((m) => [m._id.toString(), m]));

  return doses.map((d) => {
    const med = medMap.get(d.thuoc_id.toString());
    return {
      ...doseToJson(d),
      ten_thuoc: med?.ten_thuoc ?? null,
      anh_url: med?.anh_url ?? null,
      lieu_luong: med?.lieu_luong ?? null,
      huong_dan: med?.huong_dan ?? null,
    };
  });
}

router.get('/today', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const access = await resolveOwnerAccess(req);
    const tz = access.timezone;
    const ymd = todayLocal(tz);
    await generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, undefined, access.ownerId);

    const doses = await fetchDosesWithMedication(
      access.ownerId,
      startOfLocalDayUtc(tz, ymd),
      endOfLocalDayUtc(tz, ymd),
    );

    const confirmed = doses.filter((d) => d.trang_thai === 'confirmed').length;
    const remaining = doses.filter((d) => !['confirmed', 'cannot_take', 'missed'].includes(d.trang_thai)).length;

    ok(res, {
      date: ymd,
      doses,
      stats: { confirmed, remaining, total: doses.length },
    });
  } catch (e) {
    next(e);
  }
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const access = await resolveOwnerAccess(req);
    const tz = access.timezone;
    const ymd = req.query.date ? String(req.query.date) : todayLocal(tz);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) throw badRequest('date phải dạng YYYY-MM-DD');

    const doses = await fetchDosesWithMedication(
      access.ownerId,
      startOfLocalDayUtc(tz, ymd),
      endOfLocalDayUtc(tz, ymd),
    );

    ok(res, {
      date: ymd,
      doses: doses.map((d) => ({
        ...d,
        ten_thuoc: d.ten_thuoc,
      })),
    });
  } catch (e) {
    next(e);
  }
});

const confirmSchema = z.object({ client_request_id: z.string().min(8).max(64) });

router.post('/:id/confirm', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = confirmSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('client_request_id là bắt buộc (8–64 ký tự)');
    const dose = await confirmDose(req.params.id, currentUserId(req), parsed.data.client_request_id, currentTimezone(req));
    ok(res, doseToJson(dose));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/snooze', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dose = await snoozeDose(req.params.id, currentUserId(req), currentTimezone(req));
    ok(res, doseToJson(dose));
  } catch (e) {
    next(e);
  }
});

const cannotSchema = z.object({ ly_do_khong_uong: z.string().min(1).max(500) });

router.post('/:id/cannot-take', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = cannotSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Lý do không thể uống là bắt buộc (1–500 ký tự)');
    const dose = await cannotTakeDose(req.params.id, currentUserId(req), parsed.data.ly_do_khong_uong);
    ok(res, doseToJson(dose));
    // Best-effort: báo người thân có bật cảnh báo (nếu FCM/kết nối khả dụng)
    void notifyRelativeAlert(req.params.id, { sender: firebasePushSender }).catch(() => {});
  } catch (e) {
    next(e);
  }
});

router.get('/range', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const access = await resolveOwnerAccess(req);
    const tz = access.timezone;
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');
    if (!isValidYmdString(from) || !isValidYmdString(to)) {
      throw badRequest('from và to phải là ngày hợp lệ dạng YYYY-MM-DD');
    }
    const fromUtc = startOfLocalDayUtc(tz, from);
    const toUtc = endOfLocalDayUtc(tz, to);
    if (toUtc < fromUtc) throw badRequest('Khoảng ngày không hợp lệ');
    const spanDays = Math.round(
      (Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) -
        Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) /
        86_400_000,
    );
    if (spanDays > 62) throw badRequest('Chỉ hỗ trợ khoảng ngày tối đa 62 ngày');

    // Bảo đảm các lần uống gần nhất đã được sinh (7 ngày tới theo cấu hình).
    await generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, undefined, access.ownerId);

    const doses = await LanUongThuoc.find({
      nguoi_dung_id: access.ownerId,
      thoi_gian_du_kien: { $gte: fromUtc, $lte: toUtc },
    })
      .select('thoi_gian_du_kien trang_thai')
      // sort() không dịch alias → dùng tên field thật.
      .sort({ thoi_gian_du_kien: 1 });

    const map = new Map<
      string,
      { date: string; total: number; confirmed: number; remaining: number; missed: number; cannotTake: number }
    >();
    for (const dose of doses) {
      const date = localYmd(dose.thoi_gian_du_kien, tz);
      const item =
        map.get(date) ??
        { date, total: 0, confirmed: 0, remaining: 0, missed: 0, cannotTake: 0 };
      item.total += 1;
      if (dose.trang_thai === 'confirmed') item.confirmed += 1;
      else if (dose.trang_thai === 'missed') item.missed += 1;
      else if (dose.trang_thai === 'cannot_take') item.cannotTake += 1;
      else item.remaining += 1;
      map.set(date, item);
    }

    ok(res, { from, to, days: Array.from(map.values()) });
  } catch (e) {
    next(e);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) throw notFound('Không tìm thấy lần uống');
    const dose = await LanUongThuoc.findById(req.params.id);
    if (!dose) throw notFound('Không tìm thấy lần uống');
    // Không có `?ownerId=`: suy ra chủ hồ sơ từ chính lần uống — người thân có `xem_lich`
    // vẫn mở được lần uống của chủ hồ sơ (ví dụ bấm notification relative alert).
    const access = await resolveOwnerAccess(req, { fallbackOwnerId: dose.nguoi_dung_id.toString() });
    if (dose.nguoi_dung_id.toString() !== access.ownerId) throw notFound('Không tìm thấy lần uống');
    const med = await Thuoc.findById(dose.thuoc_id);
    ok(res, {
      ...doseToJson(dose),
      ten_thuoc: med?.ten_thuoc ?? null,
      anh_url: med?.anh_url ?? null,
      lieu_luong: med?.lieu_luong ?? null,
      huong_dan: med?.huong_dan ?? null,
      /** false khi người xem là người thân → giao diện chỉ xem, không hiện nút hành động */
      canAct: !access.isRelative,
      /** Múi giờ của chủ hồ sơ — dùng để hiển thị đúng giờ cho người thân */
      mui_gio: access.timezone,
    });
  } catch (e) {
    next(e);
  }
});

export { router as dosesRouter, doseToJson };
