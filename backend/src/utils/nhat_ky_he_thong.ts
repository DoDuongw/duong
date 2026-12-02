import { Types } from 'mongoose';
import { NhatKyHeThong } from '../models/NhatKyHeThong';

interface AuditEntry {
  nguoi_dung_id: string | Types.ObjectId;
  doi_tuong: string;
  doi_tuong_id: string | Types.ObjectId;
  hanh_dong: string;
  chi_tiet?: Record<string, unknown> | null;
}

/** Ghi một bản ghi kiểm toán với cùng cấu trúc ở mọi route/service. */
export function writeAudit(entry: AuditEntry) {
  return NhatKyHeThong.create({ ...entry, chi_tiet: entry.chi_tiet ?? null });
}
