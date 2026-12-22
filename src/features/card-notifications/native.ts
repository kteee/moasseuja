import { requireOptionalNativeModule } from 'expo';

/** 폰이 모아 둔 알림 한 건 (원문 그대로). */
export type Captured = {
  id: number;
  packageName: string;
  title: string;
  body: string;
  /** 알림이 뜬 시각 (밀리초) */
  postedAt: number;
};

type CardNotificationsModule = {
  isEnabled(): boolean;
  openSettings(): void;
  setWatchedPackages(packages: string[]): void;
  getCaptured(): Promise<Captured[]>;
  remove(ids: number[]): Promise<void>;
};

/**
 * 안드로이드 전용 네이티브 모듈 (modules/card-notifications).
 * 웹이거나, 이 모듈이 들어가기 전에 만든 빌드에서는 null 이다.
 */
export const CardNotifications =
  requireOptionalNativeModule<CardNotificationsModule>('CardNotifications');

/**
 * 알림을 지켜볼 앱. 카드·은행·간편결제 앱만 넣는다.
 * 문자·카카오톡은 사적인 대화가 섞여 있어 넣지 않는다.
 */
export const WATCHED_PACKAGES = [
  'com.kbcard.cxh.appcard', // KB Pay
  'com.kbstar.kbbank', // KB스타뱅킹
  'com.shcard.smartpay', // 신한 SOL페이
  'com.shinhan.sbanking', // 신한 SOL뱅크
  'com.kakaobank.channel', // 카카오뱅크
  'com.kakaopay.app', // 카카오페이
  'com.naverfin.payapp', // 네이버페이
  'viva.republica.toss', // 토스
  'nh.smart.nhcok', // NH콕뱅크
  'gov.incheon.incheonercard', // 인천e음
  'kr.co.samsungcard.mpocket', // 삼성카드
  'com.hyundaicard.appcard', // 현대카드
  'com.lcacApp', // 롯데카드
  'com.hanaskcard.paycla', // 하나카드
  'com.wooricard.smartapp', // 우리카드
  'com.samsung.android.spay', // 삼성페이 (삼성 월렛)
];
