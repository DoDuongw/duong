// H?m firebaseAuthMessage: th?c hi?n "firebaseAuthMessage" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function firebaseAuthMessage(e: unknown): string {
  const err = e as any;
  const code = err?.code || "";
  if (code.includes("email-already-in-use") || code.includes("credential-already-in-use")) {
    return "Email/ SĐT này đã được sử dụng";
  }
  if (code.includes("provider-already-linked")) return "Tài khoản này đã được liên kết trước đó";
  if (code.includes("google-native-unavailable")) {
    return "Đăng nhập Google trên ứng dụng di động cần bản development build và Google Client ID. Trong lúc chờ, bạn có thể dùng Google trên bản web hoặc đăng nhập bằng email/số điện thoại.";
  }
  if (code.includes("operation-not-allowed") || code.includes("admin-restricted-operation")) {
    return "Phương thức đăng nhập này chưa được bật trên Firebase. Vui lòng bật Anonymous và/hoặc Google trong Firebase Console → Authentication → Sign-in method.";
  }
  if (code.includes("popup-closed-by-user") || code.includes("cancelled-popup-request")) {
    return "Bạn đã đóng cửa sổ đăng nhập Google. Vui lòng thử lại.";
  }
  if (code.includes("popup-blocked")) {
    return "Trình duyệt đã chặn cửa sổ đăng nhập Google. Hãy cho phép pop-up cho trang này rồi thử lại.";
  }
  if (code.includes("account-exists-with-different-credential")) {
    return "Email Google này đã được đăng ký bằng phương thức khác. Hãy đăng nhập bằng email/số điện thoại và mật khẩu.";
  }
  if (code.includes("unauthorized-domain")) {
    return "Tên miền này chưa được cấp phép cho đăng nhập Google. Thêm tên miền vào Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code.includes("network-request-failed")) {
    return "Không kết nối được tới Firebase. Kiểm tra mạng rồi thử lại.";
  }
  if (code.includes("invalid-email")) return "Email không hợp lệ";
  if (code.includes("weak-password")) return "Mật khẩu quá yếu";
  if (code.includes("user-not-found") || code.includes("wrong-password") || code.includes("invalid-credential")) {
    return "Thông tin đăng nhập không đúng";
  }
  if (code.includes("too-many-requests")) return "Quá nhiều yêu cầu, vui lòng thử lại sau";
  if (code.includes("phone-account-reset-not-allowed")) {
    return "Tài khoản đăng ký bằng số điện thoại không thể tự khôi phục qua email. Vui lòng liên hệ quản trị viên để được hỗ trợ đặt lại mật khẩu.";
  }
  return err?.message || "Đã xảy ra lỗi";
}
