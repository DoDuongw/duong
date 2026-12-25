import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { LanUongThuoc } from '../models/LanUongThuoc';
import { Thuoc } from '../models/Thuoc';
import { ok } from '../middlewares/xu_ly_loi';
import { requireAuthMiddleware } from '../middlewares/xac_thuc';
import { resolveOwnerAccess } from '../middlewares/truy_cap_nguoi_than';
import { badRequest } from '../utils/loi';
import { endOfLocalDayUtc, startOfLocalDayUtc } from '../utils/thoi_gian';
import { doseToJson } from './lan_uong_thuoc';

const router = Router();
router.use(requireAuthMiddleware);

// GET /api/v1/history: lịch sử lần uống đã có kết quả (confirmed/cannot_take/missed), lọc ngày/thuốc; requireAuthMiddleware; resolveOwnerAccess (xem_lich nếu xem hộ ?ownerId=)
// Endpoint GET /: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // ownerId/timezone của chủ hồ sơ (?ownerId= người thân cần quyền xem_lich)
    const access = await resolveOwnerAccess(req);
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20)));

    // Chỉ lấy các lần uống đã kết thúc, thuộc ownerId
    const where: Record<string, unknown> = {
      nguoi_dung_id: access.ownerId,
      trang_thai: { $in: ['confirmed', 'cannot_take', 'missed'] },
    };

    // Validate from/to YYYY-MM-DD và đổi sang khoảng UTC theo múi giờ chủ hồ sơ → 400 nếu sai
    const scheduledAt: Record<string, Date> = {};
    const tz = access.timezone;
    if (req.query.from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from))) throw badRequest('from phải dạng YYYY-MM-DD');
      scheduledAt.$gte = startOfLocalDayUtc(tz, String(req.query.from));
    }
    if (req.query.to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to))) throw badRequest('to phải dạng YYYY-MM-DD');
      scheduledAt.$lte = endOfLocalDayUtc(tz, String(req.query.to));
    }
    if (Object.keys(scheduledAt).length > 0) where.thoi_gian_du_kien = scheduledAt;

    // Lọc thêm theo medicationId (phải là ObjectId hợp lệ) → 400 nếu sai
    if (req.query.medicationId) {
      if (!Types.ObjectId.isValid(String(req.query.medicationId))) throw badRequest('medicationId không hợp lệ');
      where.thuoc_id = req.query.medicationId;
    }

    // Đếm tổng + truy vấn trang theo thoi_gian_du_kien giảm dần
    const total = await LanUongThuoc.countDocuments(where);
    const rows = await LanUongThuoc.find(where)
      // sort() không dịch alias → dùng tên field thật.
      .sort({ thoi_gian_du_kien: -1 })
      .limit(pageSize)
      .skip((page - 1) * pageSize);

    // Lấy tên thuốc tương ứng để hiển thị cùng mỗi lần uống
    const medIds = [...new Set(rows.map((d) => d.thuoc_id.toString()))];
    const meds = await Thuoc.find({ _id: { $in: medIds } });
    const medMap = new Map(meds.map((m) => [m._id.toString(), m]));

    ok(res, {
      items: rows.map((d) => ({
        ...doseToJson(d),
        ten_thuoc: medMap.get(d.thuoc_id.toString())?.ten_thuoc ?? null,
        thoi_gian_nhac: d.thoi_gian_nhac ? d.thoi_gian_nhac.toISOString() : null,
      })),
      page,
      pageSize,
      total,
    });
  } catch (e) {
    next(e);
  }
});

export { router as historyRouter };
