// 하단 탭(안드로이드 Material BottomNavigationView)을 더 낮게 만든다.
// 탭 부품에 크기 옵션이 없어서, 머티리얼 라이브러리의 기본 크기 값을 앱 리소스로 덮어쓴다.
// 네이티브 설정이라 바꾸면 다시 빌드해야 한다 (npx expo run:android).
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const DIMENS = {
  // 탭 전체 최소 높이 (기본 80dp)
  m3_bottom_nav_min_height: '62dp',
  // 아이콘 위 여백 (기본 12dp)
  m3_bottom_nav_item_padding_top: '8dp',
  // 글씨 아래 여백 (기본 16dp)
  m3_bottom_nav_item_padding_bottom: '8dp',
  // 아이콘과 글씨 사이 (기본 4dp)
  m3_navigation_item_active_indicator_label_padding: '0dp',
};

module.exports = function withCompactTabBar(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/values');
      fs.mkdirSync(dir, { recursive: true });
      const items = Object.entries(DIMENS)
        .map(([name, value]) => `  <dimen name="${name}" tools:override="true">${value}</dimen>`)
        .join('\n');
      fs.writeFileSync(
        path.join(dir, 'compact_tab_bar.xml'),
        `<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools">\n${items}\n</resources>\n`,
      );
      return cfg;
    },
  ]);
};
