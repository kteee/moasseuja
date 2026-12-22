import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RowInset, RowRadius } from '@/constants/theme';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';

type Icon = Exclude<SymbolViewProps['name'], string>;

/** 설정 화면들의 좌우 여백 (가계부 화면과 같다) */
export const SIDE = 17;

/**
 * 메뉴 한 줄: [왼쪽(아이콘·동그라미)] 이름 | 오른쪽 값 | ›
 * onPress 가 없으면 보기만 하는 줄이라 › 도 없다.
 */
export function MenuRow({
  icon,
  left,
  title,
  sub,
  value,
  danger,
  right,
  onPress,
}: {
  icon?: Icon;
  /** 아이콘 대신 왼쪽에 둘 것 (동그라미 등) */
  left?: ReactNode;
  title: string;
  /** 이름 아래 작은 회색 글씨 */
  sub?: string;
  value?: string;
  danger?: boolean;
  /** 오른쪽 끝에 둘 것 (순서 바꾸기 화살표 등) */
  right?: ReactNode;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const color = danger ? theme.expense : theme.textSoft;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: theme.backgroundElement },
      ]}>
      {left}
      {icon && <SymbolView name={{ ...icon, web: icon.android }} size={22} tintColor={color} />}
      <View style={styles.rowText}>
        <ThemedText numberOfLines={1} style={[styles.rowTitle, danger && { color: theme.expense }]}>
          {title}
        </ThemedText>
        {sub ? (
          <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.rowSub}>
            {sub}
          </ThemedText>
        ) : null}
      </View>
      {value !== undefined && (
        <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.rowValue}>
          {value}
        </ThemedText>
      )}
      {right}
      {/* right 를 준 줄은 꺾쇠 대신 그것만 */}
      {onPress && !danger && !right && (
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={20}
          tintColor={theme.textSecondary}
        />
      )}
    </Pressable>
  );
}

/** 묶음 사이의 굵은 회색 띠 + 묶음 이름. first 면 띠 없이 이름만. */
export function GroupTitle({ title, first }: { title: string; first?: boolean }) {
  const theme = useTheme();
  return (
    <>
      {!first && <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />}
      <ThemedText themeColor="textSecondary" style={styles.groupTitle}>
        {title}
      </ThemedText>
    </>
  );
}

/** 세부 화면 틀: 아래에서 올라오는 전체 화면, 머리에 ← 제목, 오른쪽에 right */
export function SubScreen({
  title,
  onClose,
  right,
  children,
}: {
  title: string;
  onClose: () => void;
  right?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.subHeader}>
          <Pressable accessibilityLabel="뒤로" onPress={onClose} hitSlop={10}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              size={24}
              tintColor={theme.text}
            />
          </Pressable>
          <ThemedText style={styles.subTitle}>{title}</ThemedText>
          <View style={styles.flex} />
          {right}
        </View>
        <ScrollView
          contentContainerStyle={styles.subContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** 이름 첫 글자 동그라미 */
export function Initial({ name, size = 40 }: { name: string; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.initial,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.incomeSoft,
        },
      ]}>
      <ThemedText
        style={{
          color: theme.primary,
          fontSize: size * 0.4,
          lineHeight: size * 0.55,
          fontWeight: 700,
        }}>
        {name.charAt(0)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SIDE - RowInset,
    paddingVertical: 8,
    minHeight: 54,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  rowTitle: {
    fontSize: 15.5,
    lineHeight: 22,
  },
  rowSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  rowValue: {
    flexShrink: 1,
    maxWidth: '45%',
    fontSize: 14,
    lineHeight: 20,
  },
  band: {
    height: 10,
    marginTop: 8,
  },
  groupTitle: {
    paddingHorizontal: SIDE,
    paddingTop: 18,
    paddingBottom: 4,
    fontSize: 13,
    lineHeight: 18,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 6,
  },
  subTitle: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: 600,
  },
  subContent: {
    paddingBottom: 32,
  },
  initial: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
