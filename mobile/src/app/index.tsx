import { Redirect } from "expo-router";
import { useAuth } from "../hooks/useXacThuc";
import { ActivityIndicator, View, StyleSheet } from "react-native";
import { colors } from "../theme";

// Index: màn khởi động — chờ useAuth() initializes xong rồi điều hướng theo trạng thái đăng nhập.
export default function Index() {
  const { initializing, user } = useAuth();

  // Đang khởi tạo phiên Firebase/hồ sơ: hiển thị ActivityIndicator chờ sẵn sàng.
  if (initializing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // Chưa đăng nhập: chuyển tới màn chào mừng /chao_mung.
  if (!user) {
    return <Redirect href="/chao_mung" />;
  }

  // Đã đăng nhập: vào nhóm tab chính /(tabs).
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
