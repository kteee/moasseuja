import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { type Household, useSelectHousehold } from '@/features/household/api';
import { useTheme } from '@/hooks/use-theme';

/**
 * 가계부 고르기 시트 (테마 시트와 같은 모양). 내가 만든 가계부가 먼저, 그다음 참여한 순서.
 * 이름 아래에 작은 역할 배지(관리자 / 참여자).
 */
export function HouseholdPicker({
  visible,
  userId,
  current,
  households,
  onClose,
}: {
  visible: boolean;
  userId: string;
  current: Household;
  households: Household[];
  onClose: () => void;
}) {
  const theme = useTheme();
  const select = useSelectHousehold(userId);
  if (!visible) return null;

  // households 는 참여한 순서로 온다. 만든 것만 앞으로 (순서는 그대로)
  const sorted = [
    ...households.filter((h) => h.role === 'owner'),
    ...households.filter((h) => h.role !== 'owner'),
  ];

  return (
    <BottomSheet title="가계부 변경" onClose={onClose}>
      {(close) => (
        <View>
          {sorted.map((h) => {
            const on = h.id === current.id;
            return (
              <Pressable
                key={h.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={async () => {
                  if (!on) await select(h.id);
                  close();
                }}
                style={styles.option}>
                {/* 이름 아래에 작은 역할 배지 */}
                <View style={styles.texts}>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.optionText,
                      styles.shrink,
                      on && { color: theme.primary, fontWeight: 600 },
                    ]}>
                    {h.name}
                  </ThemedText>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          h.role === 'owner' ? theme.incomeSoft : theme.backgroundElement,
                      },
                    ]}>
                    <ThemedText
                      style={[
                        styles.badgeText,
                        { color: h.role === 'owner' ? theme.primary : theme.textSecondary },
                      ]}>
                      {h.role === 'owner' ? '관리자' : '참여자'}
                    </ThemedText>
                  </View>
                </View>
                {on && (
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    size={22}
                    tintColor={theme.primary}
                  />
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 58,
    paddingVertical: 6,
  },
  texts: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 3,
  },
  shrink: {
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  badgeText: {
    fontSize: 10.5,
    lineHeight: 15,
    fontWeight: 600,
  },
  optionText: {
    fontSize: 16,
    lineHeight: 22,
  },
});
