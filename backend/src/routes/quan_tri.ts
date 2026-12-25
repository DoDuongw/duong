import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  currentUserRole,
  currentUserId,
  requireAdminMiddleware,
  requireAuthMiddleware,
  requireStaffMiddleware,
} from '../middlewares/xac_thuc';
import { ok } from '../middlewares/xu_ly_loi';
import { badRequest, forbidden, notFound } from '../utils/loi';
import {
  getSummary,
  listAuditLogs,
  listDevices,
  listFailedNotifications,
  listUsers,
  setUserDisabled,
  setUserRole,
  deleteUserPermanently,
} from '../services/dich_vu_quan_tri';

/**
 * API vận hành — tài khoản users.vai_tro = 'manager' hoặc 'admin'.
 * Đặt lại mật khẩu và đổi vai trò chỉ dành cho admin.
 * Đây là khu vực vận hành riêng (/admin trên web), không phải màn hình M09.
 */
const router = Router();

router.use(requireAuthMiddleware, requireStaffMiddleware);

const listQuerySchema = z.object({
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(50).optional(),
});

// GET /api/v1/admin/summary: tổng hợp số liệu vận hành; requireAuthMiddleware + requireStaffMiddleware; quyền: manager/admin
// Endpoint GET /summary: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/summary', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    // Gọi service tổng hợp số liệu và trả về
    ok(res, await getSummary());
  } catch (e) {
    next(e);
  }
});

// GET /api/v1/admin/users: danh sách người dùng có tìm kiếm/phân trang; requireAuthMiddleware + requireStaffMiddleware; quyền: manager/admin
// Endpoint GET /users: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/users', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod query q/page/pageSize (pageSize tối đa 50) → 400 nếu sai
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) throw badRequest(parsed.error.errors.map((e) => e.message).join('; '));
    // Ủy quyền truy vấn cho service quản trị
    ok(res, await listUsers(parsed.data));
  } catch (e) {
    next(e);
  }
});

function targetUserId(req: Request): string {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) throw notFound('Không tìm thấy người dùng');
  return id;
}

const statusSchema = z.object({ disabled: z.boolean() });

// PATCH /api/v1/admin/users/:id/status: khóa/mở khóa tài khoản người dùng; requireAuthMiddleware + requireStaffMiddleware; quyền: manager/admin (service kiểm tra không tự khóa mình/khóa cấp cao hơn)
// Endpoint PATCH /users/:id/status: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.patch('/users/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod body.disabled → 400 nếu thiếu/sai kiểu
    const parsed = statusSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw badRequest('Thiếu trạng thái khóa (disabled: true/false)');
    // Truyền actorId/actorRole + targetUserId cho service để kiểm tra quyền và ghi audit
    ok(
      res,
      await setUserDisabled(
        currentUserId(req),
        currentUserRole(req),
        targetUserId(req),
        parsed.data.disabled,
      ),
    );
  } catch (e) {
    next(e);
  }
});

// POST /api/v1/admin/users/:id/reset-password: từ chối đặt lại mật khẩu thay người dùng; requireAuthMiddleware + requireStaffMiddleware + requireAdminMiddleware; quyền: admin (luôn trả 403)
router.post(
  '/users/:id/reset-password',
  requireAdminMiddleware,
  async (_req: Request, _res: Response, next: NextFunction) => {
    // Chủ động chặn để bảo mật → 403, người dùng tự đổi mật khẩu trong ứng dụng
    next(forbidden('Vì bảo mật, quản trị viên không được phép đổi/đặt lại mật khẩu của người dùng. Người dùng hãy tự đổi mật khẩu trong mục Hồ sơ/Cài đặt.'));
  },
);

const roleSchema = z.object({ vai_tro: z.enum(['user', 'manager', 'admin']) });

// PATCH /api/v1/admin/users/:id/role: thay đổi vai trò tài khoản (user/manager/admin); requireAuthMiddleware + requireStaffMiddleware + requireAdminMiddleware; quyền: admin
router.patch(
  '/users/:id/role',
  requireAdminMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Validate Zod vai_tro → 400 nếu không thuộc 3 giá trị cho phép
      const parsed = roleSchema.safeParse(req.body ?? {});
      if (!parsed.success) throw badRequest('Vai trò phải là user, manager hoặc admin');
      // Gọi service đổi vai trò (kiểm tra quyền của actor và ghi audit)
      ok(res, await setUserRole(currentUserId(req), targetUserId(req), parsed.data.vai_tro));
    } catch (e) {
      next(e);
    }
  },
);

// DELETE /api/v1/admin/users/:id: xóa vĩnh viễn tài khoản và dữ liệu liên quan; requireAuthMiddleware + requireStaffMiddleware + requireAdminMiddleware; quyền: admin
// Endpoint DELETE /users/:id: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.delete('/users/:id', requireAdminMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Lấy vai trò actor để service chặn xóa chính mình / xóa cấp cao hơn
    const actorRole = currentUserRole(req) ?? 'user';
    ok(res, await deleteUserPermanently(currentUserId(req), targetUserId(req), actorRole));
  } catch (e) {
    next(e);
  }
});

const limitSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).optional() });

// GET /api/v1/admin/notifications: danh sách thông báo gửi thất bại; requireAuthMiddleware + requireStaffMiddleware; quyền: manager/admin
// Endpoint GET /notifications: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/notifications', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod query.limit (1–100, mặc định 20) → 400 nếu sai
    const parsed = limitSchema.safeParse(req.query);
    if (!parsed.success) throw badRequest('Tham số limit không hợp lệ');
    ok(res, await listFailedNotifications(parsed.data.limit ?? 20));
  } catch (e) {
    next(e);
  }
});

// GET /api/v1/admin/audit-logs: nhật ký kiểm toán hệ thống; requireAuthMiddleware + requireStaffMiddleware; quyền: manager/admin
// Endpoint GET /audit-logs: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod query.limit (1–100, mặc định 20) → 400 nếu sai
    const parsed = limitSchema.safeParse(req.query);
    if (!parsed.success) throw badRequest('Tham số limit không hợp lệ');
    ok(res, await listAuditLogs(parsed.data.limit ?? 20));
  } catch (e) {
    next(e);
  }
});

// GET /api/v1/admin/devices: danh sách thiết bị đã đăng ký push; requireAuthMiddleware + requireStaffMiddleware; quyền: manager/admin
// Endpoint GET /devices: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.get('/devices', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Validate Zod query.limit (1–100, mặc định 30) → 400 nếu sai
    const parsed = limitSchema.safeParse(req.query);
    if (!parsed.success) throw badRequest('Tham số limit không hợp lệ');
    ok(res, await listDevices(parsed.data.limit ?? 30));
  } catch (e) {
    next(e);
  }
});

export default router;
