import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { Thuoc, MedicationDoc } from '../models/Thuoc';
import { LichUongThuoc, ScheduleDoc } from '../models/LichUongThuoc';
import { PhienBanLich } from '../models/PhienBanLich';
import { ok } from '../middlewares/xu_ly_loi';
import { currentUserId, requireAuthMiddleware } from '../middlewares/xac_thuc';
import { resolveOwnerAccess } from '../middlewares/truy_cap_nguoi_than';
import { badRequest, conflict, notFound } from '../utils/loi';
import { writeAudit } from '../utils/nhat_ky_he_thong';
import {
  deleteFutureDosesForMedication,
  deleteFutureDosesForSchedule,
  generateUpcomingDoses,
  regenerateScheduleDoses,
} from '../services/dich_vu_lan_uong';
import { env } from '../config/moi_truong';

const router = Router();
router.use(requireAuthMiddleware);

function isValidId(id: string) {
  return Types.ObjectId.isValid(id);
}

function scheduleToJson(s: ScheduleDoc) {
  return {
    id: s._id,
    thuoc_id: s.thuoc_id,
    gio_uong: s.gio_uong,
    quy_tac_lap: s.quy_tac_lap,
    hieu_luc_tu: s.hieu_luc_tu,
    hieu_luc_den: s.hieu_luc_den,
    trang_thai: s.trang_thai,
    phien_ban_hien_tai: s.phien_ban_hien_tai,
  };
}

function medToJson(m: MedicationDoc, schedules?: ScheduleDoc[]) {
  return {
    id: m._id,
    ten_thuoc: m.ten_thuoc,
    anh_url: m.anh_url,
    lieu_luong: m.lieu_luong,
    huong_dan: m.huong_dan,
    ngay_bat_dau: m.ngay_bat_dau,
    ngay_ket_thuc: m.ngay_ket_thuc,
    trang_thai: m.trang_thai,
    schedules: schedules ? schedules.map(scheduleToJson) : undefined,
  };
}

// GET /api/v1/medications: liệt kê thuốc (mặc định active, ?status=discontinued) kèm lịch uống; requireAuthMiddleware; resolveOwnerAccess (xem_lich nếu xem hộ ?ownerId=)
// Endpoint GET /: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // ownerId = chủ hồ sơ cần đọc (?ownerId= người thân phải có quyền xem_lich)
    const access = await resolveOwnerAccess(req);
    const status = req.query.status === 'discontinued' ? 'discontinued' : 'active';
    // Truy vấn MongoDB theo chủ hồ sơ + trạng thái, thuốc mới nhất trước
    const meds = await Thuoc.find({ nguoi_dung_id: access.ownerId, trang_thai: status }).sort({ _id: -1 });
    const ids = meds.map((m) => m._id);
    // Lấy toàn bộ lịch của các thuốc trên, sắp theo giờ uống tăng dần
    const schedules = await LichUongThuoc.find({ thuoc_id: { $in: ids } })
      // sort() không dịch alias → dùng tên field thật.
      .sort({ gio_uong: 1 });
    // Ghép lịch tương ứng vào từng thuốc rồi trả về
    ok(res, meds.map((m) => medToJson(m, schedules.filter((s) => s.thuoc_id.toString() === m._id.toString()))));
  } catch (e) {
    next(e);
  }
});

const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Giờ phải dạng HH:mm');

const createSchema = z.object({
  ten_thuoc: z.string().min(1).max(200),
  // URL dài (vd Firebase Storage có token) — chấp nhận string; có thể là URL http(s) hoặc data URI nhỏ nếu cần
  anh_url: z.string().max(2048).optional(),
  lieu_luong: z.string().max(200).optional(),
  huong_dan: z.string().max(2000).optional(),
  ngay_bat_dau: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ngay_ket_thuc: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  schedules: z
    .array(
      z.object({
        gio_uong: timeSchema,
        quy_tac_lap: z.string().default('daily'),
      }),
    )
    .min(1),
});

// POST /api/v1/medications: tạo thuốc kèm lịch uống ban đầu và ảnh chụp phiên bản 1; requireAuthMiddleware; resolveOwnerAccess({ manage: true }) → cần quan_ly_thuoc nếu tạo hộ người thân
// Endpoint POST /: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // ?ownerId= khác → cần quyền quan_ly_thuoc (MVP: false → 403), xem familyAccess
    const access = await resolveOwnerAccess(req, { manage: true });
    // Validate Zod thông tin thuốc + mảng schedules (ít nhất 1 lịch, giờ HH:mm) → 400 nếu sai
    const parsed = createSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest(parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '));
    const d = parsed.data;
    // Ngày kết thúc không được trước ngày bắt đầu → 400
    if (d.ngay_ket_thuc && d.ngay_ket_thuc < d.ngay_bat_dau) throw badRequest('Ngày kết thúc phải sau ngày bắt đầu');

    // Tạo thuốc thuộc ownerId; nguoi_tao_id ghi nhận người thao tác thực tế
    const med = await Thuoc.create({
      nguoi_dung_id: access.ownerId,
      ten_thuoc: d.ten_thuoc,
      anh_url: d.anh_url ?? null,
      lieu_luong: d.lieu_luong ?? null,
      huong_dan: d.huong_dan ?? null,
      ngay_bat_dau: d.ngay_bat_dau,
      ngay_ket_thuc: d.ngay_ket_thuc ?? null,
      trang_thai: 'active',
      nguoi_tao_id: currentUserId(req),
    });

    // Từng lịch uống: chuẩn hóa HH:mm thành HH:mm:ss, gắn hiệu lực theo thuốc
    const schedules: ScheduleDoc[] = [];
    for (const s of d.schedules) {
      const sch = await LichUongThuoc.create({
        thuoc_id: med._id,
        nguoi_dung_id: access.ownerId,
        gio_uong: s.gio_uong.length === 5 ? `${s.gio_uong}:00` : s.gio_uong,
        quy_tac_lap: s.quy_tac_lap ?? 'daily',
        hieu_luc_tu: d.ngay_bat_dau,
        hieu_luc_den: d.ngay_ket_thuc ?? null,
        trang_thai: 'active',
        phien_ban_hien_tai: 1,
      });
      // Lưu ảnh chụp phiên bản 1 vào PhienBanLich để truy vết thay đổi sau này
      await PhienBanLich.create({
        lich_uong_thuoc_id: sch._id,
        phien_ban: 1,
        anh_chup: sch.toObject() as unknown as Record<string, unknown>,
        nguoi_thay_doi_id: currentUserId(req),
      });
      schedules.push(sch);
    }

    // Ghi audit thao tác tạo thuốc
    await writeAudit({ nguoi_dung_id: currentUserId(req), doi_tuong: 'medication', doi_tuong_id: med._id, hanh_dong: 'create' });

    // Trả thuốc vừa tạo kèm lịch (201)
    ok(res, medToJson(med, schedules), 201);
  } catch (e) {
    next(e);
  }
});

// Endpoint GET /:id: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isValidId(req.params.id)) throw notFound('Không tìm thấy thuốc');
    const access = await resolveOwnerAccess(req);
    const med = await Thuoc.findOne({ _id: req.params.id, nguoi_dung_id: access.ownerId });
    if (!med) throw notFound('Không tìm thấy thuốc');
    const schedules = await LichUongThuoc.find({ thuoc_id: med._id })
      .sort({ gio_uong: 1 });
    ok(res, medToJson(med, schedules));
  } catch (e) {
    next(e);
  }
});

const patchSchema = createSchema.partial().extend({
  ten_thuoc: z.string().min(1).max(200).optional(),
  ngay_ket_thuc: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

// Endpoint PATCH /:id: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isValidId(req.params.id)) throw notFound('Không tìm thấy thuốc');
    const access = await resolveOwnerAccess(req, { manage: true });
    const parsed = patchSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Dữ liệu không hợp lệ');
    const d = parsed.data;
    const updates: Record<string, unknown> = {};
    if (d.ten_thuoc !== undefined) updates.ten_thuoc = d.ten_thuoc;
    if (d.anh_url !== undefined) updates.anh_url = d.anh_url;
    if (d.lieu_luong !== undefined) updates.lieu_luong = d.lieu_luong;
    if (d.huong_dan !== undefined) updates.huong_dan = d.huong_dan;
    if (d.ngay_bat_dau !== undefined) updates.ngay_bat_dau = d.ngay_bat_dau;
    if (d.ngay_ket_thuc !== undefined) updates.ngay_ket_thuc = d.ngay_ket_thuc;
    updates.nguoi_cap_nhat_id = currentUserId(req);

    const med = await Thuoc.findOneAndUpdate(
      { _id: req.params.id, nguoi_dung_id: access.ownerId },
      { $set: updates },
      { new: true },
    );
    if (!med) throw notFound('Không tìm thấy thuốc');

    await writeAudit({ nguoi_dung_id: currentUserId(req), doi_tuong: 'medication', doi_tuong_id: med._id, hanh_dong: 'update' });

    const schedules = await LichUongThuoc.find({ thuoc_id: med._id })
      .sort({ gio_uong: 1 });
    ok(res, medToJson(med, schedules));
  } catch (e) {
    next(e);
  }
});

// Endpoint POST /:id/discontinue: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/:id/discontinue', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isValidId(req.params.id)) throw notFound('Không tìm thấy thuốc');
    const access = await resolveOwnerAccess(req, { manage: true });
    const med = await Thuoc.findOneAndUpdate(
      { _id: req.params.id, nguoi_dung_id: access.ownerId },
      { $set: { trang_thai: 'discontinued', nguoi_cap_nhat_id: currentUserId(req) } },
      { new: true },
    );
    if (!med) throw notFound('Không tìm thấy thuốc');

    await LichUongThuoc.updateMany(
      { thuoc_id: med._id, trang_thai: 'active' },
      { $set: { trang_thai: 'archived' } },
    );
    // B15: lần uống tương lai chưa có kết quả bị xóa; quá khứ giữ nguyên
    const removedDoses = await deleteFutureDosesForMedication(med._id.toString(), access.ownerId);
    await writeAudit({
      nguoi_dung_id: currentUserId(req),
      doi_tuong: 'medication',
      doi_tuong_id: med._id,
      hanh_dong: 'discontinue',
      chi_tiet: { removedFutureDoses: removedDoses },
    });

    ok(res, { id: med._id, trang_thai: med.trang_thai, removedFutureDoses: removedDoses });
  } catch (e) {
    next(e);
  }
});

const addScheduleSchema = z.object({
  gio_uong: timeSchema,
  quy_tac_lap: z.string().default('daily'),
  hieu_luc_tu: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hieu_luc_den: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

/** Thêm một giờ/lịch uống vào thuốc đã có (M05 — sửa thuốc) */
// Endpoint POST /:id/schedules: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/:id/schedules', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isValidId(req.params.id)) throw notFound('Không tìm thấy thuốc');
    const access = await resolveOwnerAccess(req, { manage: true });
    const parsed = addScheduleSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Dữ liệu lịch không hợp lệ');
    const d = parsed.data;

    const med = await Thuoc.findOne({ _id: req.params.id, nguoi_dung_id: access.ownerId });
    if (!med) throw notFound('Không tìm thấy thuốc');
    if (med.trang_thai !== 'active') throw conflict('Thuốc đã ngừng — không thể thêm lịch');

    const effectiveFrom = d.hieu_luc_tu ?? med.ngay_bat_dau;
    const effectiveTo = d.hieu_luc_den === undefined ? med.ngay_ket_thuc ?? null : d.hieu_luc_den;
    if (effectiveTo && effectiveTo < effectiveFrom) throw badRequest('Ngày kết thúc phải sau ngày bắt đầu');

    const timeOfDay = d.gio_uong.length === 5 ? `${d.gio_uong}:00` : d.gio_uong;
    const duplicate = await LichUongThuoc.findOne({
      thuoc_id: med._id,
      trang_thai: 'active',
      gio_uong: timeOfDay,
    });
    if (duplicate) throw conflict('Giờ này đã có trong lịch của thuốc');

    const schedule = await LichUongThuoc.create({
      thuoc_id: med._id,
      nguoi_dung_id: access.ownerId,
      gio_uong: timeOfDay,
      quy_tac_lap: d.quy_tac_lap ?? 'daily',
      hieu_luc_tu: effectiveFrom,
      hieu_luc_den: effectiveTo,
      trang_thai: 'active',
      phien_ban_hien_tai: 1,
    });
    await PhienBanLich.create({
      lich_uong_thuoc_id: schedule._id,
      phien_ban: 1,
      anh_chup: schedule.toObject() as unknown as Record<string, unknown>,
      nguoi_thay_doi_id: currentUserId(req),
    });
    await generateUpcomingDoses(env.DOSE_GENERATION_DAYS, access.timezone, schedule._id.toString());
    await writeAudit({
      nguoi_dung_id: currentUserId(req),
      doi_tuong: 'schedule',
      doi_tuong_id: schedule._id,
      hanh_dong: 'create',
      chi_tiet: { thuoc_id: med._id },
    });

    ok(res, scheduleToJson(schedule), 201);
  } catch (e) {
    next(e);
  }
});

/** Ngừng một giờ/lịch uống (M05 — sửa thuốc): lịch → archived, xóa lần uống tương lai */
// Endpoint DELETE /schedules/:id: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.delete('/schedules/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isValidId(req.params.id)) throw notFound('Không tìm thấy lịch');
    const access = await resolveOwnerAccess(req, { manage: true });
    const schedule = await LichUongThuoc.findOneAndUpdate(
      { _id: req.params.id, nguoi_dung_id: access.ownerId, trang_thai: 'active' },
      { $set: { trang_thai: 'archived' } },
      { new: true },
    );
    if (!schedule) throw notFound('Không tìm thấy lịch');
    const removedDoses = await deleteFutureDosesForSchedule(schedule._id.toString(), access.ownerId);
    await writeAudit({
      nguoi_dung_id: currentUserId(req),
      doi_tuong: 'schedule',
      doi_tuong_id: schedule._id,
      hanh_dong: 'archive',
      chi_tiet: { removedFutureDoses: removedDoses },
    });
    ok(res, { id: schedule._id, trang_thai: schedule.trang_thai, removedFutureDoses: removedDoses });
  } catch (e) {
    next(e);
  }
});

// Endpoint PUT /schedules/:id: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.put('/schedules/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isValidId(req.params.id)) throw notFound('Không tìm thấy lịch');
    const access = await resolveOwnerAccess(req, { manage: true });
    const parsed = z
      .object({
        gio_uong: timeSchema,
        quy_tac_lap: z.string().default('daily'),
        hieu_luc_tu: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        hieu_luc_den: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Dữ liệu lịch không hợp lệ');

    const existing = await LichUongThuoc.findOne({
      _id: req.params.id,
      nguoi_dung_id: access.ownerId,
    });
    if (!existing) throw notFound('Không tìm thấy lịch');

    const newVersion = existing.phien_ban_hien_tai + 1;
    const timeOfDay = parsed.data.gio_uong.length === 5 ? `${parsed.data.gio_uong}:00` : parsed.data.gio_uong;
    const schedule = await LichUongThuoc.findOneAndUpdate(
      { _id: req.params.id, nguoi_dung_id: access.ownerId },
      {
        $set: {
          gio_uong: timeOfDay,
          quy_tac_lap: parsed.data.quy_tac_lap,
          hieu_luc_tu: parsed.data.hieu_luc_tu,
          hieu_luc_den: parsed.data.hieu_luc_den ?? null,
          phien_ban_hien_tai: newVersion,
        },
      },
      { new: true },
    );
    if (!schedule) throw notFound('Không tìm thấy lịch');

    await PhienBanLich.create({
      lich_uong_thuoc_id: schedule._id,
      phien_ban: newVersion,
      anh_chup: schedule.toObject() as unknown as Record<string, unknown>,
      nguoi_thay_doi_id: currentUserId(req),
    });
    // B14: sinh lại lần uống tương lai theo giờ/phiên bản mới; lần uống cũ trong quá khứ giữ nguyên
    const regeneratedDoses = await regenerateScheduleDoses(
      schedule._id.toString(),
      access.ownerId,
      access.timezone,
    );
    await writeAudit({
      nguoi_dung_id: currentUserId(req),
      doi_tuong: 'schedule',
      doi_tuong_id: schedule._id,
      hanh_dong: 'update_version',
      chi_tiet: { phien_ban: newVersion, regeneratedDoses },
    });

    ok(res, { ...scheduleToJson(schedule), regeneratedDoses });
  } catch (e) {
    next(e);
  }
});

export { router as medicationsRouter };
