import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

type Icon = Exclude<SymbolViewProps['name'], string>;

/**
 * 자산 종류에 고를 수 있는 그림과 색. 종류 관리 화면에서 이 순서대로 보여준다.
 * 처음 8개는 기본 종류(예금·적금 …)가 쓰는 것.
 */
export const ASSET_ICONS: Record<string, { icon: Icon; color: string }> = {
  deposit: { icon: { ios: 'building.columns', android: 'account_balance' }, color: '#3D6FD8' },
  savings: { icon: { ios: 'banknote', android: 'savings' }, color: '#E07A1F' },
  stock: { icon: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up' }, color: '#D4513D' },
  real_estate: { icon: { ios: 'house', android: 'home' }, color: '#2A8FA6' },
  cash: { icon: { ios: 'banknote', android: 'payments' }, color: '#2E9C72' },
  other: { icon: { ios: 'ellipsis', android: 'more_horiz' }, color: '#B9861A' },
  card: { icon: { ios: 'creditcard', android: 'credit_card' }, color: '#7B5CD6' },
  loan: { icon: { ios: 'doc.text', android: 'request_quote' }, color: '#D0478A' },
  wallet: { icon: { ios: 'wallet.pass', android: 'account_balance_wallet' }, color: '#2E9C72' },
  pension: { icon: { ios: 'person.crop.circle', android: 'elderly' }, color: '#3D6FD8' },
  insurance: { icon: { ios: 'shield', android: 'shield' }, color: '#2A8FA6' },
  coin: { icon: { ios: 'bitcoinsign.circle', android: 'currency_bitcoin' }, color: '#E07A1F' },
  car: { icon: { ios: 'car', android: 'directions_car' }, color: '#7B5CD6' },
  gift: { icon: { ios: 'gift', android: 'redeem' }, color: '#D0478A' },
  travel: { icon: { ios: 'airplane', android: 'flight' }, color: '#2A8FA6' },
  point: { icon: { ios: 'star', android: 'stars' }, color: '#B9861A' },
};

export const ASSET_ICON_KEYS = Object.keys(ASSET_ICONS);

/** 자산 종류 동그라미: 옅은 색 바탕에 그림 (가계부 분류 아이콘과 같은 모양) */
export function AssetIcon({ icon, size = 42 }: { icon: string; size?: number }) {
  const { icon: symbol, color } = ASSET_ICONS[icon] ?? ASSET_ICONS.other;
  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}22` },
      ]}>
      <SymbolView name={{ ...symbol, web: symbol.android }} size={size * 0.5} tintColor={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
