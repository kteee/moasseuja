import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** primary: 파란 버튼 / secondary: 연회색 버튼 / danger: 연회색 바탕에 빨간 글씨 */
  variant?: 'primary' | 'secondary' | 'danger';
};

/** 앱 공통 버튼. 높이 52, 모서리 12, 글씨 16 굵게. */
export function Button({ label, onPress, disabled = false, variant = 'primary' }: ButtonProps) {
  const theme = useTheme();
  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? theme.primary : theme.backgroundElement,
          opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}>
      <ThemedText
        style={[
          styles.label,
          {
            color: primary ? theme.onPrimary : variant === 'danger' ? theme.expense : theme.text,
          },
        ]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 12,
  },
  label: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: 600,
  },
});
