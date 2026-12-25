import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { NguoiDung, UserDoc, UserHealthInfo } from '../models/NguoiDung';
import { ThietBi } from '../models/ThietBi';
import { ok } from '../middlewares/xu_ly_loi';
import { requireAuthMiddleware, currentUserId, requireFirebaseAuthMiddleware } from '../middlewares/xac_thuc';
import { badRequest, notFound } from '../utils/loi';
import { env } from '../config/moi_truong';
import { generateVerificationLink, getFirebaseUserByUid } from '../config/firebase';
import { isMailConfigured, sendVerificationEmailMail } from '../services/dich_vu_email';
import {
  SNOOZE_MAX_MAX,
  SNOOZE_MAX_MIN,
  SNOOZE_MINUTES_MAX,
  SNOOZE_MINUTES_MIN,
} from '../utils/tuy_chon';
import { ADDRESS_MAX_LENGTH, PHONE_LOCAL_PART_LENGTH, normalizePhone } from '../utils/ho_so';

const router = Router();


const so_dien_thoaiField = z
  .string()
  .max(20)
  .nullish()
  .transform((value, ctx) => {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const normalized = normalizePhone(trimmed);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Số điện thoại không hợp lệ (cần ${PHONE_LOCAL_PART_LENGTH} chữ số, ví dụ 0912345678)`,
      });
      return z.NEVER;
    }
    return normalized;
  });

/** Địa chỉ: 1–200 ký tự; `null`/rỗng = xoá địa chỉ */
const dia_chiField = z
  .string()
  .max(ADDRESS_MAX_LENGTH)
  .nullish()
  .transform((value, ctx) => {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (trimmed === '') return null;
    if (trimmed.length > ADDRESS_MAX_LENGTH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Địa chỉ tối đa ${ADDRESS_MAX_LENGTH} ký tự`,
      });
      return z.NEVER;
    }
    return trimmed;
  });

const healthInfoSchema = z.object({
  gioi_tinh: z.enum(['nam', 'nu', 'khac']).nullable().optional(),
  can_nang_kg: z.number().min(1).max(500).nullable().optional(),
  chieu_cao_cm: z.number().min(30).max(250).nullable().optional(),
  huyet_ap: z
    .string()
    .max(20)
    .nullable()
    .optional()
    .refine(
      (value) => !value || /^d{2,3}\s*\/\s*\d{2,3}$/.test(value.trim()),
      'Huy?t ?p kh?ng h?p l? (v? d? 120/80)',
    ),
  nhip_tim: z.number().int().min(20).max(250).nullable().optional(),
  duong_huyet: z.number().min(0.5).max(50).nullable().optional(),
  ghi_chu: z.string().max(500).nullable().optional(),
});

type HealthInfoInput = z.infer<typeof healthInfoSchema>;

const profileSchema = z.object({
  ho_ten: z.string().min(1).max(100).optional(),
  so_dien_thoai: so_dien_thoaiField.optional(),
  dia_chi: dia_chiField.optional(),
  mui_gio: z.string().min(1).max(50).optional(),
  tuy_chon: z.record(z.unknown()).optional(),
  thong_tin_suc_khoe: healthInfoSchema.optional(),
  ngay_sinh: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .refine((v) => {
      if (!v) return true;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) return false;
      if (d > new Date()) return false;
      const age = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
      return age >= 0 && age <= 120;
    }, 'Ngày sinh không hợp lệ'),
});

type ProfileInput = z.infer<typeof profileSchema>;

function healthInfoUpdates(data: HealthInfoInput): Record<string, unknown> {
  const hasValue = Object.values(data).some((value) => value !== undefined);
  if (!hasValue) return {};
  return { thong_tin_suc_khoe: healthInfoCreate(data) };
}

/** Trả về object với tên field thật trong MongoDB (giờ là tiếng Việt). */
function healthInfoCreate(data: HealthInfoInput): UserHealthInfo {
  return {
    gioi_tinh: data.gioi_tinh ?? null,
    can_nang_kg: data.can_nang_kg ?? null,
    chieu_cao_cm: data.chieu_cao_cm ?? null,
    huyet_ap: data.huyet_ap?.replace(/\s+/g, '') || null,
    nhip_tim: data.nhip_tim ?? null,
    duong_huyet: data.duong_huyet ?? null,
    ghi_chu: data.ghi_chu?.trim() || null,
    cap_nhat_luc: new Date(),
  };
}

function profileUpdates(data: ProfileInput): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  if (data.ho_ten !== undefined) updates.ho_ten = data.ho_ten;
  if (data.so_dien_thoai !== undefined) updates.so_dien_thoai = data.so_dien_thoai;
  if (data.dia_chi !== undefined) updates.dia_chi = data.dia_chi;
  if (data.mui_gio !== undefined) updates.mui_gio = data.mui_gio;
  if (data.tuy_chon !== undefined) updates.tuy_chon = data.tuy_chon;
  if (data.thong_tin_suc_khoe !== undefined) Object.assign(updates, healthInfoUpdates(data.thong_tin_suc_khoe));
  if (data.ngay_sinh !== undefined) updates.ngay_sinh = new Date(data.ngay_sinh);
  return updates;
}

function userJson(user: UserDoc) {
  return {
    id: user._id,
    so_dien_thoai: user.so_dien_thoai,
    ho_ten: user.ho_ten,
    dia_chi: user.dia_chi,
    mui_gio: user.mui_gio,
    tuy_chon: user.tuy_chon,
    thong_tin_suc_khoe: user.thong_tin_suc_khoe
      ? {
          gioi_tinh: (user.thong_tin_suc_khoe as any).gioi_tinh ?? null,
          can_nang_kg: user.thong_tin_suc_khoe.can_nang_kg ?? null,
          chieu_cao_cm: user.thong_tin_suc_khoe.chieu_cao_cm ?? null,
          huyet_ap: user.thong_tin_suc_khoe.huyet_ap ?? null,
          nhip_tim: user.thong_tin_suc_khoe.nhip_tim ?? null,
          duong_huyet: user.thong_tin_suc_khoe.duong_huyet ?? null,
          ghi_chu: user.thong_tin_suc_khoe.ghi_chu ?? null,
          cap_nhat_luc: user.thong_tin_suc_khoe.cap_nhat_luc
            ? new Date(user.thong_tin_suc_khoe.cap_nhat_luc).toISOString()
            : null,
        }
      : null,
    vai_tro: user.vai_tro ?? 'user',
    emailVerified: Boolean(user.thoi_gian_xac_minh_email),
    ngay_sinh: user.ngay_sinh ? new Date(user.ngay_sinh).toISOString().slice(0, 10) : null,
  };
}

// Lần đăng nhập đầu tiên chưa có bản ghi user → chỉ cần token hợp lệ, route tự tạo bản ghi
// POST /api/v1/users/me/sync: đồng bộ hồ sơ lần đầu đăng nhập (tạo mới hoặc cập nhật theo Firebase uid); requireFirebaseAuthMiddleware (chưa cần bản ghi user); quyền: chủ token Firebase
// Endpoint POST /me/sync: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/me/sync', requireFirebaseAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod hồ sơ (điện thoại/địa chỉ/thông tin sức khỏe/ngày sinh) → 400 nếu sai
    const parsed = profileSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest(parsed.error.errors.map((e) => e.message).join('; '));

    // uid lấy từ token Firebase; userId chưa tồn tại ở lần đăng nhập đầu
    const { uid } = req.user!;

    // Tìm người dùng theo firebase_uid; chưa có thì tạo bản ghi mới
    let user = await NguoiDung.findOne({ firebase_uid: uid });
    if (!user) {
      try {
        const dob = parsed.data.ngay_sinh ? new Date(parsed.data.ngay_sinh) : new Date('1970-01-01');
        user = await NguoiDung.create({
          firebase_uid: uid,
          so_dien_thoai: parsed.data.so_dien_thoai ?? null,
          ho_ten: parsed.data.ho_ten ?? null,
          dia_chi: parsed.data.dia_chi ?? null,
          mui_gio: parsed.data.mui_gio ?? env.TZ_DEFAULT,
          tuy_chon: parsed.data.tuy_chon ?? null,
          thong_tin_suc_khoe: parsed.data.thong_tin_suc_khoe ? healthInfoCreate(parsed.data.thong_tin_suc_khoe) : null,
          ngay_sinh: dob,
        } as any);
      } catch (e) {
        // Hai request đồng thời (2 tab) cùng tạo → một request trúng unique index
        // `firebase_uid`; đọc lại bản ghi đã được request kia tạo thay vì trả 500.
        if ((e as { code?: number }).code === 11000) {
          user = await NguoiDung.findOne({ firebase_uid: uid });
        }
        if (!user) throw e;
      }
    } else {
      // Đã có bản ghi: chỉ $set các field được gửi lên
      const updates = profileUpdates(parsed.data);
      if (Object.keys(updates).length > 0) {
        user = await NguoiDung.findByIdAndUpdate(user._id, updates, { new: true });
      }
    }

    // Gắn userId/role/isAdmin vào req.user để các middleware requireAuthMiddleware sau đó dùng được
    req.user!.userId = user!._id.toString();
    req.user!.role = user!.vai_tro ?? 'user';
    req.user!.isAdmin = user!.vai_tro === 'admin' ? true : undefined;
    ok(res, userJson(user!));
  } catch (e) {
    next(e);
  }
});

// GET /api/v1/users/me: lấy hồ sơ của chính người dùng đang đăng nhập; requireAuthMiddleware; quyền: chủ tài khoản
// Endpoint GET /me: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/me', requireAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Truy vấn NguoiDung theo currentUserId → 404 nếu chưa có bản ghi
    const user = await NguoiDung.findById(currentUserId(req));
    if (!user) throw notFound('Không tìm thấy người dùng');
    ok(res, userJson(user));
  } catch (e) {
    next(e);
  }
});

// PATCH /api/v1/users/me: cập nhật hồ sơ cá nhân (tên, SĐT, địa chỉ, múi giờ, ngày sinh, sức khỏe); requireAuthMiddleware; quyền: chủ tài khoản
// Endpoint PATCH /me: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.patch('/me', requireAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod toàn bộ hồ sơ → 400 kèm chi tiết lỗi nếu sai
    const parsed = profileSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest(parsed.error.errors.map((e) => e.message).join('; '));

    // Cập nhật các field có trong body cho chính currentUserId → 404 nếu không có bản ghi
    const user = await NguoiDung.findByIdAndUpdate(currentUserId(req), profileUpdates(parsed.data), { new: true });
    if (!user) throw notFound('Không tìm thấy người dùng');
    ok(res, userJson(user));
  } catch (e) {
    next(e);
  }
});

const notifSettingsSchema = z.object({
  snoozeMinutes: z.number().int().min(SNOOZE_MINUTES_MIN).max(SNOOZE_MINUTES_MAX).optional(),
  snoozeMax: z.number().int().min(SNOOZE_MAX_MIN).max(SNOOZE_MAX_MAX).optional(),
});

// Cài đặt thông báo/nhắc lại (M08) — merge vào users.tuy_chon (Mixed)
// Endpoint PATCH /me/notification-settings: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.patch('/me/notification-settings', requireAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = notifSettingsSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest(parsed.error.errors.map((e) => e.message).join('; '));

    const user = await NguoiDung.findById(currentUserId(req));
    if (!user) throw notFound('Không tìm thấy người dùng');

    const tuy_chon = { ...(user.tuy_chon ?? {}), ...parsed.data };
    user.tuy_chon = tuy_chon;
    await user.save();
    ok(res, { tuy_chon: user.tuy_chon });
  } catch (e) {
    next(e);
  }
});

const deviceSchema = z.object({
  fcm_token: z.string().min(1).max(512),
  nen_tang: z.enum(['web', 'android', 'ios']),
  trinh_duyet: z.string().max(255).optional(),
});

// Endpoint POST /devices/register: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/devices/register', requireAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = deviceSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Dữ liệu thiết bị không hợp lệ');
    let device = await ThietBi.findOne({ fcm_token: parsed.data.fcm_token });
    if (!device) {
      device = await ThietBi.create({
        nguoi_dung_id: currentUserId(req),
        fcm_token: parsed.data.fcm_token,
        nen_tang: parsed.data.nen_tang,
        trinh_duyet: parsed.data.trinh_duyet ?? null,
        bat_thong_bao: true,
        lan_cuoi_thay: new Date(),
        trang_thai: 'active',
      });
    } else {
      device.nguoi_dung_id = currentUserId(req) as never;
      device.nen_tang = parsed.data.nen_tang;
      device.trang_thai = 'active';
      device.bat_thong_bao = true;
      device.lan_cuoi_thay = new Date();
      await device.save();
    }
    ok(res, { id: device._id, nen_tang: device.nen_tang });
  } catch (e) {
    next(e);
  }
});

// Endpoint DELETE /devices/unregister: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.delete('/devices/unregister', requireAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ fcm_token: z.string().min(1) }).safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Thiếu fcm_token');
    await ThietBi.findOneAndDelete({ fcm_token: parsed.data.fcm_token, nguoi_dung_id: currentUserId(req) });
    ok(res, { removed: true });
  } catch (e) {
    next(e);
  }
});

/**
 * Gửi email xác minh bằng mẫu HTML của dự án (Nodemailer) thay vì mẫu mặc định
 * của Firebase. Frontend gọi endpoint này sau khi đăng ký / khi người dùng bấm
 * "gửi lại email xác minh".
 */
// Endpoint POST /me/send-verification-email: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/me/send-verification-email', requireFirebaseAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isMailConfigured()) {
      throw badRequest('Máy chủ chưa cấu hình email (SMTP). Vui lòng liên hệ quản trị viên.');
    }

    const uid = req.user!.uid;
    const fbUser = await getFirebaseUserByUid(uid);
    if (!fbUser?.email) throw badRequest('Tài khoản không có email để xác minh.');
    if (fbUser.email.toLowerCase().endsWith('@med.local')) {
      ok(res, { sent: false, reason: 'internal_phone_account' });
      return;
    }
    if (fbUser.emailVerified) {
      ok(res, { sent: false, reason: 'already_verified' });
      return;
    }

    const link = await generateVerificationLink(fbUser.email, env.APP_PUBLIC_URL);
    await sendVerificationEmailMail(fbUser.email, link);
    ok(res, { sent: true });
  } catch (e) {
    next(e);
  }
});

export default router;
