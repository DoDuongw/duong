import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { NhatKySucKhoe, HealthLogDoc } from '../models/NhatKySucKhoe';
import { ok } from '../middlewares/xu_ly_loi';
import { currentUserId, currentTimezone, requireAuthMiddleware } from '../middlewares/xac_thuc';
import { badRequest, notFound } from '../utils/loi';
import { endOfLocalDayUtc, startOfLocalDayUtc } from '../utils/thoi_gian';

const router = Router();
router.use(requireAuthMiddleware);

function toJson(log: HealthLogDoc) {
  return {
    id: log._id,
    lan_uong_thuoc_id: log.lan_uong_thuoc_id,
    thuoc_id: log.thuoc_id,
    ten_thuoc: log.ten_thuoc,
    loai: log.loai,
    thoi_gian_du_kien: log.thoi_gian_du_kien ? log.thoi_gian_du_kien.toISOString() : null,
    thoi_gian_xac_nhan: log.thoi_gian_xac_nhan ? log.thoi_gian_xac_nhan.toISOString() : null,
    thoi_gian_hoi: log.thoi_gian_hoi.toISOString(),
    cau_hoi: log.cau_hoi,
    cau_tra_loi: log.cau_tra_loi,
    ghi_chu_tra_loi: log.ghi_chu_tra_loi,
    thoi_gian_tra_loi: log.thoi_gian_tra_loi ? log.thoi_gian_tra_loi.toISOString() : null,
  };
}

/**
 * GET /health-logs — nhật ký sức khỏe của chính người dùng.
 * Query: `from`, `to` (YYYY-MM-DD theo múi giờ người dùng), `page`, `pageSize`.
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    const tz = currentTimezone(req);
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20)));

    const where: Record<string, unknown> = { nguoi_dung_id: userId };
    const askedAt: Record<string, Date> = {};
    if (req.query.from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from))) throw badRequest('from phải dạng YYYY-MM-DD');
      askedAt.$gte = startOfLocalDayUtc(tz, String(req.query.from));
    }
    if (req.query.to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to))) throw badRequest('to phải dạng YYYY-MM-DD');
      askedAt.$lte = endOfLocalDayUtc(tz, String(req.query.to));
    }
    if (Object.keys(askedAt).length > 0) where.thoi_gian_hoi = askedAt;

    const total = await NhatKySucKhoe.countDocuments(where);
    const rows = await NhatKySucKhoe.find(where)
      // sort() không dịch alias → dùng tên field thật.
      .sort({ thoi_gian_hoi: -1 })
      .limit(pageSize)
      .skip((page - 1) * pageSize);

    ok(res, { items: rows.map(toJson), page, pageSize, total });
  } catch (e) {
    next(e);
  }
});

const answerSchema = z.object({
  cau_tra_loi: z.enum(['good', 'tired', 'dizzy', 'unwell', 'other']),
  ghi_chu_tra_loi: z.string().trim().max(500).optional().nullable(),
});

/** PATCH /health-logs/:id — trả lời nhanh cảm giác sau khi uống thuốc. */
router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    if (!Types.ObjectId.isValid(req.params.id)) throw notFound('Không tìm thấy nhật ký sức khỏe');
    const parsed = answerSchema.safeParse(req.body);
    if (!parsed.success) throw badRequest('Câu trả lời không hợp lệ');

    const log = await NhatKySucKhoe.findOne({ _id: req.params.id, nguoi_dung_id: userId });
    if (!log) throw notFound('Không tìm thấy nhật ký sức khỏe');

    log.cau_tra_loi = parsed.data.cau_tra_loi;
    log.ghi_chu_tra_loi = parsed.data.ghi_chu_tra_loi ? parsed.data.ghi_chu_tra_loi.trim() || null : null;
    log.thoi_gian_tra_loi = new Date();
    await log.save();

    ok(res, toJson(log));
  } catch (e) {
    next(e);
  }
});

export { router as healthLogsRouter };
