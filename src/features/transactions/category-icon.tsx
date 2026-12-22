import { type SymbolViewProps, SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

type Icon = Exclude<SymbolViewProps['name'], string>;

/** 기본 분류마다 쓰는 그림. 여기에 없는 분류는 이름 첫 글자를 대신 쓴다. */
const ICONS: Record<string, Icon> = {
  식비: { ios: 'fork.knife', android: 'restaurant' },
  생활: { ios: 'basket', android: 'shopping_basket' },
  교통: { ios: 'bus', android: 'directions_bus' },
  주거: { ios: 'house', android: 'home' },
  의료: { ios: 'cross.case', android: 'medical_services' },
  여가: { ios: 'cart', android: 'shopping_cart' },
  월급: { ios: 'banknote', android: 'payments' },
  이체: { ios: 'arrow.left.arrow.right', android: 'swap_horiz' },
  기타: { ios: 'ellipsis', android: 'more_horiz' },
};

/** 분류마다 정해 둔 색. 여기에 없는 분류는 이름으로 아래 목록에서 하나를 고른다. */
const COLORS: Record<string, string> = {
  식비: '#E07A1F',
  생활: '#2A8FA6',
  교통: '#7B5CD6',
  주거: '#3D6FD8',
  의료: '#2E9C72',
  여가: '#E07A1F',
  월급: '#3D6FD8',
  이체: '#D4513D',
  기타: '#B9861A',
};
const PALETTE = [
  '#7B5CD6',
  '#D4513D',
  '#E07A1F',
  '#2E9C72',
  '#3D6FD8',
  '#B9861A',
  '#D0478A',
  '#2A8FA6',
];

export function colorOf(name: string) {
  if (COLORS[name]) return COLORS[name];
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  return PALETTE[hash % PALETTE.length];
}

/** 내역 왼쪽의 동그라미: 옅은 색 바탕에 분류 그림(또는 첫 글자). */
export function CategoryIcon({
  name,
  size = 43,
  color = colorOf(name),
}: {
  name: string;
  size?: number;
  /** 통계처럼 그래프 색과 맞춰야 할 때 색을 직접 준다 */
  color?: string;
}) {
  const icon = ICONS[name];
  return (
    <View
      style={[
        styles.circle,
        // 같은 색을 옅게(약 13%) 깔아 바탕으로 쓴다. 다크 모드에서도 어색하지 않다.
        { width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}22` },
      ]}>
      {icon ? (
        <SymbolView name={{ ...icon, web: icon.android }} size={size * 0.5} tintColor={color} />
      ) : (
        <Text style={[styles.letter, { color, fontSize: size * 0.4 }]}>
          {name.trim().charAt(0) || '·'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontWeight: 700,
  },
});
