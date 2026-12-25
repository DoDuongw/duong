import { todayYmd } from './ngay_gio';

/** Gợi ý thời hạn liệu trình: bấm một nút là tự điền sẵn ngày bắt đầu + ngày kết thúc. */
export const DURATION_PRESETS: { label: string; days: number | null }[] = [
  { label: '1 tuần', days: 7 },
  { label: '2 tuần', days: 14 },
  { label: '1 tháng', days: 30 },
  { label: '3 tháng', days: 90 },
  { label: 'Không hạn', days: null },
];

/** Gợi ý khung giờ uống thường dùng: bấm một nút là tự điền sẵn các giờ uống trong ngày. */
export const TIME_PRESETS: { label: string; hint: string; times: string[] }[] = [
  { label: 'Sáng', hint: '08:00', times: ['08:00'] },
  { label: 'Sáng – Tối', hint: '08:00, 20:00', times: ['08:00', '20:00'] },
  { label: '3 lần/ngày', hint: '08:00, 12:00, 20:00', times: ['08:00', '12:00', '20:00'] },
  { label: 'Trưa – Tối', hint: '12:00, 20:00', times: ['12:00', '20:00'] },
  { label: 'Tối', hint: '20:00', times: ['20:00'] },
];

/** Cộng `days` ngày vào chuỗi YYYY-MM-DD (không phụ thuộc múi giờ máy). */
export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (![y, m, d].every(Number.isFinite)) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Trả về { startDate, endDate } theo gợi ý thời hạn, tính từ ngày hiện tại hoặc ngày bắt đầu đã chọn. */
export function durationPresetRange(days: number | null, baseStart?: string): { startDate: string; endDate: string } {
  const startDate = baseStart && /^\d{4}-\d{2}-\d{2}$/.test(baseStart) ? baseStart : todayYmd();
  return { startDate, endDate: days === null ? '' : addDaysYmd(startDate, days) };
}
