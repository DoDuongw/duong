import { useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Modal,
  Alert,
  useWindowDimensions,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Link, router } from 'expo-router';
import { colors } from '../theme';
import { useAuth } from '../hooks/useXacThuc';
import { isValidAddress, isValidPhone, looksLikePhone } from '../utils/dien_thoai';
import { Text, DateField, isValidYmd } from '../components';

type IconName = keyof typeof Ionicons.glyphMap;
type Audience = 'elder' | 'family';

const NAVY = colors.primaryDark;
const PRIMARY = colors.primary || '#0284C7';
const INK = colors.text || '#0F172A';
const MUTED = colors.muted || '#475569';
const BORDER = colors.border || '#E2E8F0';
const BG = colors.bg || '#F8FAFC';
const TINT = colors.primarySoft;
const SUCCESS = colors.success;
const WHITE = '#FFFFFF';

const AUDIENCES: Record<
  Audience,
  { tab: string; intro: string; items: { icon: IconName; title: string; text: string }[] }
> = {
  elder: {
    tab: 'Dành cho ông bà',
    intro: 'Mọi thao tác được thiết kế đơn giản, dễ nhìn và dễ thực hiện mỗi ngày.',
    items: [
      {
        icon: 'volume-high-outline',
        title: 'Nhắc nhở rõ ràng',
        text: 'Nhận thông báo khi đến thời gian uống thuốc theo lịch đã thiết lập.',
      },
      {
        icon: 'text-outline',
        title: 'Thông tin dễ quan sát',
        text: 'Tên thuốc, thời gian và hướng dẫn được trình bày rõ ràng để dễ theo dõi.',
      },
      {
        icon: 'checkmark-circle-outline',
        title: 'Xác nhận chỉ với một thao tác',
        text: 'Sau khi uống thuốc, chỉ cần chọn “Đã uống” để cập nhật tình trạng.',
      },
      {
        icon: 'heart-outline',
        title: 'Theo dõi sức khỏe',
        text: 'Ghi nhận thông tin sức khỏe để tiện xem lại trong quá trình chăm sóc.',
      },
    ],
  },
  family: {
    tab: 'Dành cho con cháu',
    intro: 'Dễ dàng đồng hành và quan tâm đến người thân ngay cả khi không ở cạnh.',
    items: [
      {
        icon: 'people-outline',
        title: 'Kết nối người thân',
        text: 'Thiết lập kết nối để cùng hỗ trợ quản lý lịch uống thuốc.',
      },
      {
        icon: 'notifications-outline',
        title: 'Theo dõi thông báo',
        text: 'Nhận thông tin khi người thân xác nhận tình trạng uống thuốc, theo cấu hình ứng dụng.',
      },
      {
        icon: 'alert-circle-outline',
        title: 'Chủ động khi bỏ lỡ lịch',
        text: 'Nắm được những liều chưa được xác nhận để chủ động liên hệ nhắc nhở.',
      },
      {
        icon: 'document-text-outline',
        title: 'Xem lại lịch sử',
        text: 'Theo dõi lịch sử uống thuốc và thông tin sức khỏe được chia sẻ.',
      },
    ],
  },
};

const HIGHLIGHTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'calendar-clear-outline', title: 'Quản lý lịch thuốc', text: 'Tạo lịch uống theo giờ, liều lượng và hướng dẫn.' },
  { icon: 'notifications-outline', title: 'Nhắc đúng giờ', text: 'Nhận thông báo và xác nhận “Đã uống” nhanh chóng.' },
  { icon: 'people-outline', title: 'Kết nối người thân', text: 'Chia sẻ thông tin phù hợp để gia đình cùng theo dõi.' },
  { icon: 'stats-chart-outline', title: 'Lịch sử rõ ràng', text: 'Xem lại các lần xác nhận và liều chưa xác nhận.' },
];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'person-add-outline', title: 'Tạo tài khoản hoặc dùng ngay', text: 'Đăng ký, đăng nhập hoặc chọn tài khoản khách — không mất phí.' },
  { icon: 'add-circle-outline', title: 'Thiết lập lịch thuốc', text: 'Nhập thuốc, giờ uống, liều lượng theo hướng dẫn.' },
  { icon: 'checkmark-done-circle-outline', title: 'Theo dõi mỗi ngày', text: 'Nhận nhắc, xác nhận và xem lịch sử.' },
];

// Thông tin hiển thị ở chân trang — cập nhật tại đây khi cần.
const CONTACT = {
  developerName: 'Đội ngũ phát triển DoDuongW & DauTrucLam',
  developerNote: 'Ứng dụng nhắc lịch uống thuốc & theo dõi sức khỏe người cao tuổi MediRemind, hướng đến sự đơn giản và an tâm mỗi ngày.',
  email: 'atgdotungduong@gmail.com',
  phone: '0375526086',
  address: 'TP. Hà Nội, Việt Nam',
  apkDownloadUrl: 'https://expo.dev/accounts/doduongw/projects/mobile/builds/c0a807af-a5a6-4313-96c1-4881cd871e9c',
};
// Component/H?m SectionHeading: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function SectionHeading({
  eyebrow,
  title,
  description,
  light = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  light?: boolean;
}) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={[styles.eyebrow, light && styles.eyebrowLight]}>{eyebrow}</Text>
      <Text style={[styles.sectionTitle, light && styles.sectionTitleLight]}>{title}</Text>
      {!!description && (
        <Text style={[styles.sectionDescription, light && styles.sectionDescriptionLight]}>
          {description}
        </Text>
      )}
    </View>
  );
}

// Component/H?m PrimaryButton: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
function PrimaryButton({
  label,
  onPress,
  light = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  light?: boolean;
  icon?: IconName;
}) {
  return (
    <TouchableOpacity
      style={[styles.primaryButton, light && styles.primaryButtonLight]}
      onPress={onPress}
      activeOpacity={0.86}
      accessibilityRole="button"
    >
      {!!icon && <Ionicons name={icon} size={18} color={light ? NAVY : WHITE} />}
      <Text style={[styles.primaryButtonText, light && styles.primaryButtonTextLight]}>
        {label}
      </Text>
      <Ionicons name="arrow-forward" size={17} color={light ? NAVY : WHITE} />
    </TouchableOpacity>
  );
}

// Component/H?m WelcomeScreen: m? t? vai tr? v? c?ch ho?t ??ng (xem props/tham s? v? logic b?n trong).
export default function WelcomeScreen() {
  const { login, loginWithGoogle, register, startGuest, sendPasswordReset } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const isWideWeb = isWide && Platform.OS === 'web';
  const [audience, setAudience] = useState<Audience>('elder');
  const [authMode, setAuthMode] = useState<'login' | 'register' | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGoogleLogin() {
    setError('');
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Đăng nhập Google thất bại');
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGuest() {
    setError('');
    setGuestLoading(true);
    try {
      await startGuest();
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Chưa mở được tài khoản khách', e?.message || 'Vui lòng thử lại sau.');
    } finally {
      setGuestLoading(false);
    }
  }

  function resetForm() {
    setError('');
    setPassword('');
  }

  function openAuth(mode: 'login' | 'register') {
    resetForm();
    setAuthMode(mode);
  }

  async function handleForgotPassword() {
    const id = identifier.trim();
    if (!id) {
      Alert.alert('Cần thông tin', 'Vui lòng nhập email hoặc số điện thoại ở ô đăng nhập trước.');
      return;
    }
    try {
      await sendPasswordReset(id);
      Alert.alert('Đã gửi', 'Nếu tài khoản dùng email, hãy kiểm tra hộp thư để đặt lại mật khẩu.');
    } catch (e: any) {
      Alert.alert('Không thể gửi', e?.message || 'Vui lòng kiểm tra thông tin đăng nhập.');
    }
  }

  function validate(): string | null {
    const value = identifier.trim();
    if (!value) return 'Vui lòng nhập email hoặc số điện thoại';
    if (looksLikePhone(value)) {
      if (!isValidPhone(value)) return 'Số điện thoại không hợp lệ (10 chữ số, ví dụ 0912345678)';
    } else if (!/^\S+@\S+\.\S+$/.test(value)) {
      return 'Email không hợp lệ';
    }
    if (password.length < 6) return 'Mật khẩu phải có ít nhất 6 ký tự';

    if (authMode === 'register') {
      if (!displayName.trim()) return 'Vui lòng nhập họ tên';
      const dob = dateOfBirth.trim().slice(0, 10);
      if (!dob) return 'Vui lòng chọn ngày sinh';
      if (!isValidYmd(dob)) return 'Ngày sinh không hợp lệ. Vui lòng chọn lại';
      const today = new Date();
      const todayY = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      if (dob > todayY) return 'Ngày sinh không được lớn hơn ngày hiện tại';
      const [y] = dob.split('-').map(Number);
      const age = today.getFullYear() - y;
      if (age < 0 || age > 120) return 'Ngày sinh không hợp lệ';
      if (phone.trim() && !isValidPhone(phone)) {
        return 'Số điện thoại không hợp lệ (10 chữ số, ví dụ 0912345678)';
      }
      if (address.trim() && !isValidAddress(address)) {
        return 'Địa chỉ tối đa 200 ký tự';
      }
    }
    return null;
  }

  async function handleSubmit() {
    setError('');
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    try {
      if (authMode === 'login') {
        await login(identifier.trim(), password);
      } else {
        await register(identifier.trim(), password, {
          ho_ten: displayName.trim(),
          so_dien_thoai: phone.trim() || undefined,
          dia_chi: address.trim() || undefined,
          ngay_sinh: dateOfBirth.trim().slice(0, 10),
        });
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || (authMode === 'login' ? 'Đăng nhập thất bại' : 'Đăng ký thất bại'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        <View style={[styles.heroPreviewRow, isWide && styles.heroPreviewRowWide]}>
        {/* HERO */}
        <View style={[styles.hero, isWide && styles.heroWide]}>
          <View style={styles.heroOrbOne} />
          <View style={styles.heroOrbTwo} />
          <View style={[styles.heroInner, isWide && styles.heroInnerWide]}>
            <View style={styles.topBar}>
              <View style={styles.brandRow}>
                <View style={styles.brandMark}>
                  <Image
                    source={require('../../assets/LOGO.png')}
                    style={styles.brandLogo}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.brandTextWrap}>
                  <Text style={styles.brandText} numberOfLines={2}>
                    {'Nhắc thuốc \nỨng dụng nhắc lịch uống thuốc & theo dõi sức khỏe người cao tuổi MediRemind'}
                  </Text>
                  <Text style={styles.brandCaption} numberOfLines={1}>Ứng dụng miễn phí</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => openAuth('login')} style={styles.topLogin} accessibilityRole="button">
                <Text style={styles.topLoginText}>Đăng nhập</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.heroPill}>
              <Ionicons name="heart" size={13} color="#BAE6FD" />
              <Text style={styles.heroPillText}>ĐỒNG HÀNH CÙNG GIA ĐÌNH</Text>
            </View>

            <Text style={styles.heroTitle}>
              Nhắc thuốc đúng giờ,{'\n'}
              <Text style={styles.heroTitleAccent}>an tâm mỗi ngày.</Text>
            </Text>
            <Text style={styles.heroDescription}>
              Hỗ trợ người cao tuổi uống thuốc đúng lịch và theo dõi sức khỏe. Giúp con cháu yên tâm khi ở xa.
            </Text>

            <View style={styles.heroActions}>
              <PrimaryButton label="Tạo tài khoản miễn phí" onPress={() => openAuth('register')} light icon="person-add-outline" />
              <TouchableOpacity
                onPress={handleGuest}
                disabled={guestLoading}
                style={[styles.guestButton, guestLoading && styles.guestButtonDisabled]}
                activeOpacity={0.86}
                accessibilityRole="button"
                accessibilityLabel="Dùng ngay không cần đăng ký"
              >
                <View style={styles.guestIconWrap}>
                  <Ionicons name="flash" size={18} color={NAVY} />
                </View>
                <View style={styles.guestCopy}>
                  <Text style={styles.guestTitle}>
                    {guestLoading ? 'Đang mở tài khoản khách…' : 'Dùng ngay, không cần đăng ký'}
                  </Text>
                  <Text style={styles.guestText}>Dùng đầy đủ tính năng · Có thể liên kết tài khoản sau</Text>
                </View>
                {!guestLoading && <Ionicons name="arrow-forward" size={18} color={WHITE} />}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => openAuth('login')} style={styles.secondaryLink} activeOpacity={0.8}>
                <Text style={styles.secondaryLinkText}>Tôi đã có tài khoản — Đăng nhập</Text>
              </TouchableOpacity>
              <View style={styles.heroTrustRow}>
                <View style={styles.heroTrustItem}>
                  <Ionicons name="checkmark-circle" size={16} color="#86EFAC" />
                  <Text style={styles.heroTrustText}>Dễ sử dụng</Text>
                </View>
                <View style={styles.heroTrustItem}>
                  <Ionicons name="checkmark-circle" size={16} color="#86EFAC" />
                  <Text style={styles.heroTrustText}>Có người thân đồng hành</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* PREVIEW */}
        <View style={[styles.previewOuter, isWide && styles.previewOuterWide]}>
          <View style={styles.previewCard}>
            <View style={styles.previewTop}>
              <View>
                <Text style={styles.previewOverline}>TỔNG QUAN HÔM NAY</Text>
                <Text style={styles.previewTitle}>Lịch uống thuốc</Text>
              </View>
              <View style={styles.todayBadge}>
                <View style={styles.todayDot} />
                <Text style={styles.todayBadgeText}>Hôm nay</Text>
              </View>
            </View>
            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View style={styles.progressFill} />
              </View>
              <Text style={styles.progressText}>1/3</Text>
            </View>
            <Text style={styles.progressCaption}>Minh họa lịch nhắc và xác nhận đã uống</Text>

            {[
              { time: '07:30', name: 'Thuốc buổi sáng', state: 'done' },
              { time: '12:00', name: 'Thuốc buổi trưa', state: 'now' },
              { time: '19:00', name: 'Thuốc buổi tối', state: 'next' },
            ].map((dose) => (
              <View key={dose.time} style={[styles.doseRow, dose.state === 'now' && styles.doseRowNow]}>
                <View style={styles.doseTimeBox}>
                  <Text style={styles.doseTime}>{dose.time}</Text>
                </View>
                <View style={styles.doseCopy}>
                  <Text style={styles.doseName}>{dose.name}</Text>
                </View>
                <View
                  style={[
                    styles.doseState,
                    dose.state === 'done' && styles.doseStateDone,
                    dose.state === 'now' && styles.doseStateNow,
                  ]}
                >
                  <Ionicons
                    name={dose.state === 'done' ? 'checkmark-circle' : dose.state === 'now' ? 'alarm-outline' : 'time-outline'}
                    size={15}
                    color={dose.state === 'done' ? SUCCESS : dose.state === 'now' ? '#B45309' : MUTED}
                  />
                  <Text
                    style={[
                      styles.doseStateText,
                      dose.state === 'done' && { color: SUCCESS },
                      dose.state === 'now' && { color: '#B45309' },
                    ]}
                  >
                    {dose.state === 'done' ? 'Đã uống' : dose.state === 'now' ? 'Đến giờ' : 'Sắp tới'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        </View>

        {/* HIGHLIGHTS */}
        <View style={styles.section}>
          <SectionHeading
            eyebrow="TÍNH NĂNG CHÍNH"
            title="Đủ những gì cần thiết để theo dõi thuốc mỗi ngày"
          />
          <View style={[styles.featureStack, isWide && styles.featureStackWide]}>
            {HIGHLIGHTS.map((item, index) => (
              <View key={item.title} style={[styles.featureCard, isWide && styles.featureCardWide]}>
                <View style={styles.featureCardTop}>
                  <View style={styles.featureIcon}>
                    <Ionicons name={item.icon} size={22} color={PRIMARY} />
                  </View>
                  <Text style={styles.featureNumber}>0{index + 1}</Text>
                </View>
                <Text style={styles.featureTitle}>{item.title}</Text>
                <Text style={styles.featureText}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* AUDIENCE + STEPS: cùng hàng trên web máy tính, mobile giữ nguyên dọc */}
        <View style={[styles.desktopPair, isWideWeb && styles.desktopPairWide]}>
          {/* AUDIENCE */}
          <View style={[styles.section, styles.benefitSection, isWideWeb && styles.desktopPairCol, isWideWeb && styles.benefitSectionWide]}>
            <SectionHeading
              eyebrow="DÀNH CHO AI"
              title="Cho người dùng và người thân"
            />
            <View style={styles.audienceTabs}>
              {(Object.keys(AUDIENCES) as Audience[]).map((key) => {
                const active = audience === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.audienceTab, active && styles.audienceTabActive]}
                    onPress={() => setAudience(key)}
                    activeOpacity={0.85}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons
                      name={key === 'elder' ? 'person-outline' : 'people-outline'}
                      size={16}
                      color={active ? WHITE : MUTED}
                    />
                    <Text style={[styles.audienceTabText, active && styles.audienceTabTextActive]}>
                      {AUDIENCES[key].tab}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.benefitList}>
              {AUDIENCES[audience].items.slice(0, 2).map((item, index) => (
                <View key={item.title} style={[styles.benefitItem, index === 1 && { borderBottomWidth: 0 }]}>
                  <View style={styles.benefitIcon}>
                    <Ionicons name={item.icon} size={20} color={PRIMARY} />
                  </View>
                  <View style={styles.benefitCopy}>
                    <Text style={styles.benefitTitle}>{item.title}</Text>
                    <Text style={styles.benefitText} numberOfLines={2}>{item.text}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* STEPS */}
          <View style={[styles.section, isWideWeb && styles.desktopPairCol, { marginBottom: 18 }, isWideWeb && { marginBottom: 0 }]}>
            <SectionHeading
              eyebrow="BẮT ĐẦU NHANH"
              title="3 bước sử dụng"
            />
            <View style={styles.stepsList}>
              {STEPS.map((step, index) => (
                <View key={step.title} style={styles.stepItem}>
                  <View style={styles.stepRail}>
                    <View style={styles.stepIcon}>
                      <Ionicons name={step.icon} size={20} color={WHITE} />
                    </View>
                    {index !== STEPS.length - 1 && <View style={styles.stepConnector} />}
                  </View>
                  <View style={styles.stepContent}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepText}>{step.text}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* FOOTER / LIÊN HỆ */}
        <View style={styles.footer}>
          <View style={styles.footerOrbOne} />
          <View style={styles.footerOrbTwo} />
          <View style={styles.footerOrbThree} />
          <View style={[styles.footerInner, isWide && styles.footerInnerWide]}>
            <View style={[styles.footerBrand, isWide && styles.footerBrandWide]}>
              <View style={styles.footerBrandRow}>
                <View style={styles.footerLogo}>
                  <Image
                    source={require('../../assets/LOGO.png')}
                    style={styles.footerLogoImage}
                    resizeMode="contain"
                    accessibilityLabel="Logo Nhắc Thuốc"
                  />
                </View>
                <View>
                  <Text style={styles.footerName}>Nhắc Thuốc</Text>
                  <Text style={styles.footerTag}>Uống đúng giờ, sống an tâm</Text>
                </View>
              </View>
              <Text style={styles.footerMission}>{CONTACT.developerNote}</Text>
            </View>

            <View style={styles.footerCol}>
              <Text style={styles.footerColTitle}>Nhà phát triển</Text>
              <View style={styles.footerInfoRow}>
                <View style={styles.footerInfoIcon}>
                  <Ionicons name="people-outline" size={16} color="#BFE3D3" />
                </View>
                <View style={styles.footerInfoCopy}>
                  <Text style={styles.footerInfoLabel}>Đơn vị phát triển</Text>
                  <Text style={styles.footerInfoValue}>{CONTACT.developerName}</Text>
                </View>
              </View>
              <View style={styles.footerInfoRow}>
                <View style={styles.footerInfoIcon}>
                  <Ionicons name="shield-checkmark-outline" size={16} color="#BFE3D3" />
                </View>
                <View style={styles.footerInfoCopy}>
                  <Text style={styles.footerInfoLabel}>Mục tiêu</Text>
                  <Text style={styles.footerInfoValue}>Chăm sóc sức khỏe gia đình </Text>
                  <Text style={styles.footerInfoValue}>Phát triển vì sức khỏe cộng đồng</Text>
                </View>
              </View>
            </View>
            <View style={styles.footerCol}>
              <Text style={styles.footerColTitle}>Liên hệ</Text>
              <TouchableOpacity
                style={styles.footerInfoRow}
                activeOpacity={0.75}
                onPress={() => Linking.openURL(`mailto:${CONTACT.email}`).catch(() => {})}
                accessibilityRole="link"
                accessibilityLabel={`Gửi email tới ${CONTACT.email}`}
              >
                <View style={styles.footerInfoIcon}>
                  <Ionicons name="mail-outline" size={16} color="#BFE3D3" />
                </View>
                <View style={styles.footerInfoCopy}>
                  <Text style={styles.footerInfoLabel}>Email</Text>
                  <Text style={[styles.footerInfoValue, styles.footerInfoLink]}>{CONTACT.email}</Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerInfoRow}
                activeOpacity={0.75}
                onPress={() => Linking.openURL(`tel:${CONTACT.phone.replace(/[^+\d]/g, '')}`).catch(() => {})}
                accessibilityRole="link"
                accessibilityLabel={`Gọi ${CONTACT.phone}`}
              >
                <View style={styles.footerInfoIcon}>
                  <Ionicons name="call-outline" size={16} color="#BFE3D3" />
                </View>
                <View style={styles.footerInfoCopy}>
                  <Text style={styles.footerInfoLabel}>Điện thoại</Text>
                  <Text style={[styles.footerInfoValue, styles.footerInfoLink]}>{CONTACT.phone}</Text>
                </View>
              </TouchableOpacity>
              <View style={styles.footerInfoRow}>
                <View style={styles.footerInfoIcon}>
                  <Ionicons name="location-outline" size={16} color="#BFE3D3" />
                </View>
                <View style={styles.footerInfoCopy}>
                  <Text style={styles.footerInfoLabel}>Địa chỉ</Text>
                  <Text style={styles.footerInfoValue}>{CONTACT.address}</Text>
                </View>
              </View>

              {/* QR tải APK: lấy từ ảnh "Ma QR Download APK app.png" trong folder ảnh mã nguồn, đặt gọn dưới mục Liên hệ.
                  Dùng Link của Expo Router để web render thẻ <a href> thật (tránh bị chặn bởi Linking.openURL), còn native mở bằng trình duyệt hệ thống. */}
              <Link href={CONTACT.apkDownloadUrl} asChild>
                <TouchableOpacity
                  style={styles.qrRow}
                  activeOpacity={0.8}
                  accessibilityRole="link"
                  accessibilityLabel="Mở link tải APK Android"
                >
                  <View style={styles.qrImageWrap}>
                    <Image source={require('../../assets/qr-download-apk.png')} style={styles.qrImage} resizeMode="contain" />
                  </View>
                  <View style={styles.qrCopy}>
                    <Text style={styles.footerInfoLabel}>Tải ứng dụng</Text>
                    <Text style={styles.qrText}>Quét mã QR hoặc bấm để tải APK</Text>
                  </View>
                </TouchableOpacity>
              </Link>
            </View>
          </View>

          <View style={styles.footerDivider} />
          <View style={[styles.footerBottom, isWide && styles.footerBottomWide]}>
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={!!authMode} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalKav}>
            <View style={styles.modalCard}>
              <View style={styles.authHeader}>
                <View style={styles.authTitleRow}>
                  <View style={styles.authIconWrap}>
                    <Ionicons name={authMode === 'login' ? 'log-in-outline' : 'person-add-outline'} size={18} color={PRIMARY} />
                  </View>
                  <View>
                    <Text style={styles.authTitle}>{authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</Text>
                    <Text style={styles.authSub}>{authMode === 'login' ? 'Chào mừng bạn quay lại' : 'Điền thông tin để bắt đầu'}</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => { setAuthMode(null); setError(''); }} style={styles.closeBtn}>
                  <Ionicons name="close" size={20} color={MUTED} />
                </TouchableOpacity>
              </View>

              <View style={styles.authTabs}>
                <TouchableOpacity
                  style={[styles.authTab, authMode === 'login' && styles.authTabActive]}
                  onPress={() => { setAuthMode('login'); setError(''); }}
                >
                  <Text style={[styles.authTabText, authMode === 'login' && styles.authTabTextActive]}>Đăng nhập</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.authTab, authMode === 'register' && styles.authTabActive]}
                  onPress={() => { setAuthMode('register'); setError(''); }}
                >
                  <Text style={[styles.authTabText, authMode === 'register' && styles.authTabTextActive]}>Đăng ký</Text>
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.modalScroll} contentContainerStyle={styles.modalScrollContent}>
                <View style={styles.googleGroup}>
                  <TouchableOpacity
                    style={[styles.googleBtn, (googleLoading || loading) && styles.googleBtnDisabled]}
                    onPress={handleGoogleLogin}
                    disabled={googleLoading || loading}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={authMode === 'register' ? 'Đăng ký bằng Google' : 'Đăng nhập bằng Google'}
                  >
                    <View style={styles.googleIconWrap}>
                      <Ionicons name="logo-google" size={18} color="#4285F4" />
                    </View>
                    <Text style={styles.googleBtnText}>
                      {googleLoading
                        ? 'Đang kết nối Google…'
                        : authMode === 'register'
                          ? 'Đăng ký với Google'
                          : 'Tiếp tục với Google'}
                    </Text>
                    <View style={styles.googleBtnSpacer} />
                  </TouchableOpacity>
                  <View style={styles.orRow}>
                    <View style={styles.orLine} />
                    <Text style={styles.orText}>
                      {authMode === 'register'
                        ? 'hoặc đăng ký bằng email / SĐT'
                        : 'hoặc dùng email / số điện thoại'}
                    </Text>
                    <View style={styles.orLine} />
                  </View>
                </View>

                {authMode === 'register' ? (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Họ và tên <Text style={styles.req}>*</Text></Text>
                      <TextInput style={styles.input} value={displayName} onChangeText={setDisplayName} placeholder="Nguyễn Văn A" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Số điện thoại</Text>
                      <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="0912345678" placeholderTextColor="#94A3B8" keyboardType="phone-pad" />
                    </View>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Ngày sinh <Text style={styles.req}>*</Text></Text>
                      <DateField
                        label=""
                        value={dateOfBirth}
                        onChange={setDateOfBirth}
                        containerStyle={{ marginBottom: 0 }}
                        placeholder="Chọn ngày sinh"
                      />
                    </View>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Địa chỉ</Text>
                      <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Số nhà, đường, quận/huyện..." placeholderTextColor="#94A3B8" />
                    </View>
                  </>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{authMode === 'register' ? 'Email/SĐT đăng nhập' : 'Email hoặc SĐT'} <Text style={styles.req}>*</Text></Text>
                  <TextInput
                    style={styles.input}
                    value={identifier}
                    onChangeText={setIdentifier}
                    placeholder="ten@vi-du.com hoặc 0912345678"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                </View>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Mật khẩu <Text style={styles.req}>*</Text></Text>
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Tối thiểu 6 ký tự"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry
                  />
                  {authMode === 'login' ? (
                    <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotBtn}>
                      <Text style={styles.forgotText}>Quên mật khẩu?</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {error ? (
                  <View style={styles.authErrorBox}>
                    <Ionicons name="alert-circle" size={16} color="#DC2626" />
                    <Text style={styles.authError}>{error}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
                  onPress={handleSubmit}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <Text style={styles.submitBtnText}>
                    {loading ? 'Đang xử lý...' : (authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản')}
                  </Text>
                  {!loading && <Ionicons name="arrow-forward" size={18} color={WHITE} />}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  scrollView: { flex: 1, backgroundColor: BG },
  scroll: { flexGrow: 1, paddingBottom: 38 },
  heroPreviewRow: { width: "100%" },
  heroPreviewRowWide: { flexDirection: "row", alignItems: "stretch", maxWidth: 1440, alignSelf: "center", paddingHorizontal: 26, paddingTop: 24 },
  section: { width: "100%", maxWidth: 1120, alignSelf: "center", paddingHorizontal: 20, marginTop: 34 },

  hero: {
    backgroundColor: NAVY,
    paddingTop: 12,
    paddingBottom: 70,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: "hidden",
  },
  heroWide: { flex: 1.15, borderRadius: 28, minHeight: 470, justifyContent: "center", paddingVertical: 36 },
  heroInner: { width: "100%", maxWidth: 660, alignSelf: "center", paddingHorizontal: 22 },
  heroInnerWide: { paddingHorizontal: 34 },
  heroOrbOne: { position: "absolute", width: 300, height: 300, borderRadius: 150, top: -140, right: -90, backgroundColor: "rgba(184,220,203,0.15)" },
  heroOrbTwo: { position: "absolute", width: 210, height: 210, borderRadius: 105, bottom: -20, left: -130, backgroundColor: "rgba(184,220,203,0.10)" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 31, gap: 10 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, flexShrink: 1, minWidth: 0 },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
    overflow: "hidden",
    flexShrink: 0,
  },
  brandLogo: {
    width: "100%",
    height: "100%",
  },
  brandTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  brandText: {
    color: WHITE,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    letterSpacing: 0,
  },
  brandCaption: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
    letterSpacing: 0,
  },
  topLogin: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.20)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.38)",
    flexShrink: 0,
  },
  topLoginText: { color: WHITE, fontSize: 12, fontWeight: "700" },
  heroPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 30, backgroundColor: "rgba(255,255,255,0.11)", marginBottom: 15 },
  heroPillText: { color: "#D6EAE0", fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  heroTitle: { color: WHITE, fontSize: 35, lineHeight: 43, fontWeight: "900", letterSpacing: -1.0, marginBottom: 10 },
  heroTitleAccent: { color: "#B8DCCB" },
  heroDescription: { color: "#E1EEE6", fontSize: 15, lineHeight: 23, marginBottom: 20, maxWidth: 540 },
  heroActions: { gap: 11, maxWidth: 390 },
  primaryButton: { minHeight: 54, borderRadius: 15, backgroundColor: PRIMARY, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 18 },
  primaryButtonLight: { backgroundColor: WHITE, shadowColor: "#000", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  primaryButtonText: { color: WHITE, fontSize: 15, fontWeight: "900" },
  primaryButtonTextLight: { color: NAVY },
  heroTrustRow: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 15 },
  heroTrustItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroTrustText: { color: "#E1EEE6", fontSize: 12, fontWeight: "700" },
  secondaryLink: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(184,220,203,0.62)",
    backgroundColor: "rgba(184,220,203,0.16)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryLinkText: { color: "#F3FAF6", fontSize: 13, fontWeight: "600" },
  guestButton: {
    minHeight: 64,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "rgba(134,239,172,0.75)",
    backgroundColor: "rgba(134,239,172,0.14)",
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  guestButtonDisabled: { opacity: 0.7 },
  guestIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#BBF7D0",
    alignItems: "center",
    justifyContent: "center",
  },
  guestCopy: { flex: 1, minWidth: 0 },
  guestTitle: { color: WHITE, fontSize: 15, fontWeight: "900", lineHeight: 21 },
  guestText: { color: "#D7F3E1", fontSize: 12, lineHeight: 17, marginTop: 2 },

  previewOuter: { width: "100%", maxWidth: 650, alignSelf: "center", paddingHorizontal: 16, marginTop: -42 },
  previewOuterWide: { flex: 0.85, maxWidth: 520, alignSelf: "center", justifyContent: "center", paddingHorizontal: 18, marginTop: 0 },
  previewCard: { backgroundColor: WHITE, borderRadius: 23, borderWidth: 1, borderColor: BORDER, padding: 19, shadowColor: "#315B4D", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 18, elevation: 3 },
  previewTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  previewOverline: { color: MUTED, fontSize: 9, fontWeight: "900", letterSpacing: 1.1 },
  previewTitle: { color: INK, fontSize: 21, fontWeight: "900", marginTop: 4 },
  todayBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#E8F4EC", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20 },
  todayDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: SUCCESS },
  todayBadgeText: { color: "#3F8060", fontSize: 11, fontWeight: "800" },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  progressTrack: { height: 9, borderRadius: 6, backgroundColor: "#E8F0EA", flex: 1, overflow: "hidden" },
  progressFill: { width: "33.33%", height: "100%", borderRadius: 6, backgroundColor: SUCCESS },
  progressText: { color: SUCCESS, fontSize: 13, fontWeight: "900" },
  progressCaption: { color: MUTED, fontSize: 11, marginTop: 8, marginBottom: 14 },
  doseRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, gap: 9 },
  doseRowNow: { backgroundColor: TINT },
  doseTimeBox: { width: 49 },
  doseTime: { color: INK, fontSize: 13, fontWeight: "900" },
  doseCopy: { flex: 1 },
  doseName: { color: INK, fontSize: 13, fontWeight: "800" },
  doseState: { flexDirection: "row", alignItems: "center", gap: 4 },
  doseStateDone: { backgroundColor: "#E8F4EC", paddingHorizontal: 8, paddingVertical: 6, borderRadius: 20 },
  doseStateNow: { backgroundColor: "#FBF3E6", paddingHorizontal: 8, paddingVertical: 6, borderRadius: 20 },
  doseStateText: { color: MUTED, fontSize: 10, fontWeight: "800" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(26,48,38,0.48)", justifyContent: "center", padding: 14 },
  modalKav: { width: "100%", maxHeight: "90%", alignSelf: "center", maxWidth: 480 },
  modalCard: { backgroundColor: WHITE, borderRadius: 23, paddingHorizontal: 19, paddingTop: 18, paddingBottom: 15, maxHeight: "100%", borderWidth: 1, borderColor: BORDER },
  modalScroll: { flexGrow: 0 },
  modalScrollContent: { paddingBottom: 4 },
  authHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 15 },
  authTitleRow: { flexDirection: "row", alignItems: "center", gap: 11, flex: 1, paddingRight: 8 },
  authIconWrap: { width: 42, height: 42, borderRadius: 14, backgroundColor: TINT, alignItems: "center", justifyContent: "center" },
  authTitle: { color: INK, fontSize: 19, fontWeight: "900" },
  authSub: { color: MUTED, fontSize: 12, marginTop: 2 },
  closeBtn: { width: 35, height: 35, borderRadius: 12, backgroundColor: "#EDF5F0", alignItems: "center", justifyContent: "center" },
  authTabs: { flexDirection: "row", backgroundColor: "#EDF5F0", borderRadius: 14, padding: 4, marginBottom: 14, gap: 4 },
  authTab: { flex: 1, minHeight: 43, paddingVertical: 9, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  authTabActive: { backgroundColor: WHITE, borderWidth: 1, borderColor: BORDER },
  authTabText: { color: MUTED, fontSize: 13, fontWeight: "800" },
  authTabTextActive: { color: NAVY },
  googleGroup: { marginBottom: 6 },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#DADCE0",
    backgroundColor: WHITE,
    paddingHorizontal: 13,
    gap: 4,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 1,
  },
  googleBtnDisabled: { opacity: 0.65 },
  googleIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  googleBtnSpacer: { width: 30 },
  googleBtnText: {
    flex: 1,
    textAlign: "center",
    color: "#1F2937",
    fontSize: 15,
    fontWeight: "800",
  },
  orRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 15, marginBottom: 4 },
  orLine: { flex: 1, height: 1, backgroundColor: BORDER },
  orText: { color: MUTED, fontSize: 11, fontWeight: "700" },
  fieldGroup: { marginBottom: 12 },
  fieldLabel: { color: INK, fontSize: 13, fontWeight: "800", marginBottom: 6 },
  req: { color: colors.danger },
  input: { backgroundColor: "#F7FAF8", borderWidth: 1, borderColor: BORDER, borderRadius: 13, paddingHorizontal: 13, paddingVertical: Platform.OS === "ios" ? 12 : 10, fontSize: 15, color: INK, minHeight: 48 },
  authErrorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: "#F0CECE", borderRadius: 12, paddingHorizontal: 11, paddingVertical: 10, marginTop: 3 },
  authError: { color: colors.danger, fontSize: 12, fontWeight: "700", flex: 1 },
  submitBtn: { backgroundColor: PRIMARY, borderRadius: 14, minHeight: 51, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, marginTop: 13 },
  submitBtnDisabled: { opacity: 0.65 },
  submitBtnText: { color: WHITE, fontSize: 15, fontWeight: "900" },
  forgotBtn: { alignSelf: "flex-end", marginTop: 8, paddingVertical: 4 },
  forgotText: { color: PRIMARY, fontSize: 13, fontWeight: "800" },

  sectionHeading: { marginBottom: 17 },
  eyebrow: { color: PRIMARY, fontSize: 10, fontWeight: "900", letterSpacing: 1.3, marginBottom: 6 },
  eyebrowLight: { color: "#D6EAE0" },
  sectionTitle: { color: INK, fontSize: 25, lineHeight: 32, fontWeight: "900", letterSpacing: -0.5 },
  sectionTitleLight: { color: WHITE },
  sectionDescription: { color: MUTED, fontSize: 14, lineHeight: 22, marginTop: 8 },
  sectionDescriptionLight: { color: "#E1EEE6" },
  featureStack: { gap: 12 },
  featureStackWide: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  featureCard: { backgroundColor: WHITE, borderRadius: 19, padding: 17, borderWidth: 1, borderColor: BORDER },
  featureCardWide: { width: "48.8%", marginBottom: 12 },
  featureCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  featureIcon: { width: 45, height: 45, borderRadius: 14, backgroundColor: TINT, alignItems: "center", justifyContent: "center" },
  featureNumber: { color: "#B7C9BE", fontSize: 21, fontWeight: "900" },
  featureTitle: { color: INK, fontSize: 16, fontWeight: "900", marginBottom: 4 },
  featureText: { color: MUTED, fontSize: 13, lineHeight: 20 },
  benefitSection: { backgroundColor: "#EAF3ED", borderRadius: 22, marginHorizontal: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 16, marginTop: 26, maxWidth: 1080, alignSelf: "center", width: "auto" },
  desktopPair: { width: "100%" },
  desktopPairWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
    maxWidth: 1120,
    alignSelf: "center",
    paddingHorizontal: 20,
    marginTop: 34,
    marginBottom: 18,
  },
  desktopPairCol: {
    flex: 1,
    marginTop: 0,
    marginHorizontal: 0,
    paddingHorizontal: 0,
    maxWidth: "100%",
    width: "auto",
    alignSelf: "auto",
  },
  benefitSectionWide: {
    marginHorizontal: 0,
    marginTop: 0,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 18,
    maxWidth: "100%",
    width: "auto",
    alignSelf: "auto",
  },
  audienceTabs: { flexDirection: "row", backgroundColor: "#DCEBE2", borderRadius: 14, padding: 4, gap: 4, marginTop: 10 },
  audienceTab: { flex: 1, minHeight: 45, borderRadius: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 7 },
  audienceTabActive: { backgroundColor: NAVY },
  audienceTabText: { color: MUTED, fontSize: 12, fontWeight: "800" },
  audienceTabTextActive: { color: WHITE },
  benefitList: { backgroundColor: WHITE, borderRadius: 16, paddingHorizontal: 14, borderWidth: 1, borderColor: "#DCEBE2", marginTop: 12 },
  benefitItem: { flexDirection: "row", alignItems: "flex-start", gap: 11, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#E8F0EA" },
  benefitIcon: { width: 41, height: 41, borderRadius: 13, backgroundColor: TINT, alignItems: "center", justifyContent: "center" },
  benefitCopy: { flex: 1 },
  benefitTitle: { color: INK, fontSize: 14, fontWeight: "900", marginBottom: 3 },
  benefitText: { color: MUTED, fontSize: 12, lineHeight: 18 },
  stepsList: { gap: 0 },
  stepItem: { flexDirection: "row", gap: 12, minHeight: 76 },
  stepRail: { width: 42, alignItems: "center" },
  stepIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: NAVY, alignItems: "center", justifyContent: "center", zIndex: 1 },
  stepConnector: { flex: 1, width: 2, backgroundColor: "#C6DCCF", marginVertical: 3 },
  stepContent: { flex: 1, paddingTop: 2, paddingBottom: 14 },
  stepTitle: { color: INK, fontSize: 15, fontWeight: "900", marginBottom: 3 },
  stepText: { color: MUTED, fontSize: 13, lineHeight: 20 },

  footer: {
    marginTop: 26,
    backgroundColor: NAVY,
    paddingTop: 34,
    paddingBottom: 26,
    paddingHorizontal: 20,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
    marginBottom: -38,
  },
  footerOrbOne: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    top: -120,
    right: -70,
    backgroundColor: "rgba(184,220,203,0.14)",
  },
  footerOrbTwo: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    bottom: -40,
    left: -60,
    backgroundColor: "rgba(184,220,203,0.10)",
  },
  footerOrbThree: {
    position: "absolute",
    width: 90,
    height: 90,
    borderRadius: 45,
    top: 40,
    left: "38%",
    backgroundColor: "rgba(125,211,252,0.10)",
  },
  footerInner: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    gap: 24,
  },
  footerInnerWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 28,
  },
  footerBrand: { gap: 12, flexShrink: 1 },
  footerBrandWide: { flex: 1.2, maxWidth: 360, paddingRight: 10 },
  footerBrandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  footerLogo: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    padding: 5,
    overflow: "hidden",
  },
  footerLogoImage: {
    width: "100%",
    height: "100%",
  },
  footerName: { color: WHITE, fontSize: 22, fontWeight: "900", letterSpacing: -0.2 },
  footerTag: { color: "#BFE3D3", fontSize: 12, fontWeight: "700", marginTop: 2 },
  footerMission: { color: "#D6EBE2", fontSize: 13, lineHeight: 20, maxWidth: 340 },
  footerCol: { gap: 12, flexShrink: 1 },
  footerColWide: { flex: 1, minWidth: 0 },
  footerColTitle: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  footerInfoRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  footerInfoIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  footerInfoCopy: { flex: 1, minWidth: 0 },
  footerInfoLabel: { color: "#9FCBB8", fontSize: 11, fontWeight: "700", marginBottom: 2 },
  footerInfoValue: { color: "#ECF7F2", fontSize: 13, lineHeight: 19, fontWeight: "600" },
  qrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(191,227,211,0.18)",
  },
  qrImageWrap: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
  },
  qrImage: {
    width: 64,
    height: 64,
  },
  qrCopy: { flex: 1 },
  qrText: { color: "#ECF7F2", fontSize: 12, lineHeight: 17, fontWeight: "600" },
  footerInfoLink: { textDecorationLine: "underline", textDecorationColor: "rgba(236,247,242,0.35)" },
  footerDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
    maxWidth: 1120,
    alignSelf: "center",
    width: "100%",
    marginTop: 22,
    marginBottom: 14,
  },
  footerBottom: {
    maxWidth: 1120,
    alignSelf: "center",
    width: "100%",
    gap: 6,
  },
  footerBottomWide: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  footerCopy: { color: "#D6EBE2", fontSize: 12, fontWeight: "700" },
  footerCopyMuted: { color: "#9FCBB8", fontSize: 11, fontWeight: "600" },
});
