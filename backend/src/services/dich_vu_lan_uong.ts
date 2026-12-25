import { Types } from 'mongoose';
import { LanUongThuoc, DoseStatus } from '../models/LanUongThuoc';
import { LichUongThuoc } from '../models/LichUongThuoc';
import { MedicationDoc } from '../models/Thuoc';
import { NguoiDung } from '../models/NguoiDung';
import { badRequest, conflict, forbidden, notFound } from '../utils/loi';
import { writeAudit } from '../utils/nhat_ky_he_thong';
import { addMinutes, isSameLocalDay, isSameLocalDayAs, localDateTimeToUtc } from '../utils/thoi_gian';
import { env } from '../config/moi_truong';
import { readSnoozeSettings } from '../utils/tuy_chon';

// OVERDUE_AFTER_MINUTES: quá giờ dự kiến 15 phút thì chuyển pending → overdue
export const OVERDUE_AFTER_MINUTES = 15;
// MISSED_AFTER_MINUTES: quá giờ dự kiến 30 phút thì chuyển missed, đồng thời là trần cho giờ hoãn nhắc lại
export const MISSED_AFTER_MINUTES = 30;

// CONFIRMABLE / SNOOZABLE: trạng thái cho phép xác nhận uống / cho phép hoãn nhắc lại
const CONFIRMABLE: DoseStatus[] = ['pending', 'snoozed', 'overdue'];
const SNOOZABLE: DoseStatus[] = ['pending', 'snoozed', 'overdue'];

// confirmDose: xác nhận lần uống (doseId, userId, clientRequestId, tz); cập nhật atomic sang 'confirmed', đánh dấu xác nhận trễ nếu uống muộn trong cùng ngày địa phương và ghi audit; trả về bản ghi liều
export async function confirmDose(
  doseId: string,
  userId: string,
  clientRequestId: string,
  tz: string = env.TZ_DEFAULT,
) {
  if (!Types.ObjectId.isValid(doseId) || !Types.ObjectId.isValid(userId)) throw notFound('Không tìm thấy lần uống');

  // findOneAndUpdate atomic: chỉ xác nhận khi thuộc đúng người dùng và còn trạng thái cho phép, tránh race với cron/xác nhận khác
  const dose = await LanUongThuoc.findOneAndUpdate(
    { _id: doseId, nguoi_dung_id: userId, trang_thai: { $in: CONFIRMABLE } },
    {
      $set: {
        trang_thai: 'confirmed',
        thoi_gian_xac_nhan: new Date(),
        // client_request_id: mã do client sinh ra để nhận diện và chống xử lý trùng khi retry
        client_request_id: clientRequestId,
        // Xóa hoan_den (thời điểm hoãn nhắc lại) sau khi đã xác nhận
        hoan_den: null,
      },
    },
    { new: true },
  );

  if (dose) {
    // "Muộn" = xác nhận sau giờ dự kiến nhưng VẪN TRONG NGÀY ĐỊA PHƯƠNG của người dùng
    const isLate = new Date() > dose.thoi_gian_du_kien && isSameLocalDay(dose.thoi_gian_du_kien, tz);
    if (isLate) {
      dose.xac_nhan_tre = true;
      await dose.save();
    }
    await writeAudit({
      nguoi_dung_id: userId,
      doi_tuong: 'dose',
      doi_tuong_id: dose._id,
      hanh_dong: 'confirm',
      chi_tiet: { is_late: isLate },
    });
    return dose;
  }

  const existing = await LanUongThuoc.findById(doseId);
  if (!existing) throw notFound('Không tìm thấy lần uống');
  if (existing.nguoi_dung_id.toString() !== userId) throw forbidden();
  // Idempotent: cùng client_request_id và đã confirmed → trả lại bản ghi cũ thay vì báo xung đột
  if (existing.trang_thai === 'confirmed' && existing.client_request_id === clientRequestId) return existing;
  throw conflict('Lần uống này đã được xác nhận hoặc trạng thái không cho phép');
}

/**
 * Lý do từ chối nhắc lại (B8), hoặc `null` nếu hợp lệ:
 * - `DAY`: giờ nhắc lại vượt quá 23:59 giờ địa phương của ngày có lần uống
 * - `LIMIT`: vượt quá `thoi_gian_du_kien + MISSED_AFTER_MINUTES`
 */
// snoozeDenyReason: kiểm tra thời điểm hoãn `until` so với liều `doseScheduledAt` theo múi giờ `tz`; trả về 'DAY' (vượt ngày), 'LIMIT' (vượt MISSED_AFTER_MINUTES) hoặc null nếu hợp lệ
export function snoozeDenyReason(
  doseScheduledAt: Date,
  until: Date,
  tz: string,
): 'DAY' | 'LIMIT' | null {
  // Không được hoãn sang ngày địa phương khác của lần uống
  if (!isSameLocalDayAs(until, doseScheduledAt, tz)) return 'DAY';
  // Giờ hoãn không vượt quá giờ dự kiến + MISSED_AFTER_MINUTES
  if (until.getTime() > addMinutes(doseScheduledAt, MISSED_AFTER_MINUTES).getTime()) return 'LIMIT';
  return null;
}

// snoozeDose: hoãn nhắc lần uống (doseId, userId, tz, now) theo cài đặt người dùng; cập nhật atomic 'snoozed', hoan_den và tăng so_lan_hoan; trả về bản ghi liều
export async function snoozeDose(
  doseId: string,
  userId: string,
  tz: string = env.TZ_DEFAULT,
  now: Date = new Date(),
) {
  if (!Types.ObjectId.isValid(doseId) || !Types.ObjectId.isValid(userId)) throw notFound('Không tìm thấy lần uống');

  const existing = await LanUongThuoc.findOne({ _id: doseId, nguoi_dung_id: userId });
  if (!existing) throw notFound('Không tìm thấy lần uống');
  if (!SNOOZABLE.includes(existing.trang_thai)) {
    throw conflict('Trạng thái hiện tại không cho phép nhắc lại');
  }

  // Cài đặt nhắc lại do người dùng chỉnh ở M08 (mặc định 10 phút × 3 lần)
  const user = await NguoiDung.findById(userId);
  const { minutes, max } = readSnoozeSettings(user?.tuy_chon);

  // so_lan_hoan: số lần đã hoãn của liều này, không vượt quá max
  if (existing.so_lan_hoan >= max) {
    throw conflict(`Đã nhắc lại tối đa ${max} lần`);
  }
  // until / hoan_den: thời điểm sẽ bắn push nhắc lại
  const until = addMinutes(now, minutes);
  const deny = snoozeDenyReason(existing.thoi_gian_du_kien, until, tz);
  if (deny === 'DAY') {
    throw conflict('Giờ nhắc lại vượt quá 23:59 giờ địa phương của ngày uống thuốc');
  }
  if (deny === 'LIMIT') {
    throw conflict('Giờ nhắc lại vượt quá thời gian cho phép của lần uống');
  }

  // findOneAndUpdate atomic: điều kiện so_lan_hoan < max chặn hoãn quá số lần khi có nhiều request đồng thời
  const dose = await LanUongThuoc.findOneAndUpdate(
    {
      _id: doseId,
      nguoi_dung_id: userId,
      trang_thai: { $in: SNOOZABLE },
      so_lan_hoan: { $lt: max },
    },
    { $set: { trang_thai: 'snoozed', hoan_den: until }, $inc: { so_lan_hoan: 1 } },
    { new: true },
  );
  if (!dose) throw conflict('Không thể nhắc lại lần uống này');
  return dose;
}

// cannotTakeDose: ghi nhận không thể uống (doseId, userId, reason 1-500 ký tự); cập nhật atomic sang 'cannot_take', lưu lý do, xóa hoan_den và ghi audit; trả về bản ghi liều
export async function cannotTakeDose(doseId: string, userId: string, reason: string) {
  if (!reason || reason.trim().length === 0 || reason.length > 500) {
    throw badRequest('Lý do không thể uống là bắt buộc (1–500 ký tự)');
  }
  if (!Types.ObjectId.isValid(doseId) || !Types.ObjectId.isValid(userId)) throw notFound('Không tìm thấy lần uống');

  // Chỉ chuyển khi chưa có kết quả cuối (chưa confirmed / chưa cannot_take)
  const dose = await LanUongThuoc.findOneAndUpdate(
    { _id: doseId, nguoi_dung_id: userId, trang_thai: { $nin: ['confirmed', 'cannot_take'] } },
    { $set: { trang_thai: 'cannot_take', ly_do_khong_uong: reason, hoan_den: null } },
    { new: true },
  );
  if (!dose) {
    const existing = await LanUongThuoc.findById(doseId);
    if (!existing) throw notFound('Không tìm thấy lần uống');
    throw conflict('Lần uống đã được ghi nhận');
  }
  await writeAudit({
    nguoi_dung_id: userId,
    doi_tuong: 'dose',
    doi_tuong_id: dose._id,
    hanh_dong: 'cannot_take',
  });
  return dose;
}

// transitionOverdueAndMissed: cron chuyển liều theo ngưỡng OVERDUE_AFTER_MINUTES / MISSED_AFTER_MINUTES; trả về số liều chuyển sang overdue và missed
export async function transitionOverdueAndMissed(): Promise<{ overdue: number; missed: number }> {
  const now = new Date();
  // Mốc quá giờ: overdueBefore = now - 15p, missedBefore = now - 30p
  const overdueBefore = addMinutes(now, -OVERDUE_AFTER_MINUTES);
  const missedBefore = addMinutes(now, -MISSED_AFTER_MINUTES);

  // Liều pending cách giờ dự kiến 15-30 phút → overdue
  const overdueResult = await LanUongThuoc.updateMany(
    { trang_thai: 'pending', thoi_gian_du_kien: { $lte: overdueBefore, $gt: missedBefore } },
    { $set: { trang_thai: 'overdue' } },
  );

  // Mọi liều chưa có kết quả cuối quá 30 phút (kể cả đã hoãn/overdue) → missed
  const missedResult = await LanUongThuoc.updateMany(
    { trang_thai: { $in: ['pending', 'snoozed', 'overdue'] }, thoi_gian_du_kien: { $lte: missedBefore } },
    { $set: { trang_thai: 'missed' } },
  );

  return { overdue: overdueResult.modifiedCount, missed: missedResult.modifiedCount };
}

export interface GenerateDosesResult {
  created: number;
  skipped: number;
}

// generateUpcomingDoses: sinh lần uống cho `days` ngày tới theo lịch active và múi giờ `tz` (có thể lọc onlyScheduleId/onlyUserId); bỏ qua trùng nhờ index; trả về {created, skipped}
export async function generateUpcomingDoses(
  days: number,
  tz: string,
  onlyScheduleId?: string,
  onlyUserId?: string,
): Promise<GenerateDosesResult> {
  const now = new Date();
  const end = addMinutes(now, days * 24 * 60);

  const filter: Record<string, unknown> = { trang_thai: 'active' };
  if (onlyScheduleId) filter._id = onlyScheduleId;
  if (onlyUserId) filter.nguoi_dung_id = onlyUserId;
  // populate dùng virtual `thuoc` (xem models/LichUongThuoc.ts)
  const schedules = await LichUongThuoc.find(filter).populate('thuoc');

  let created = 0;
  let skipped = 0;

  for (const schedule of schedules) {
    const medication = (schedule as unknown as { thuoc: MedicationDoc | null }).thuoc;
    if (!medication || medication.trang_thai !== 'active') continue;

    const [h, m] = schedule.gio_uong.split(':').map(Number);
    const daysBetween = Math.ceil((end.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));

    for (let d = 0; d <= daysBetween; d++) {
      const day = new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
      const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(day);
      if (ymd < schedule.hieu_luc_tu) continue;
      if (schedule.hieu_luc_den && ymd > schedule.hieu_luc_den) continue;

      const scheduledAt = localDateTimeToUtc(ymd, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, tz);
      if (scheduledAt < now) continue;

      try {
        // phien_ban_lich: gắn phiên bản lịch hiện tại để lần uống lưu đúng cấu hình giờ khi sinh
        await LanUongThuoc.create({
          lich_uong_thuoc_id: schedule._id,
          thuoc_id: medication._id,
          nguoi_dung_id: schedule.nguoi_dung_id,
          thoi_gian_du_kien: scheduledAt,
          phien_ban_lich: schedule.phien_ban_hien_tai,
        });
        created++;
      } catch {
        // create lỗi thường do index chống trùng (lịch + thời điểm) → tính skipped
        skipped++;
      }
    }
  }

  return { created, skipped };
}

// CANCELABLE: trạng thái chưa có kết quả cuối — chỉ những liều này bị xóa khi ngừng/đổi lịch
const CANCELABLE: DoseStatus[] = ['pending', 'snoozed', 'overdue'];

/**
 * B15 — ngừng thuốc: xóa các lần uống TƯƠNG LAI chưa có kết quả cuối của một thuốc.
 * Lần uống trong quá khứ (và lần đã xác nhận) giữ nguyên làm lịch sử.
 */
export async function deleteFutureDosesForMedication(
  medicationId: string,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const res = await LanUongThuoc.deleteMany({
    thuoc_id: medicationId,
    nguoi_dung_id: userId,
    trang_thai: { $in: CANCELABLE },
    thoi_gian_du_kien: { $gt: now },
  });
  return res.deletedCount;
}

/**
 * Xóa các lần uống TƯƠNG LAI chưa có kết quả cuối của MỘT lịch (dùng khi xóa/ngừng một lịch).
 * Lần uống trong quá khứ và lần đã xác nhận giữ nguyên làm lịch sử.
 */
export async function deleteFutureDosesForSchedule(
  scheduleId: string,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const res = await LanUongThuoc.deleteMany({
    lich_uong_thuoc_id: scheduleId,
    nguoi_dung_id: userId,
    trang_thai: { $in: CANCELABLE },
    thoi_gian_du_kien: { $gt: now },
  });
  return res.deletedCount;
}

/**
 * B14 — đổi giờ lịch đang hoạt động: xóa lần uống TƯƠNG LAI theo lịch cũ rồi sinh lại
 * theo cấu hình/phiên bản mới. Lần uống trong quá khứ giữ nguyên phiên bản cũ.
 */
export async function regenerateScheduleDoses(
  scheduleId: string,
  userId: string,
  tz: string,
  now: Date = new Date(),
): Promise<number> {
  await LanUongThuoc.deleteMany({
    lich_uong_thuoc_id: scheduleId,
    nguoi_dung_id: userId,
    trang_thai: { $in: CANCELABLE },
    thoi_gian_du_kien: { $gt: now },
  });
  const result = await generateUpcomingDoses(env.DOSE_GENERATION_DAYS, tz, scheduleId);
  return result.created;
}
