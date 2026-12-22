import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

/** 화면 모드: 폰 설정 따라가기 / 늘 밝게 / 늘 어둡게 */
export type ThemeMode = 'system' | 'light' | 'dark';

const KEY = 'moasseuja.theme-mode';

function apply(mode: ThemeMode) {
  // 'unspecified' 면 폰 설정을 따른다. 이걸 바꾸면 useColorScheme 을 쓰는 화면이 모두 다시 그려진다.
  Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
}

/** 앱을 켤 때 저장해 둔 모드를 되살린다. */
export async function restoreThemeMode() {
  const saved = (await AsyncStorage.getItem(KEY)) as ThemeMode | null;
  if (saved === 'light' || saved === 'dark') apply(saved);
}

/** 설정 화면에서 쓰는 현재 모드와 바꾸기. 고른 모드는 이 폰에만 저장된다. */
export function useThemeMode() {
  const [mode, setMode] = useState<ThemeMode>('system');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark') setMode(saved);
    });
  }, []);

  const change = (next: ThemeMode) => {
    setMode(next);
    apply(next);
    AsyncStorage.setItem(KEY, next);
  };

  return [mode, change] as const;
}
