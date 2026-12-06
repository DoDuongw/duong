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
  getFirebaseUserDetails,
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
  so_dien_thoai: string | null;
  email: string | null;
  emailVerified: boolean;
  vai_tro: UserRole;
  disabled: boolean;
  mui_gio: string;
  createdAt: string;
  medicationsActive: number;
  doses7d: number;
  confirmed7d: number;
  devicesActive: number;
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

  const filter: FilterQuery<UserDoc> = {};
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ ho_ten: pattern }, { so_dien_thoai: pattern }];
  }

  const [total, users] = await Promise.all([
    NguoiDung.countDocuments(filter),
    NguoiDung.find(filter)
      // `createdAt` là field hệ thống giữ nguyên tên thật.
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize),
  ]);

  const rows = users as unknown as UserWithTimestamps[];
  const ids = rows.map((u) => u._id);
  const since7d = new Date(Date.now() - 7 * DAY_MS);

  // Aggregation dùng tên field thật trong MongoDB (hiện là tiếng Việt).
  const [medRows, doseRows, deviceRows] = await Promise.all([
    Thuoc.aggregate<CountRow>([
      { $match: { nguoi_dung_id: { $in: ids }, trang_thai: 'active' } },
      { $group: { _id: '$nguoi_dung_id', count: { $sum: 1 } } },
    ]),
    LanUongThuoc.aggregate<CountRow>([
      { $match: { nguoi_dung_id: { $in: ids }, thoi_gian_du_kien: { $gte: since7d } } },
      {
        $group: {
          _id: '$nguoi_dung_id',
          total: { $sum: 1 },
          confirmed: { $sum: { $cond: [{ $eq: ['$trang_thai', 'confirmed'] }, 1, 0] } },
        },
      },
    ]),
    ThietBi.aggregate<CountRow>([
      { $match: { nguoi_dung_id: { $in: ids }, trang_thai: 'active' } },
      { $group: { _id: '$nguoi_dung_id', count: { $sum: 1 } } },
    ]),
  ]);

  const medsByUser = new Map(medRows.map((r) => [String(r._id), r.count ?? 0]));
  const dosesByUser = new Map(doseRows.map((r) => [String(r._id), r]));
  const devicesByUser = new Map(deviceRows.map((r) => [String(r._id), r.count ?? 0]));

  // Email không lưu trong MongoDB (Firebase giữ) — lấy 1 lần cho cả trang.
  let emails: Record<string, string | null> = {};
  let verified: Record<string, boolean> = {};
  if (isFirebaseReady()) {
    try {
      const details = await getFirebaseUserDetails(rows.map((u) => u.firebase_uid));
      for (const [uid, v] of Object.entries(details)) {
        emails[uid] = v.email;
        verified[uid] = v.emailVerified;
      }
    } catch {
      emails = {};
      verified = {};
    }
  }

  return {
    items: rows.map((u) => {
      const dose = dosesByUser.get(String(u._id));
      return {
        id: String(u._id),
        ho_ten: u.ho_ten,
        so_dien_thoai: u.so_dien_thoai,
        email: emails[u.firebase_uid] ?? null,
        emailVerified: verified[u.firebase_uid] ?? false,
        vai_tro: u.vai_tro ?? 'user',
        disabled: Boolean(u.thoi_gian_vo_hieu_hoa),
        mui_gio: u.mui_gio,
        createdAt: u.createdAt.toISOString(),
        medicationsActive: medsByUser.get(String(u._id)) ?? 0,
        doses7d: dose?.total ?? 0,
        confirmed7d: dose?.confirmed ?? 0,
        devicesActive: devicesByUser.get(String(u._id)) ?? 0,
      };
    }),
    page,
    pageSize,
    total,
  };
}

export interface AdminFailedNotification {
  id: string;
  loai: string;
  kenh: string;
  gui_luc: string;
  /** Nhãn tiếng Việt để hiển thị. */
  loi: string;
  /** Mã gốc trong notificationlogs — giữ lại để tra cứu kỹ thuật. */
  errorCode: string | null;
  lan_uong_thuoc_id: string;
}

/** Các lần gửi Web Push thất bại gần đây — dùng để phát hiện token chết/cấu hình sai */
export async function listFailedNotifications(limit = 20): Promise<AdminFailedNotification[]> {
  // Không dùng lean(): lean trả tên field thật và bỏ qua alias/toJSON transform.
  const docs = await NhatKyThongBao.find({ trang_thai: 'failed' })
    // sort() không dịch alias → dùng tên field thật.
    .sort({ gui_luc: -1 })
    .limit(Math.min(100, Math.max(1, Math.floor(limit))));

  return docs.map((d) => ({
    id: String(d._id),
    loai: d.loai,
    kenh: d.kenh,
    gui_luc: d.gui_luc.toISOString(),
    loi: notificationErrorLabel(d.loi),
    errorCode: d.loi,
    lan_uong_thuoc_id: String(d.lan_uong_thuoc_id),
  }));
}

export interface AdminAuditItem {
  id: string;
  hanh_dong: string;
  doi_tuong: string;
  doi_tuong_id: string;
  actorName: string | null;
  actorPhone: string | null;
  createdAt: string;
  chi_tiet: Record<string, unknown> | null;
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
export async function listAuditLogs(limit = 20): Promise<AdminAuditItem[]> {
  interface AuditPopulated {
    createdAt: Date;
    nguoi_dung?: { ho_ten?: string | null; so_dien_thoai?: string | null } | null;
  }

  const docs = await NhatKyHeThong.find({})
    // sort() không dịch alias → dùng tên field thật.
    .sort({ createdAt: -1 })
    .limit(Math.min(100, Math.max(1, Math.floor(limit))))
    .populate('nguoi_dung', 'ho_ten so_dien_thoai');

  return docs.map((d) => {
    const populated = d as unknown as AuditPopulated;
    return {
      id: String(d._id),
      hanh_dong: d.hanh_dong,
      doi_tuong: d.doi_tuong,
      doi_tuong_id: String(d.doi_tuong_id),
      actorName: populated.nguoi_dung?.ho_ten ?? null,
      actorPhone: populated.nguoi_dung?.so_dien_thoai ?? null,
      createdAt: populated.createdAt.toISOString(),
      chi_tiet: d.chi_tiet ?? null,
    };
  });
}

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
