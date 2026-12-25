import { useCallback, useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Alert,
  Share,
  Switch,
  Platform,
  Image,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { Card, Button, Input, StateView, Section, Notice, Segmented, RelativeUnconfirmedAlert, Text } from '../components';
import { colors, spacing, typography } from '../theme';
import {
  acceptFamilyInvite,
  createFamilyInvite,
  getDosesByDate,
  getFamilyAlerts,
  listFamilyConnections,
  revokeFamilyConnection,
  updateFamilyPermissions,
} from '../services/diem_cuoi';
import type { DayDoses, DoseWithMedication, FamilyAlertItem, FamilyConnectionItem } from '../types';
import {
  BUOI_ICON,
  BUOI_LABEL,
  BUOIS,
  buoiOfIso,
  formatDate,
  formatDisplayDate,
  formatTime,
  formatTimezoneLabel,
  shiftYmd,
  todayYmd,
  type Buoi,
} from '../utils/ngay_gio';
import { DOSE_STATUS_ICON, DOSE_STATUS_LABEL } from '../utils/trang_thai_lieu';

// Component/H?m FamilyScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function FamilyScreen() {
  const [tab, setTab] = useState<'list' | 'join'>('list');
  const [connections, setConnections] = useState<FamilyConnectionItem[]>([]);
  const [alerts, setAlerts] = useState<FamilyAlertItem[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [invite, setInvite] = useState<{ code: string; het_han_luc: string } | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(0);

  const [joinCode, setJoinCode] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinMessage, setJoinMessage] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [permBusyId, setPermBusyId] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      const data = await listFamilyConnections();
      setConnections(Array.isArray(data) ? data : []);
      try {
        const alertData = await getFamilyAlerts();
        setAlerts(Array.isArray(alertData) ? alertData : []);
      } catch {
        setAlerts([]);
      }
    } catch (e: any) {
      setError(e?.message || 'Không thể tải kết nối');
    } finally {
      setLoading(false);
      setAlertsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    if (!invite) return;
    // H?m x? l? update: th?c hi?n t?c v? "update" khi ng??i d?ng thao t?c ho?c khi logic g?i t?i.
    const update = () => {
      const left = Math.max(0, Math.floor((new Date(invite.het_han_luc).getTime() - Date.now()) / 1000));
      setRemaining(left);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [invite]);

  function formatRemaining(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  async function handleCreateInvite() {
    try {
      setInviteBusy(true);
      setInviteError(null);
      const created = await createFamilyInvite();
      setInvite({ code: created.code, het_han_luc: created.het_han_luc });
    } catch (e: any) {
      setInviteError(e?.message || 'Không tạo được mã mời — thử lại');
    } finally {
      setInviteBusy(false);
    }
  }

  async function shareCode() {
    if (!invite) return;
    try {
      await Share.share({ message: `Mã mời kết nối người thân (MedReminder): ${invite.code}\nMã có hạn 15 phút.` });
    } catch {}
  }

  async function handleAcceptInvite() {
    const code = joinCode.trim();
    if (!code) return;
    try {
      setJoinBusy(true);
      setJoinError(null);
      setJoinMessage(null);
      const result = await acceptFamilyInvite(code);
      setJoinCode('');
      setJoinMessage(`Đã kết nối với ${result.chu_so_huu?.ho_ten ?? 'người thân'}.`);
      setTab('list');
      await load(true);
    } catch (e: any) {
      setJoinError(e?.message || 'Không kết nối được — thử lại');
    } finally {
      setJoinBusy(false);
    }
  }

  async function togglePermission(
    conn: FamilyConnectionItem,
    patch: Partial<{ xem_lich: boolean; canh_bao_nguoi_than: boolean }>,
  ) {
    setPermBusyId(conn.id);
    setPermError(null);
    // Optimistic update để trạng thái gạt hiển thị đúng ngay lập tức
    setConnections((prev) =>
      prev.map((c) => {
        if (c.id !== conn.id) return c;
        return {
          ...c,
          quyen: {
            ...c.quyen,
            ...patch,
          },
        };
      }),
    );
    try {
      const saved = await updateFamilyPermissions(conn.id, patch);
      // Đồng bộ theo kết quả server (tránh hiểu ngược trạng thái)
      if (saved?.quyen) {
        setConnections((prev) =>
          prev.map((c) => (c.id === conn.id ? { ...c, quyen: saved.quyen } : c)),
        );
      } else {
        await load(true);
      }
    } catch (e: any) {
      setPermError(e?.message || 'Không đổi được quyền — thử lại');
      await load(true); // rollback theo dữ liệu thật
    } finally {
      setPermBusyId(null);
    }
  }

  function handleRevoke(conn: FamilyConnectionItem) {
    const msg = 'Người này sẽ không còn xem được lịch uống thuốc của bạn. Bạn có thể tạo mã mời mới sau.';
    const doRevoke = async () => {
      try {
        setPermBusyId(conn.id);
        await revokeFamilyConnection(conn.id);
        await load(true);
      } catch (e: any) {
        const em = e?.message || 'Không ngắt được kết nối — thử lại';
        if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(em);
        else Alert.alert('Lỗi', em);
      } finally {
        setPermBusyId(null);
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Ngắt kết nối?\n\n${msg}`)) void doRevoke();
      return;
    }
    Alert.alert('Ngắt kết nối?', msg, [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Ngắt kết nối', style: 'destructive', onPress: () => void doRevoke() },
    ]);
  }

  const list = connections || [];
  const relatives = list.filter((c) => c.role === 'relative');
  const owners = list.filter((c) => c.role === 'owner');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Button variant="ghost" size="md" onPress={() => router.dismissTo('/cai_dat')} style={styles.backButton}>
            <Ionicons name="arrow-back" size={18} color={colors.primary} />
            <Text style={styles.backText}>Cài đặt</Text>
          </Button>
          <View style={styles.pageHeadingRow}>
            <View style={styles.pageHeadingCopy}>
              <Text style={styles.eyebrow}>KẾT NỐI GIA ĐÌNH</Text>
              <Text style={styles.pageTitle}>Người thân</Text>
              <Text style={styles.pageSubtitle}>Kết nối để cùng theo dõi lịch uống thuốc và nhận cảnh báo cần thiết.</Text>
            </View>
            <View style={styles.headerIllustration}>
              <Ionicons name="people-outline" size={29} color={colors.primary} />
            </View>
          </View>
        </View>

        <View style={styles.connectionOverview}>
          <View style={styles.connectionOverviewIcon}>
            <Ionicons name="people-circle-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.connectionOverviewCopy}>
            <Text style={styles.connectionOverviewValue}>{list.length}</Text>
            <Text style={styles.connectionOverviewLabel}>Kết nối hiện tại</Text>
          </View>
          <View style={styles.connectionOverviewDivider} />
          <View style={styles.connectionOverviewCopy}>
            <Text style={styles.connectionOverviewValue}>{relatives.length}</Text>
            <Text style={styles.connectionOverviewLabel}>Hồ sơ bạn đang theo dõi</Text>
          </View>
          <View style={styles.connectionOverviewDivider} />
          <View style={styles.connectionOverviewCopy}>
            <Text style={styles.connectionOverviewValue}>{owners.length}</Text>
            <Text style={styles.connectionOverviewLabel}>Người thân theo dõi bạn</Text>
          </View>
        </View>

        <Segmented
          label="Chế độ xem"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'list', label: 'Đã kết nối' },
            { value: 'join', label: 'Nhập mã mời' },
          ]}
        />

        {joinMessage ? (
          <Notice tone="success" icon={false}>
            <Text style={{ color: '#166534', fontWeight: '700' }}>{joinMessage}</Text>
          </Notice>
        ) : null}

        {tab === 'list' ? (
          <>
            {loading ? (
              <StateView state="loading" />
            ) : error ? (
              <StateView
                state="error"
                message={error}
                hint="Kiểm tra Hồ sơ → Cài đặt → “Kết nối máy chủ (chẩn đoán)” để xem API_BASE. Đảm bảo backend đang chạy, điện thoại cùng Wi‑Fi, rồi chạy `npx expo start -c` và reload app để nhận cấu hình mới."
                onRetry={() => load()}
              />
            ) : (
              <>
                {permError ? <Notice tone="error" icon={false}><Text style={{ color: '#991b1b' }}>{permError}</Text></Notice> : null}

                {list.length === 0 ? (
                  <Card>
                    <Text style={styles.emptyTitle}>Chưa có người thân kết nối</Text>
                    <Text style={styles.muted}>Tạo mã mời rồi gửi cho người thân, hoặc nhập mã họ gửi cho bạn.</Text>
                  </Card>
                ) : null}

                {relatives.length > 0 || alerts.length > 0 ? (
                  <FamilyAlertsCard alerts={alerts} loading={alertsLoading} />
                ) : null}

                {relatives.map((conn) => (
                  <RelativeSchedule
                    key={conn.id}
                    conn={conn}
                    busy={permBusyId === conn.id}
                    onRevoke={() => handleRevoke(conn)}
                  />
                ))}

                {owners.map((conn) => (
                  <Section
                    key={conn.id}
                    title={conn.user.ho_ten ?? conn.user.so_dien_thoai ?? 'Người thân'}
                    icon="👤"
                  >
                    <Text style={styles.muted}>Bạn là chủ hồ sơ — người này xem lịch uống thuốc của bạn.</Text>
                    <PermissionRow
                      label="Cho phép xem lịch uống thuốc"
                      hint="Bật = người thân xem được lịch/thuốc của bạn."
                      value={!!conn.quyen?.xem_lich}
                      disabled={permBusyId === conn.id}
                      onChange={(v) => void togglePermission(conn, { xem_lich: !!v })}
                    />
                    <PermissionRow
                      label="Nhận thông báo khi tôi bỏ lỡ thuốc"
                      hint="Bật = gửi cảnh báo cho người thân khi cần."
                      value={!!conn.quyen?.canh_bao_nguoi_than}
                      disabled={permBusyId === conn.id}
                      onChange={(v) => void togglePermission(conn, { canh_bao_nguoi_than: !!v })}
                    />
                    <Button variant="danger" block style={{ marginTop: spacing.sm }} onPress={() => handleRevoke(conn)} disabled={permBusyId === conn.id}>
                      Ngắt kết nối
                    </Button>
                  </Section>
                ))}

                        <Section title="Mời người thân" icon="✉️" description="Tạo mã dùng một lần để người thân kết nối với hồ sơ của bạn.">
                  <Text style={styles.muted}>Mã gồm 6 chữ số và chỉ có hiệu lực trong 15 phút.</Text>
                  <Button block onPress={() => void handleCreateInvite()} loading={inviteBusy} style={{ marginTop: spacing.sm }}>
                    Tạo mã mời
                  </Button>
                  {inviteError ? <Notice tone="error" icon={false}><Text style={{ color: '#991b1b' }}>{inviteError}</Text></Notice> : null}
                  {invite ? (
                    <View style={styles.inviteCard}>
                      <Text style={styles.inviteLabel}>Mã mời của bạn</Text>
                      <Text style={styles.inviteCode} accessibilityLabel="Mã mời 6 chữ số">{invite.code}</Text>
                      <Text style={styles.mutedCenter}>
                        {remaining > 0 ? `Còn lại ${formatRemaining(remaining)}` : 'Mã đã hết hạn — tạo mã mới'}
                      </Text>
                      <Button block variant="secondary" style={{ marginTop: spacing.sm }} onPress={() => void shareCode()} disabled={remaining <= 0}>
                        Sao chép / Chia sẻ mã
                      </Button>
                    </View>
                  ) : null}
                </Section>
              </>
            )}
          </>
        ) : (
          <Section title="Nhập mã mời" icon="🔢">
            <Text style={styles.muted}>Nhập mã 6 chữ số do người thân gửi cho bạn.</Text>
            <Text style={styles.permLabel}>Mã mời 6 chữ số</Text>
            <Input
              value={joinCode}
              onChangeText={(v) => setJoinCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              placeholder="000000"
              maxLength={6}
            />
            {joinError ? <Notice tone="error" icon={false}><Text style={{ color: '#991b1b' }}>{joinError}</Text></Notice> : null}
            <Button block style={{ marginTop: spacing.sm }} disabled={joinCode.length !== 6} loading={joinBusy} onPress={() => void handleAcceptInvite()}>
              Kết nối
            </Button>
          </Section>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// Component/H?m FamilyAlertsCard: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function FamilyAlertsCard({ alerts, loading }: { alerts: FamilyAlertItem[]; loading: boolean }) {
  return (
    <Section title="Cảnh báo bỏ lỡ thuốc" icon="🔔">
      <Text style={styles.muted}>
        Các cảnh báo này được lưu lại để bạn luôn thấy, kể cả khi điện thoại không nhận được push.
      </Text>
      {loading ? (
        <StateView state="loading" />
      ) : alerts.length === 0 ? (
        <Text style={styles.muted}>Chưa có cảnh báo bỏ lỡ thuốc nào.</Text>
      ) : (
        alerts.slice(0, 8).map((alert) => {
          const statusLabel = DOSE_STATUS_LABEL[alert.trang_thai as keyof typeof DOSE_STATUS_LABEL] || alert.trang_thai;
          return (
            <Pressable
              key={alert.id}
              onPress={() => router.push(`/lan_uong/${alert.lan_uong_thuoc_id}?returnTo=${encodeURIComponent('/nguoi_than')}` as any)}
              style={styles.alertRow}
              accessibilityRole="button"
              accessibilityLabel={`Cảnh báo ${alert.ten_thuoc} của ${alert.ownerName}`}
            >
              <View style={styles.alertIcon}>
                <Text style={styles.alertIconText}>!</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>
                  {alert.ownerName} · {alert.ten_thuoc}
                </Text>
                <Text style={styles.alertMeta}>
                  {formatDate(alert.thoi_gian_du_kien, alert.ownerTimezone)} lúc{' '}
                  {formatTime(alert.thoi_gian_du_kien, alert.ownerTimezone)} · {statusLabel}
                </Text>
                {alert.ly_do_khong_uong ? (
                  <Text style={styles.alertMeta}>Lý do: {alert.ly_do_khong_uong}</Text>
                ) : null}
                {alert.deliveryStatus !== 'sent' ? (
                  <Text style={styles.alertError}>
                    {alert.deliveryError === 'no_active_device'
                      ? 'Chưa gửi push: thiết bị chưa đăng ký nhận thông báo. Trên Expo Go, hãy mở app để nhận thông báo cục bộ.'
                      : 'Push chưa gửi được — cảnh báo vẫn được lưu tại đây.'}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.alertArrow}>›</Text>
            </Pressable>
          );
        })
      )}
      {alerts.length > 8 ? (
        <Button variant="ghost" size="md" onPress={() => router.push('/thong_bao' as any)} style={{ marginTop: spacing.sm }}>
          Xem tất cả trong Thông báo
        </Button>
      ) : null}
    </Section>
  );
}

// Component/H?m PermissionRow: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function PermissionRow({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.permRow}>
      <View style={{ flex: 1, paddingRight: spacing.sm }}>
        <Text style={styles.permLabel}>{label}</Text>
        <Text style={styles.permHint}>
          {value ? (hint ? `${hint} Đang: BẬT.` : 'Đang: BẬT.') : (hint ? `${hint} Đang: TẮT.` : 'Đang: TẮT.')}
        </Text>
      </View>
      <Switch
        value={!!value}
        onValueChange={(next) => onChange(next)}
        disabled={!!disabled}
        trackColor={{ false: '#cbd5e1', true: '#86efac' }}
        thumbColor={Platform.OS === 'android' ? (value ? '#16a34a' : '#f8fafc') : undefined}
        ios_backgroundColor="#cbd5e1"
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: !!value, disabled: !!disabled }}
      />
    </View>
  );
}

// Component/H?m RelativeSchedule: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function RelativeSchedule({
  conn,
  busy,
  onRevoke,
}: {
  conn: FamilyConnectionItem;
  busy: boolean;
  onRevoke: () => void;
}) {
  const ownerName = conn.user.ho_ten ?? conn.user.so_dien_thoai ?? 'người thân';
  const timezone = conn.user.mui_gio ?? 'Asia/Ho_Chi_Minh';
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const date = dateOverride ?? todayYmd(timezone);
  const today = todayYmd(timezone);
  const canView = conn.quyen.xem_lich;

  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState<string | null>(null);
  const [doses, setDoses] = useState<DoseWithMedication[]>([]);

  const loadDoses = useCallback(async () => {
    if (!canView) {
      setDoses([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data: DayDoses = await getDosesByDate(date, conn.user.id);
      setDoses(data?.doses || []);
    } catch (e: any) {
      setError(e?.message || 'Không thể tải lịch');
    } finally {
      setLoading(false);
    }
  }, [date, conn.user.id, canView]);

  useFocusEffect(
    useCallback(() => {
      void loadDoses();
    }, [loadDoses]),
  );

  const grouped: Record<Buoi, DoseWithMedication[]> = { sang: [], trua: [], chieu: [], toi: [] };
  for (const dose of doses) grouped[buoiOfIso(dose.thoi_gian_du_kien, timezone)].push(dose);

  return (
    <Section title={`Lịch uống thuốc của ${ownerName}`} icon="📅">
      <Text style={styles.muted}>
        {canView
          ? `${formatDisplayDate(date)} · giờ theo múi giờ ${formatTimezoneLabel(timezone)}`
          : ''}
      </Text>
      <Text style={[styles.muted, { marginBottom: spacing.sm }]}>
        Quyền hiện tại: {canView ? 'xem lịch uống thuốc' : 'không xem lịch'}
      </Text>

      {!canView ? (
        <Notice tone="warning" icon="🔒">
          <Text style={{ color: colors.text }}>{ownerName} chưa cho phép bạn xem lịch uống thuốc. Hãy đề nghị họ bật quyền trong màn “Người thân”.</Text>
        </Notice>
      ) : (
        <>
          <Button
            variant="secondary"
            block
            style={{ marginBottom: spacing.sm }}
            onPress={() => router.push(`/(tabs)/lich_uong?ownerId=${conn.user.id}` as any)}
          >
            Xem lịch uống thuốc
          </Button>

          <View style={styles.dateRow}>
            <Button variant="secondary" size="md" onPress={() => setDateOverride(shiftYmd(date, -1))} style={styles.dateBtn}>←</Button>
            <Button variant="ghost" size="md" onPress={() => setDateOverride(todayYmd(timezone))} disabled={date === todayYmd(timezone)} style={styles.dateBtnMid}>
              Hôm nay
            </Button>
            <Button variant="secondary" size="md" onPress={() => setDateOverride(shiftYmd(date, 1))} style={styles.dateBtn}>→</Button>
          </View>

          {loading ? (
            <StateView state="loading" />
          ) : error ? (
            <StateView
              state="error"
              message={error}
              hint="Kiểm tra kết nối máy chủ (API_BASE trong Hồ sơ → Cài đặt) và chạy lại app với `npx expo start -c` nếu vừa sửa cấu hình."
              onRetry={loadDoses}
            />
          ) : doses.length === 0 ? (
            <StateView state="empty" emptyIcon="🗓️" message={`Không có lần uống nào ngày ${formatDisplayDate(date)}`} />
          ) : (
            <>
              <RelativeUnconfirmedAlert ownerName={ownerName} timeZone={timezone} doses={doses} date={date} today={today} />
              {BUOIS.map((buoi) =>
                grouped[buoi].length === 0 ? null : (
                  <View key={buoi} style={{ marginBottom: spacing.sm }}>
                    <Text style={styles.buoiTitle}>{BUOI_ICON[buoi]} {BUOI_LABEL[buoi]}</Text>
                    {grouped[buoi].map((dose) => (
                      <Card key={dose.id} style={styles.doseCard}>
                        <View style={styles.doseRow}>
                          <Text style={styles.doseTime}>{formatTime(dose.thoi_gian_du_kien, timezone)}</Text>
                          {dose.anh_url ? <Image source={{ uri: dose.anh_url }} style={styles.doseThumb} /> : null}
                          <View style={{ flex: 1 }}>
                            <Text style={styles.doseName}>{dose.ten_thuoc || 'Thuốc'}</Text>
                            <Text style={styles.doseMeta}>
                              {dose.lieu_luong ? `${dose.lieu_luong} • ` : ''}
                              {DOSE_STATUS_ICON[dose.trang_thai] || ''} {DOSE_STATUS_LABEL[dose.trang_thai] || dose.trang_thai}
                            </Text>
                          </View>
                        </View>
                      </Card>
                    ))}
                  </View>
                ),
              )}
            </>
          )}

          <Text style={[styles.muted, { marginTop: spacing.xs }]}>
            Bạn chỉ xem được lịch. Việc xác nhận uống thuốc do {ownerName} thực hiện.
          </Text>
        </>
      )}

      <Button variant="danger" block style={{ marginTop: spacing.sm }} onPress={onRevoke} disabled={busy}>
        Ngắt kết nối
      </Button>
    </Section>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: "100%", maxWidth: 820, alignSelf: "center", padding: 18, paddingBottom: 44 },
  header: { marginBottom: 15 },
  backButton: { alignSelf: "flex-start", flexDirection: "row", gap: 6, paddingHorizontal: 4, marginBottom: 12 },
  backText: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  pageHeadingRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  pageHeadingCopy: { flex: 1 },
  eyebrow: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.2, marginBottom: 4 },
  pageTitle: { color: colors.text, fontSize: 28, lineHeight: 35, fontWeight: "900" },
  pageSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 5 },
  headerIllustration: { width: 59, height: 59, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  connectionOverview: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 13, marginBottom: 17 },
  connectionOverviewIcon: { width: 41, height: 41, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  connectionOverviewCopy: { flex: 1, minWidth: 0 },
  connectionOverviewValue: { color: colors.text, fontSize: 21, fontWeight: "900" },
  connectionOverviewLabel: { color: colors.muted, fontSize: 10, lineHeight: 14, marginTop: 2 },
  connectionOverviewDivider: { width: 1, height: 35, backgroundColor: colors.border },
  muted: { ...typography.bodySm, color: colors.muted, marginBottom: 4 },
  mutedCenter: { ...typography.bodySm, color: colors.muted, textAlign: "center", marginTop: 6 },
  emptyTitle: { ...typography.body, fontWeight: "900", color: colors.text, textAlign: "center", marginBottom: 4 },
  inviteCard: { marginTop: spacing.md, borderWidth: 1, borderColor: "#CFE2D6", backgroundColor: colors.primarySoft, borderRadius: 19, padding: 18, alignItems: "center" },
  inviteLabel: { ...typography.body, fontWeight: "900", color: colors.primaryDark },
  inviteCode: { fontSize: 42, fontWeight: "900", letterSpacing: 9, color: colors.primaryDark, marginVertical: 12 },
  permRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  permLabel: { ...typography.bodySm, color: colors.text, fontWeight: "800" },
  permHint: { ...typography.caption, color: colors.muted, marginTop: 3, lineHeight: 18 },
  dateRow: { flexDirection: "row", gap: spacing.xs, marginBottom: spacing.sm },
  dateBtn: { minWidth: 52 },
  dateBtnMid: { flex: 1 },
  buoiTitle: { ...typography.body, fontWeight: "900", color: colors.text, marginBottom: 5 },
  doseCard: { marginBottom: spacing.xs, borderRadius: 15 },
  doseRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  doseTime: { ...typography.body, fontWeight: "900", minWidth: 56, color: colors.primaryDark },
  doseThumb: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.surface2 },
  doseName: { ...typography.bodySm, fontWeight: "800", color: colors.text },
  doseMeta: { ...typography.caption, color: colors.muted },
  alertRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  alertIcon: { width: 36, height: 36, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.dangerSoft },
  alertIconText: { color: colors.danger, fontWeight: "900", fontSize: 18 },
  alertTitle: { ...typography.bodySm, fontWeight: "900", color: colors.text },
  alertMeta: { ...typography.caption, color: colors.muted, marginTop: 2 },
  alertError: { ...typography.caption, color: colors.danger, marginTop: 2, fontWeight: "800" },
  alertArrow: { fontSize: 26, color: colors.muted, paddingHorizontal: 4 },
});
