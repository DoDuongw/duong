import { localYmd, todayLocal } from './thoi_gian';

/** Thông tin tiến độ liệu trình của một thuốc tại một ngày địa phương. */
export interface TreatmentInfo {
  /** Ngày thứ mấy của liệu trình (bắt đầu từ 1 tính từ ngay_bat_dau). */
  ngay_thu: number;
  /** Tổng số ngày của liệu trình nếu có ngay_ket_thuc, ngược lại null. */
  tong_ngay: number | null;
  /** Số ngày đã trải qua kể từ ngày bắt đầu tính đến hôm nay (tối thiểu 0). */
  so_ngay_da_dung: number;
  /** Số ngày còn lại tính từ hôm nay đến ngày kết thúc (chỉ có khi có hạn). */
  con_lai_ngay: number | null;
  /** Nhãn đầy đủ để hiển thị trong thông báo, ví dụ "Ngày thứ 3/14". */
  nhan: string;
}

/** Chênh lệch số ngày giữa hai ngày YYYY-MM-DD (to - from), không phụ thuộc múi giờ. */
function diffDays(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  if (![fy, fm, fd, ty, tm, td].every(Number.isFinite)) return 0;
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Tính tiến độ liệu trình từ ngay_bat_dau/ngay_ket_thuc của thuốc; trả null nếu thiếu ngày bắt đầu. */
export function treatmentInfo(
  medication: { ngay_bat_dau?: string | null; ngay_ket_thuc?: string | null } | null | undefined,
  targetYmd: string,
  todayYmd: string = targetYmd,
): TreatmentInfo | null {
  const start = medication?.ngay_bat_dau;
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;

  const end = medication?.ngay_ket_thuc && /^\d{4}-\d{2}-\d{2}$/.test(medication.ngay_ket_thuc)
    ? medication.ngay_ket_thuc
    : null;
  const ngay_thu = Math.max(1, diffDays(start, targetYmd) + 1);
  const tong_ngay = end ? Math.max(ngay_thu, diffDays(start, end) + 1) : null;
  const so_ngay_da_dung = Math.max(0, diffDays(start, todayYmd) + 1);
  const con_lai_ngay = end ? Math.max(0, diffDays(todayYmd, end) + 1) : null;
  const nhan = tong_ngay ? `Ngày thứ ${ngay_thu}/${tong_ngay}` : `Ngày thứ ${ngay_thu}`;

  return { ngay_thu, tong_ngay, so_ngay_da_dung, con_lai_ngay, nhan };
}

/** Lấy nhãn tiến độ của liều theo ngày địa phương của liều, kèm dấu " • " nếu có; dùng để nối vào nội dung push. */
export function treatmentSuffix(
  medication: { ngay_bat_dau?: string | null; ngay_ket_thuc?: string | null } | null,
  doseDate: Date,
  tz: string,
): string {
  const info = treatmentInfo(medication, localYmd(doseDate, tz), todayLocal(tz));
  return info ? ` • ${info.nhan}` : '';
}
