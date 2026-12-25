import type { FilterQuery } from 'mongoose';
import { NguoiDung, UserDoc, UserRole } from '../models/NguoiDung';
import { Thuoc } from '../models/Thuoc';
import { LichUongThuoc } from '../models/LichUongThuoc';
import { LanUongThuoc } from '../models/LanUongThuoc';
import { KetNoiNguoiThan } from '../models/KetNoiNguoiThan';
import { LoiMoiNguoiThan } from '../models/LoiMoiNguoiThan';
import { ThietBi } from '../models/ThietBi';
import { NhatKyThongBao } from '../models/NhatKyThongBao';
import { NhatKyHeThong } from '../models/NhatKyHeThong';
import { NhatKySucKhoe } from '../models/NhatKySucKhoe';
import { LichSuThongBao } from '../models/LichSuThongBao';
import { PhienBanLich } from '../models/PhienBanLich';
import {
  deleteFirebaseUser,
  isFirebaseReady,
  revokeFirebaseRefreshTokens,
  setFirebaseUserDisabled,
} from '../config/firebase';
import { badRequest, forbidden, notFound, serviceUnavailable } from '../utils/loi';
import { notificationErrorLabel } from '../utils/nhan_thong_bao';
import { writeAudit } from '../utils/nhat_ky_he_thong';

/**
 * Dịch vụ quản trị (chỉ đọc + khóa/mở + đặt lại mật khẩu + đổi vai trò).
 *
 * Nguyên tắc riêng tư: danh sách người dùng KHÔNG trả nội dung y tế
 * (tên thuốc, ghi chú, lý do không uống) — chỉ trả số đếm phục vụ vận hành.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PAGE_SIZE = 50;

type UserWithTimestamps = UserDoc & { createdAt: Date; updatedAt: Date };

// H?m escapeRegex: th?c hi?n nghi?p v? "escapeRegex" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface AdminSummary {
  users: number;
  disabledUsers: number;
  activeMedications: number;
  doses24h: number;
  confirmed24h: number;
  activeConnections: number;
  activeDevices: number;
  failedNotifications24h: number;
}

/** Số liệu tổng quan 24 giờ qua — không chứa dữ liệu y tế chi tiết */
export async function getSummary(): Promise<AdminSummary> {
  const now = new Date();
  const since = new Date(now.getTime() - DAY_MS);
  const [users, disabledUsers, activeMedications, doses24h, confirmed24h, activeConnections, activeDevices, failedNotifications24h] =
    await Promise.all([
      NguoiDung.countDocuments({}),
      NguoiDung.countDocuments({ thoi_gian_vo_hieu_hoa: { $ne: null } }),
      Thuoc.countDocuments({ trang_thai: 'active' }),
      LanUongThuoc.countDocuments({ thoi_gian_du_kien: { $gte: since, $lte: now } }),
      LanUongThuoc.countDocuments({ thoi_gian_du_kien: { $gte: since, $lte: now }, trang_thai: 'confirmed' }),
      KetNoiNguoiThan.countDocuments({ trang_thai: 'active' }),
      ThietBi.countDocuments({ trang_thai: 'active' }),
      NhatKyThongBao.countDocuments({ trang_thai: 'failed', gui_luc: { $gte: since, $lte: now } }),
    ]);

  return {
    users,
    disabledUsers,
    activeMedications,
    doses24h,
    confirmed24h,
    activeConnections,
    activeDevices,
    failedNotifications24h,
  };
}

interface AdminUserItem {
  id: string;
  ho_ten: string | null;
  vai_tro: UserRole;
  disabled: boolean;
  createdAt: string;
}

export interface AdminUserPage {
  items: AdminUserItem[];
  page: number;
  pageSize: number;
  total: number;
}

interface CountRow {
  _id: unknown;
  count?: number;
  total?: number;
  confirmed?: number;
}

/** Danh sách người dùng + số đếm vận hành (không có tên thuốc/lý do y tế) */
export async function listUsers(input: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminUserPage> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(input.pageSize ?? 20)));
  const q = (input.q ?? '').trim();

  // Khu vực quản trị chỉ tra cứu tên hiển thị; không tìm kiếm hay trả thông tin liên hệ/sức khỏe.
  const filter: FilterQuery<UserDoc> = {};
  if (q) filter.ho_ten = new RegExp(escapeRegex(q), 'i');

  const [total, users] = await Promise.all([
    NguoiDung.countDocuments(filter),
    NguoiDung.find(filter)
      .select('ho_ten vai_tro thoi_gian_vo_hieu_hoa createdAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize),
  ]);

  const rows = users as unknown as UserWithTimestamps[];
  return {
    items: rows.map((u) => ({
      id: String(u._id),
      ho_ten: u.ho_ten,
      vai_tro: u.vai_tro ?? 'user',
      disabled: Boolean(u.thoi_gian_vo_hieu_hoa),
      createdAt: u.createdAt.toISOString(),
    })),
    page,
    pageSize,
    total,
  };
}

export interface AdminFailedNotification {
  loai: string;
  kenh: string;
  /** Nhãn lỗi kỹ thuật đã tổng hợp; không chứa người nhận hoặc nội dung thông báo. */
  loi: string;
  errorCode: string | null;
  count: number;
}

/**
 * Thống kê lỗi gửi trong 30 ngày theo nhóm kỹ thuật.
 * Không trả người nhận, mã liều, nội dung hay thời điểm từng thông báo.
 */
export async function listFailedNotifications(limit = 100): Promise<AdminFailedNotification[]> {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const groups = await NhatKyThongBao.aggregate<{
    _id: { loai: string; kenh: string; loi: string | null };
    count: number;
  }>([
    { $match: { trang_thai: 'failed', gui_luc: { $gte: since } } },
    { $group: { _id: { loai: '$loai', kenh: '$kenh', loi: '$loi' }, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: Math.min(100, Math.max(1, Math.floor(limit))) },
  ]);

  return groups.map((group) => ({
    loai: group._id.loai,
    kenh: group._id.kenh,
    loi: notificationErrorLabel(group._id.loi),
    errorCode: group._id.loi,
    count: group.count,
  }));
}

export interface AdminAuditItem {
  id: string;
  hanh_dong: string;
  createdAt: string;
}

/** Nhật ký thao tác gần đây (kèm thao tác của quản trị) */

export interface AdminDeviceItem {
  id: string;
  userId: string;
  userName: string | null;
  userPhone: string | null;
  nen_tang: string;
  trinh_duyet: string | null;
  trang_thai: string;
  bat_thong_bao: boolean;
  lan_cuoi_thay: string | null;
  createdAt: string;
}

/** Danh s?ch thi?t b?/phi?n ?ang d?ng (?? qu?n tr? xem ho?t ??ng t?i kho?n/thi?t b?) */
export async function listDevices(limit = 30): Promise<AdminDeviceItem[]> {
  interface DevicePopulated {
    createdAt?: Date;
    nguoi_dung_id?: { _id?: unknown; ho_ten?: string | null; so_dien_thoai?: string | null } | null;
  }
  const docs = await ThietBi.find({})
    .sort({ lan_cuoi_thay: -1, createdAt: -1 })
    .limit(Math.min(100, Math.max(1, Math.floor(limit))))
    .populate('nguoi_dung_id', 'ho_ten so_dien_thoai');

  return docs.map((d) => {
    const p = d as unknown as DevicePopulated;
    const u = p.nguoi_dung_id as any;
    return {
      id: String(d._id),
      userId: u?._id ? String(u._id) : String((d as any).nguoi_dung_id ?? ''),
      userName: u?.ho_ten ?? null,
      userPhone: u?.so_dien_thoai ?? null,
      nen_tang: (d as any).nen_tang ?? 'web',
      trinh_duyet: (d as any).trinh_duyet ?? null,
      trang_thai: (d as any).trang_thai ?? 'active',
      bat_thong_bao: Boolean((d as any).bat_thong_bao),
      lan_cuoi_thay: (d as any).lan_cuoi_thay ? new Date((d as any).lan_cuoi_thay).toISOString() : null,
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
    };
  });
}
/** Chỉ ghi nhận thao tác quản trị tài khoản; không trả nhật ký hoạt động cá nhân. */
export async function listAuditLogs(limit = 20): Promise<AdminAuditItem[]> {
  const ADMIN_ACTIONS = ['admin_lock', 'admin_unlock', 'admin_set_role', 'admin_delete_user'];
  const docs = await NhatKyHeThong.find({ hanh_dong: { $in: ADMIN_ACTIONS } })
    .sort({ createdAt: -1 })
    .limit(Math.min(100, Math.max(1, Math.floor(limit))));

  return docs.map((d) => {
    const timestamped = d as unknown as { createdAt: Date };
    return {
      id: String(d._id),
      hanh_dong: d.hanh_dong,
      createdAt: timestamped.createdAt.toISOString(),
    };
  });
}

// H?m firebaseFailure: th?c hi?n nghi?p v? "firebaseFailure" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
function firebaseFailure(action: string): never {
  throw serviceUnavailable(`Không kết nối được Firebase để ${action}. Kiểm tra FIREBASE_* trong backend/.env`);
}

/** Khóa/mở tài khoản: cập nhật Firebase trước, rồi lưu trạng thái + nhật ký */
export async function setUserDisabled(
  actorId: string,
  actorRole: UserRole,
  targetId: string,
  disabled: boolean,
): Promise<{ id: string; disabled: boolean }> {
  if (actorId === targetId) throw badRequest('Không thể khóa tài khoản đang đăng nhập');

  const user = await NguoiDung.findById(targetId);
  if (!user) throw notFound('Không tìm thấy người dùng');
  if (!user.firebase_uid) throw badRequest('Người dùng chưa có tài khoản Firebase');
  if (actorRole === 'manager' && (user.vai_tro ?? 'user') !== 'user') {
    throw forbidden('Quản lý chỉ có thể khóa hoặc mở khóa tài khoản người dùng');
  }

  try {
    await setFirebaseUserDisabled(user.firebase_uid, disabled);
    if (disabled) await revokeFirebaseRefreshTokens(user.firebase_uid);
  } catch {
    firebaseFailure(disabled ? 'khóa tài khoản' : 'mở khóa tài khoản');
  }

  user.thoi_gian_vo_hieu_hoa = disabled ? new Date() : null;
  await user.save();

  await writeAudit({
    nguoi_dung_id: targetId,
    doi_tuong: 'user',
    doi_tuong_id: targetId,
    hanh_dong: disabled ? 'admin_lock' : 'admin_unlock',
    chi_tiet: { admin_id: actorId, admin_role: actorRole },
  });

  return { id: String(user._id), disabled: Boolean(user.thoi_gian_vo_hieu_hoa) };
}

/** Đổi vai trò tài khoản (chỉ admin; không tự hạ quyền; giữ ít nhất một admin đang hoạt động) */
export async function setUserRole(
  adminId: string,
  targetId: string,
  role: UserRole,
): Promise<{ id: string; vai_tro: UserRole }> {
  if (adminId === targetId) throw badRequest('Không thể đổi vai trò của chính mình');

  const user = await NguoiDung.findById(targetId);
  if (!user) throw notFound('Không tìm thấy người dùng');

  const previous = user.vai_tro ?? 'user';
  if (previous === role) return { id: String(user._id), vai_tro: role };

  if (previous === 'admin' && role !== 'admin' && !user.thoi_gian_vo_hieu_hoa) {
    const activeAdmins = await NguoiDung.countDocuments({
      vai_tro: 'admin',
      thoi_gian_vo_hieu_hoa: null,
    });
    if (activeAdmins <= 1) {
      throw badRequest('Không thể hạ quyền quản trị viên đang hoạt động cuối cùng');
    }
  }

  user.vai_tro = role;
  await user.save();

  await writeAudit({
    nguoi_dung_id: targetId,
    doi_tuong: 'user',
    doi_tuong_id: targetId,
    hanh_dong: 'admin_set_role',
    chi_tiet: { admin_id: adminId, from: previous, to: role },
  });

  return { id: String(user._id), vai_tro: role };
}

/** Xóa vĩnh viễn tài khoản người dùng (chỉ admin). Chỉ xóa tài khoản role = 'user'. Không tự xóa chính mình. Không xóa tài khoản admin/manager khác. */
export async function deleteUserPermanently(
  adminId: string,
  targetId: string,
  actorRole: UserRole,
): Promise<{ id: string; deleted: true }> {
  if (actorRole !== 'admin') throw forbidden('Chỉ quản trị viên mới có quyền xóa tài khoản');
  if (adminId === targetId) throw badRequest('Không thể xóa chính mình');

  const user = await NguoiDung.findById(targetId);
  if (!user) throw notFound('Không tìm thấy người dùng');

  if (user.vai_tro === 'admin' || user.vai_tro === 'manager') {
    throw badRequest('Không thể xóa tài khoản quản trị hoặc quản lý');
  }
  if ((user.vai_tro ?? 'user') !== 'user') {
    throw badRequest('Chỉ có thể xóa tài khoản người dùng');
  }

  const uid = String(user._id);

  // Gom ID truoc khi xoa cac bang chinh de don sach du lieu phu (log, lich su, phien ban...).
  const [doseIds, scheduleIds, deviceIds] = await Promise.all([
    LanUongThuoc.distinct('_id', { nguoi_dung_id: uid }),
    LichUongThuoc.distinct('_id', { nguoi_dung_id: uid }),
    ThietBi.distinct('_id', { nguoi_dung_id: uid }),
  ]);

  // Du lieu phu phai xoa truoc khi xoa dose/lich/thiet bi de khong tao ban ghi mo coi.
  await Promise.all([
    NhatKyThongBao.deleteMany({
      $or: [
        { lan_uong_thuoc_id: { $in: doseIds } },
        { thiet_bi_id: { $in: deviceIds } },
      ],
    }),
    LichSuThongBao.deleteMany({
      $or: [
        { nguoi_dung_id: uid },
        { lan_uong_thuoc_id: { $in: doseIds } },
      ],
    }),
    NhatKySucKhoe.deleteMany({
      $or: [
        { nguoi_dung_id: uid },
        { lan_uong_thuoc_id: { $in: doseIds } },
      ],
    }),
    PhienBanLich.deleteMany({
      $or: [
        { lich_uong_thuoc_id: { $in: scheduleIds } },
        { nguoi_thay_doi_id: uid },
      ],
    }),
    // Audit log cua nguoi dung bi xoa cung duoc xoa cung.
    NhatKyHeThong.deleteMany({ nguoi_dung_id: uid }),
  ]);

  await LanUongThuoc.deleteMany({ nguoi_dung_id: uid });
  await LichUongThuoc.deleteMany({ nguoi_dung_id: uid });
  await Thuoc.deleteMany({ nguoi_dung_id: uid });
  await ThietBi.deleteMany({ nguoi_dung_id: uid });
  await LoiMoiNguoiThan.deleteMany({ chu_so_huu_id: uid });
  await KetNoiNguoiThan.deleteMany({ $or: [{ chu_so_huu_id: uid }, { nguoi_than_id: uid }] });

  // Ghi audit voi admin la nguoi thuc hien, khong tro toi user sap bi xoa.
  await writeAudit({
    nguoi_dung_id: adminId,
    doi_tuong: 'user',
    doi_tuong_id: targetId,
    hanh_dong: 'admin_delete_user',
    chi_tiet: { admin_id: adminId, admin_role: actorRole, deleted_user_id: targetId },
  });

  try {
    if (user.firebase_uid && isFirebaseReady()) {
      try {
        await revokeFirebaseRefreshTokens(user.firebase_uid);
      } catch {
        // ignore
      }
      try {
        await deleteFirebaseUser(user.firebase_uid);
      } catch {
        // ignore - không để việc xóa Firebase chặn xóa dữ liệu MongoDB
      }
    }
  } catch {
    // ignore
  }

  await NguoiDung.deleteOne({ _id: targetId });
  return { id: targetId, deleted: true };
}
