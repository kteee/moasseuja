/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#111111',
    background: '#ffffff',
    /** 요약·내역이 놓이는 면. 지금은 바탕과 같은 흰색이다 */
    surface: '#ffffff',
    backgroundElement: '#F4F5F7',
    /** backgroundElement 보다 한 단계 연한 회색 (수입·지출 상자) */
    backgroundSubtle: '#F8F9FA',
    backgroundSelected: '#E9EBEE',
    textSecondary: '#7A808A',
    /** 검정보다 한 단계 옅은 글씨 (날짜 줄 등) */
    textSoft: '#3F444C',
    /** 메인 컬러(파랑). + 버튼·탭·저장 버튼에 쓴다. 바꾸려면 여기만 고치면 된다. */
    primary: '#2F6FE4',
    onPrimary: '#ffffff',
    /** 메인 컬러를 아주 옅게 깐 바탕 (선택된 분류 등) */
    primarySoft: '#EAF1FD',
    /** 선택된 거르기 칩 바탕(남색)과 그 위 글씨 */
    ink: '#1E2533',
    onInk: '#ffffff',
    /** 수입(파랑)·지출(빨강) 글씨와, 그 뒤에 까는 옅은 바탕 */
    income: '#2F6FE4',
    incomeSoft: '#EAF1FD',
    expense: '#E5484D',
    expenseSoft: '#FDECEC',
    // 날짜 줄 합계처럼 작게 보이는 수입·지출 글씨에 쓰는 톤다운 색
    incomeMuted: '#4A78D6',
    expenseMuted: '#DC5F63',
  },
  // 다크: 순검정 대신 살짝 뜬 먹색 한 가지 바탕, 띠·칸은 그보다 한두 단계 밝게, 보조 글씨는 확실히 어둡게
  dark: {
    text: '#ECEEF1',
    background: '#121316',
    surface: '#121316',
    backgroundElement: '#25282D',
    backgroundSubtle: '#1D1F24',
    backgroundSelected: '#30343A',
    textSecondary: '#9DA3AC',
    textSoft: '#D3D7DC',
    primary: '#5B8DEF',
    onPrimary: '#ffffff',
    primarySoft: '#1A2740',
    ink: '#E9EBEE',
    onInk: '#111111',
    income: '#6E9BF5',
    incomeSoft: '#1A2740',
    expense: '#F2676B',
    expenseSoft: '#3A1E20',
    incomeMuted: '#7A9CE6',
    expenseMuted: '#E57A7D',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

/**
 * 목록 줄을 눌렀을 때 회색 바탕이 화면 끝까지 차지 않고, 좌우로 이만큼 띄운 둥근 네모로 보이게 한다.
 * 줄 안쪽 좌우 여백에서 이만큼 빼고 바깥 여백으로 옮기므로 글자 위치는 그대로다.
 */
export const RowInset = 8;
export const RowRadius = 12;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
