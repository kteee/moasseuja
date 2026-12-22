import { type ReactNode, useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** 앱 공통 입력칸: 흰 바탕에 얇은 회색 테두리, 누르면 테두리가 파랗게. 높이 50. */
export function TextField({
  suffix,
  ...props
}: TextInputProps & {
  /** 칸 오른쪽 끝에 붙는 글자 (예: "원") */
  suffix?: ReactNode;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: theme.surface,
          borderColor: focused ? theme.primary : theme.backgroundSelected,
        },
      ]}>
      <TextInput
        placeholderTextColor={theme.textSecondary}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[styles.input, { color: theme.text }, props.style]}
      />
      {suffix !== undefined && (
        <ThemedText themeColor="textSecondary" style={styles.suffix}>
          {suffix}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 12,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 15.5,
    padding: 0,
  },
  suffix: {
    fontSize: 15.5,
    lineHeight: 21,
    marginLeft: 6,
  },
});
