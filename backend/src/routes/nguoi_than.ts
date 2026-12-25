import { Router, Request, Response, NextFunction } from 'express';
import { createHash, randomInt } from 'crypto';
import { z } from 'zod';
import { LoiMoiNguoiThan } from '../models/LoiMoiNguoiThan';
import { KetNoiNguoiThan } from '../models/KetNoiNguoiThan';
import { NhatKyThongBao } from '../models/NhatKyThongBao';
import { LichSuThongBao } from '../models/LichSuThongBao';
import { LanUongThuoc } from '../models/LanUongThuoc';
import { Thuoc } from '../models/Thuoc';
import { NguoiDung } from '../models/NguoiDung';
import { ok } from '../middlewares/xu_ly_loi';
import { currentUserId, requireAuthMiddleware } from '../middlewares/xac_thuc';
import { badRequest, conflict, forbidden, notFound, rateLimited } from '../utils/loi';
import { writeAudit } from '../utils/nhat_ky_he_thong';

const router = Router();
router.use(requireAuthMiddleware);

const INVITE_TTL_MINUTES = 15;
const INVITE_MAX_PER_MINUTE = 5;

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

// POST /api/v1/family/invites: tạo mã mời người thân 6 chữ số (hết hạn 15 phút); requireAuthMiddleware; quyền: chủ tài khoản (rate limit 5 mã/phút)
// Endpoint POST /invites: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/invites', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    // Rate limit: đếm mã mời của userId trong 60 giây gần nhất → 429 nếu vượt 5
    const oneMinuteAgo = new Date(Date.now() - 60_000);
    const recent = await LoiMoiNguoiThan.countDocuments({ chu_so_huu_id: userId, createdAt: { $gte: oneMinuteAgo } });
    if (recent >= INVITE_MAX_PER_MINUTE) throw rateLimited('Quá nhiều yêu cầu tạo mã mời, thử lại sau');

    // Sinh mã ngẫu nhiên 6 chữ số và thời điểm hết hạn
    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + INVITE_TTL_MINUTES * 60_000);

    // Thu hồi mọi mã pending cũ để chỉ còn 1 mã có hiệu lực tại một thời điểm
    await LoiMoiNguoiThan.updateMany({ chu_so_huu_id: userId, trang_thai: 'pending' }, { $set: { trang_thai: 'revoked' } });

    // Chỉ lưu code_hash (SHA-256 của mã mời) vào MongoDB, không lưu mã thô
    const invite = await LoiMoiNguoiThan.create({
      chu_so_huu_id: userId,
      code_hash: hashCode(code),
      het_han_luc: expiresAt,
      trang_thai: 'pending',
    });

    // Ghi audit tạo mã mời kèm thời điểm hết hạn
    await writeAudit({
      nguoi_dung_id: userId,
      doi_tuong: 'invite',
      doi_tuong_id: invite._id,
      hanh_dong: 'create',
      chi_tiet: { het_han_luc: expiresAt.toISOString() },
    });

    // Trả mã thô cho chủ hồ sơ (chỉ lần này) + thời điểm hết hạn (201)
    ok(res, { code, het_han_luc: expiresAt.toISOString() }, 201);
  } catch (e) {
    next(e);
  }
});

// Endpoint POST /invites/:code/accept: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/invites/:code/accept', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    const code = String(req.params.code);
    if (!/^\d{6}$/.test(code)) throw badRequest('Mã mời phải gồm 6 chữ số');

    const invite = await LoiMoiNguoiThan.findOne({ code_hash: hashCode(code), trang_thai: 'pending' });
    if (!invite) throw notFound('Mã mời không tồn tại hoặc đã hết hạn');
    if (invite.het_han_luc < new Date()) {
      invite.trang_thai = 'expired';
      await invite.save();
      throw notFound('Mã mời đã hết hạn');
    }
    if (invite.chu_so_huu_id.toString() === userId) throw badRequest('Không thể kết nối với chính mình');

    const existing = await KetNoiNguoiThan.findOne({
      chu_so_huu_id: invite.chu_so_huu_id,
      nguoi_than_id: userId,
      trang_thai: 'active',
    });
    if (existing) throw conflict('Đã kết nối với người này');

    const conn = await KetNoiNguoiThan.create({
      chu_so_huu_id: invite.chu_so_huu_id,
      nguoi_than_id: userId,
      loi_moi_id: invite._id,
      trang_thai: 'active',
      quyen: { xem_lich: true, quan_ly_thuoc: false, canh_bao_nguoi_than: true },
      thoi_gian_ket_noi: new Date(),
    });
    invite.trang_thai = 'accepted';
    await invite.save();
    await writeAudit({ nguoi_dung_id: userId, doi_tuong: 'connection', doi_tuong_id: conn._id, hanh_dong: 'accept_invite' });

    const owner = await NguoiDung.findById(invite.chu_so_huu_id);
    ok(
      res,
      {
        id: conn._id,
        chu_so_huu: { id: owner?._id, ho_ten: owner?.ho_ten },
        quyen: conn.quyen,
        thoi_gian_ket_noi: conn.thoi_gian_ket_noi.toISOString(),
      },
      201,
    );
  } catch (e) {
    next(e);
  }
});

// Endpoint GET /connections: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/connections', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    const conns = await KetNoiNguoiThan.find({
      trang_thai: 'active',
      $or: [{ chu_so_huu_id: userId }, { nguoi_than_id: userId }],
      // sort() không dịch alias → dùng tên field thật.
    }).sort({ thoi_gian_ket_noi: -1 });

    const otherIds = conns.map((c) =>
      c.chu_so_huu_id.toString() === userId ? c.nguoi_than_id : c.chu_so_huu_id,
    );
    const others = await NguoiDung.find({ _id: { $in: otherIds } });
    const otherMap = new Map(others.map((u) => [u._id.toString(), u]));

    const result = conns.map((c) => {
      const isOwner = c.chu_so_huu_id.toString() === userId;
      const other = otherMap.get((isOwner ? c.nguoi_than_id : c.chu_so_huu_id).toString());
      return {
        id: c._id,
        role: isOwner ? 'owner' : 'relative',
        user: {
          id: other?._id,
          ho_ten: other?.ho_ten,
          so_dien_thoai: other?.so_dien_thoai,
          mui_gio: other?.mui_gio ?? null,
        },
        quyen: c.quyen,
        thoi_gian_ket_noi: c.thoi_gian_ket_noi.toISOString(),
      };
    });
    ok(res, result);
  } catch (e) {
    next(e);
  }
});

// Endpoint GET /alerts: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/alerts', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    // Dotted path với alias tiếng Việt: không dùng dạng object `{ quyen: { ... } }`.
    const conns = await KetNoiNguoiThan.find({
      trang_thai: 'active',
      'quyen.canh_bao_nguoi_than': true,
      $or: [{ chu_so_huu_id: userId }, { nguoi_than_id: userId }],
    });
    // Cảnh báo có thể đi theo cả hai chiều kết nối (tuỳ ai tạo mã mời), nên lấy
    // "bên còn lại" của mỗi kết nối làm chủ hồ sơ của lần uống.
    const ownerIds = Array.from(
      new Set(
        conns.map((c) =>
          c.chu_so_huu_id.toString() === userId ? c.nguoi_than_id.toString() : c.chu_so_huu_id.toString(),
        ),
      ),
    );
    if (ownerIds.length === 0) {
      ok(res, []);
      return;
    }

    const logs = await NhatKyThongBao.find({ loai: 'relative_alert' })
      // sort() không dịch alias → dùng tên field thật.
      .sort({ gui_luc: -1 })
      .limit(200);
    if (logs.length === 0) {
      ok(res, []);
      return;
    }

    const doseIds = [...new Set(logs.map((l) => l.lan_uong_thuoc_id.toString()))];
    // Trạng thái gửi chính xác theo từng người thân (một người có thể đã nhận,
    // người khác chưa có thiết bị). NhatKyThongBao chỉ phản ánh cả lô gửi.
    const histories = await LichSuThongBao.find({
      nguoi_dung_id: userId,
      loai: 'relative_alert',
      lan_uong_thuoc_id: { $in: doseIds },
    }).select('lan_uong_thuoc_id trang_thai loi gui_luc');
    const historyByDose = new Map(
      histories.map((h) => [h.lan_uong_thuoc_id ? h.lan_uong_thuoc_id.toString() : '', h]),
    );
    const doses = await LanUongThuoc.find({
      _id: { $in: doseIds },
      nguoi_dung_id: { $in: ownerIds },
    });
    const doseMap = new Map(doses.map((d) => [d._id.toString(), d]));

    const medIds = [...new Set(doses.map((d) => d.thuoc_id.toString()))];
    const meds = await Thuoc.find({ _id: { $in: medIds } });
    const medMap = new Map(meds.map((m) => [m._id.toString(), m]));

    const owners = await NguoiDung.find({ _id: { $in: ownerIds } });
    const ownerMap = new Map(owners.map((u) => [u._id.toString(), u]));

    const seen = new Set<string>();
    const items: Array<Record<string, unknown>> = [];
    for (const log of logs) {
      const dose = doseMap.get(log.lan_uong_thuoc_id.toString());
      if (!dose || seen.has(dose._id.toString())) continue;
      seen.add(dose._id.toString());
      const owner = ownerMap.get(dose.nguoi_dung_id.toString());
      const med = medMap.get(dose.thuoc_id.toString());
      const history = historyByDose.get(dose._id.toString());
      items.push({
        id: log._id,
        lan_uong_thuoc_id: dose._id,
        chu_so_huu_id: dose.nguoi_dung_id,
        ownerName: owner?.ho_ten ?? owner?.so_dien_thoai ?? 'Người thân',
        ownerTimezone: owner?.mui_gio ?? 'Asia/Ho_Chi_Minh',
        ten_thuoc: med?.ten_thuoc ?? 'Thuốc',
        anh_url: med?.anh_url ?? null,
        thoi_gian_du_kien: dose.thoi_gian_du_kien.toISOString(),
        trang_thai: dose.trang_thai,
        ly_do_khong_uong: dose.ly_do_khong_uong,
        gui_luc: (history?.gui_luc ?? log.gui_luc).toISOString(),
        deliveryStatus: history?.trang_thai ?? log.trang_thai,
        deliveryError: history?.loi ?? log.loi,
      });
      if (items.length >= 30) break;
    }

    ok(res, items);
  } catch (e) {
    next(e);
  }
});

const permSchema = z.object({
  xem_lich: z.boolean().optional(),
  quan_ly_thuoc: z.boolean().optional(),
  canh_bao_nguoi_than: z.boolean().optional(),
});

// Endpoint PATCH /connections/:id/permissions: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.patch('/connections/:id/permissions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = permSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Dữ liệu quyền không hợp lệ');
    const conn = await KetNoiNguoiThan.findById(req.params.id);
    if (!conn || conn.trang_thai !== 'active') throw notFound('Không tìm thấy kết nối');
    if (conn.chu_so_huu_id.toString() !== currentUserId(req)) throw forbidden('Chỉ chủ hồ sơ được đổi quyền');

    const quyen = {
      xem_lich: parsed.data.xem_lich ?? conn.quyen.xem_lich,
      quan_ly_thuoc: parsed.data.quan_ly_thuoc ?? conn.quyen.quan_ly_thuoc,
      canh_bao_nguoi_than: parsed.data.canh_bao_nguoi_than ?? conn.quyen.canh_bao_nguoi_than,
    };
    conn.quyen = quyen as never;
    await conn.save();
    await writeAudit({
      nguoi_dung_id: currentUserId(req),
      doi_tuong: 'connection',
      doi_tuong_id: conn._id,
      hanh_dong: 'update_permissions',
      chi_tiet: { quyen },
    });
    ok(res, { id: conn._id, quyen });
  } catch (e) {
    next(e);
  }
});

// Endpoint DELETE /connections/:id: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.delete('/connections/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = currentUserId(req);
    const conn = await KetNoiNguoiThan.findById(req.params.id);
    if (!conn || conn.trang_thai !== 'active') throw notFound('Không tìm thấy kết nối');
    if (conn.chu_so_huu_id.toString() !== userId && conn.nguoi_than_id.toString() !== userId) throw forbidden();

    conn.trang_thai = 'revoked';
    conn.thoi_gian_huy = new Date();
    await conn.save();
    await writeAudit({ nguoi_dung_id: userId, doi_tuong: 'connection', doi_tuong_id: conn._id, hanh_dong: 'revoke' });
    ok(res, { id: conn._id, trang_thai: 'revoked' });
  } catch (e) {
    next(e);
  }
});

export { router as familyRouter };
