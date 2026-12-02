import { Request } from 'express';
import { Types } from 'mongoose';
import { KetNoiNguoiThan } from '../models/KetNoiNguoiThan';
import { NguoiDung } from '../models/NguoiDung';
import { currentTimezone, currentUserId } from './xac_thuc';
import { env } from '../config/moi_truong';
import { forbidden } from '../utils/loi';

export interface OwnerAccess {
  /** Chủ hồ sơ mà yêu cầu này đọc dữ liệu (mặc định là chính người gọi) */
  ownerId: string;
  /** Múi giờ của chủ hồ sơ — dùng để quy đổi ngày/giờ địa phương */
  timezone: string;
  /** true khi người gọi là người thân đọc hộ hồ sơ khác */
  isRelative: boolean;
}

/**
 * Xác định chủ hồ sơ cho một yêu cầu đọc/ghi (M07 — phân quyền người thân):
 * - Không truyền `?ownerId=` → dùng `opts.fallbackOwnerId` (chủ của tài nguyên đang đọc,
 *   ví dụ `dose.nguoi_dung_id`) nếu có, ngược lại là chính người gọi.
 * - Chủ hồ sơ trùng chính mình → toàn quyền.
 * - Chủ hồ sơ khác → phải có kết nối `active` + `xem_lich`;
 *   nếu `opts.manage` thì cần thêm `quan_ly_thuoc`.
 * Không đủ quyền → 403 (không lộ sự tồn tại của hồ sơ).
 */
export async function resolveOwnerAccess(
  req: Request,
  opts: { manage?: boolean; fallbackOwnerId?: string } = {},
): Promise<OwnerAccess> {
  const callerId = currentUserId(req);
  const requested = req.query.ownerId
    ? String(req.query.ownerId)
    : (opts.fallbackOwnerId ?? callerId);

  if (requested === callerId) {
    return { ownerId: callerId, timezone: currentTimezone(req), isRelative: false };
  }

  if (!Types.ObjectId.isValid(requested)) throw forbidden('Không có quyền truy cập dữ liệu này');

  const conn = await KetNoiNguoiThan.findOne({
    chu_so_huu_id: requested,
    nguoi_than_id: callerId,
    trang_thai: 'active',
  });
  if (!conn || !conn.quyen.xem_lich) {
    throw forbidden('Không có quyền truy cập dữ liệu này');
  }
  if (opts.manage && !conn.quyen.quan_ly_thuoc) {
    throw forbidden('Không có quyền thiết lập thuốc cho hồ sơ này');
  }

  const owner = await NguoiDung.findById(requested);
  return {
    ownerId: requested,
    timezone: owner?.mui_gio || env.TZ_DEFAULT,
    isRelative: true,
  };
}
