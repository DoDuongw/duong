import type { HealthAnswer } from "../types";
import { colors } from "../theme";

/** Category đăng ký với expo-notifications (không dùng `-` hoặc `:`). */
export const WELLNESS_CATEGORY_ID = "wellness_check";

export const WELLNESS_ANSWER_LABELS: Record<HealthAnswer, string> = {
  good: "Bình thường",
  tired: "Hơi mệt",
  dizzy: "Chóng mặt",
  unwell: "Khó chịu",
  other: "Khác",
};

/** Đủ 5 lựa chọn trạng thái để hiển thị trong app (thẻ hỏi thăm / nhật ký sức khỏe). */
export const WELLNESS_ANSWER_OPTIONS: { value: HealthAnswer; label: string; color: string; bg: string }[] = [
  { value: "good", label: "😊 Bình thường", color: colors.success, bg: colors.successSoft },
  { value: "tired", label: "😴 Hơi mệt", color: colors.warning, bg: colors.warningSoft },
  { value: "dizzy", label: "😵 Chóng mặt", color: colors.warning, bg: colors.warningSoft },
  { value: "unwell", label: "🤢 Khó chịu", color: colors.danger, bg: colors.dangerSoft },
  { value: "other", label: "📝 Khác", color: colors.muted, bg: colors.surface2 },
];

/**
 * Các lựa chọn hiện trực tiếp trên banner push. Android chỉ hiện tối đa 3 nút,
 * nên giữ 3 trạng thái phổ biến nhất; bấm vào thân thông báo để chọn đủ 5 mục.
 */
export const WELLNESS_QUICK_ANSWERS: {
  action: string;
  answer: HealthAnswer;
  title: string;
}[] = [
  { action: "wellness_good", answer: "good", title: "Bình thường" },
  { action: "wellness_tired", answer: "tired", title: "Hơi mệt" },
  { action: "wellness_unwell", answer: "unwell", title: "Khó chịu" },
];

const HEALTH_ANSWERS = new Set<HealthAnswer>(["good", "tired", "dizzy", "unwell", "other"]);

// H?m isHealthAnswer: th?c hi?n "isHealthAnswer" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function isHealthAnswer(value: unknown): value is HealthAnswer {
  return typeof value === "string" && HEALTH_ANSWERS.has(value as HealthAnswer);
}

// H?m parseWellnessAction: th?c hi?n "parseWellnessAction" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export function parseWellnessAction(actionIdentifier: string | null | undefined): HealthAnswer | null {
  if (!actionIdentifier) return null;
  return WELLNESS_QUICK_ANSWERS.find((item) => item.action === actionIdentifier)?.answer ?? null;
}
