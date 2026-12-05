import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFamilyAlerts } from '../services/diem_cuoi';
import { isLocalReminderMode, notifyRelativeAlertLocal } from '../services/nhac_cuc_bo';
import { useAuth } from './useXacThuc';

const POLL_MS = 45_000;
const SEEN_KEY_PREFIX = '@medreminder/relative-alert-seen:';

/**
 * Theo dõi cảnh báo người thân khi chạy trong Expo Go.
 *
 * Expo Go không nhận push từ xa, nên khi người dùng đang mở app, app tự hỏi máy
 * chủ mỗi 45 giây và hiện thông báo nổi cục bộ khi có cảnh báo mới. Trên web và
 * bản development/preview build, push từ xa đã lo việc này nên hook tự tắt để
 * tránh trùng thông báo.
 */
export function useCanhBaoNguoiThan(): void {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const busy = useRef(false);
  const lastSeen = useRef<string | null>(null);

  useEffect(() => {
    lastSeen.current = null;
    if (!uid || !isLocalReminderMode()) return;

    let cancelled = false;
    const storageKey = `${SEEN_KEY_PREFIX}${uid}`;

    async function check(): Promise<void> {
      if (busy.current || cancelled) return;
      busy.current = true;
      try {
        const alerts = await getFamilyAlerts();
        if (cancelled) return;
        const list = (alerts || []).filter((a) => !!a?.gui_luc);
        if (list.length === 0) return;
        const newest = list.reduce((max, a) => (a.gui_luc > max ? a.gui_luc : max), '');

        if (lastSeen.current == null) {
          lastSeen.current = await AsyncStorage.getItem(storageKey);
        }
        if (lastSeen.current == null) {
          // Lần đầu trên máy này: lấy mốc hiện tại làm chuẩn, không bắn lại cảnh báo cũ.
          lastSeen.current = newest;
          await AsyncStorage.setItem(storageKey, newest);
          return;
        }

        const fresh = list
          .filter((a) => a.gui_luc > (lastSeen.current as string))
          .sort((a, b) => (a.gui_luc < b.gui_luc ? 1 : -1));
        if (fresh.length > 0) {
          await notifyRelativeAlertLocal(fresh[0]);
        }
        if (newest > (lastSeen.current as string)) {
          lastSeen.current = newest;
          await AsyncStorage.setItem(storageKey, newest);
        }
      } catch {
        // im lặng: không làm gián đoạn việc dùng app
      } finally {
        busy.current = false;
      }
    }

    void check();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void check();
    }, POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [uid]);
}
