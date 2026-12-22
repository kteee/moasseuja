import type { Kind } from '@/features/transactions/api';

export type Parsed = {
  kind: Kind;
  /** 원 단위 정수 */
  amount: number;
  /** 가맹점(또는 그 비슷한 것). 못 찾으면 알림 제목. */
  merchant: string;
  memo: string | null;
  /** true 면 바로 장부에 넣고, false 면 "확인 필요"로 보낸다. */
  confident: boolean;
};

const AMOUNT = /([0-9][0-9,]*)\s*원/g;

/**
 * 카드·은행 알림 원문에서 금액과 가맹점을 뽑는다.
 * 카드사마다 문구가 달라서 "아는 낱말을 다 지우고 남는 것이 가맹점"이라는 방식으로 읽는다.
 * 결제 알림이 아니면 null.
 */
export function parseNotification(title: string, body: string): Parsed | null {
  const text = `${title}\n${body}`;

  // 광고 표시가 붙은 알림은 "결제하면 5,000원 할인"처럼 금액과 결제 낱말이 있어도 결제가 아니다.
  if (/[(\[]\s*광고\s*[)\]]/.test(text)) return null;

  // 금액: "누적 1,234,567원", "잔액 50,000원" 은 결제 금액이 아니므로 건너뛴다.
  let amount = 0;
  for (const m of text.matchAll(AMOUNT)) {
    const before = text.slice(Math.max(0, m.index - 6), m.index);
    if (/(누적|잔액|한도|잔여)\s*:?\s*$/.test(before)) continue;
    amount = Number(m[1].replaceAll(',', ''));
    if (amount > 0) break;
  }
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;

  const cancelled = /취소/.test(text);
  const approval = /(승인|결제|사용)/.test(text);
  const deposit = /입금/.test(text);
  const transfer = /(출금|이체)/.test(text);
  if (!cancelled && !approval && !deposit && !transfer) return null;

  const merchant = guessMerchant(body);
  const kind: Kind = deposit && !approval ? 'income' : 'expense';

  let memo: string | null = null;
  if (cancelled) memo = '취소 알림 — 원래 내역을 지워 주세요';
  else if (deposit && !approval) memo = '입금 알림';
  else if (transfer && !approval) memo = '출금 알림';

  return {
    kind,
    amount,
    merchant: merchant || stripNumbers(title).slice(0, 30) || '카드 알림',
    memo,
    // 카드 승인이고 가맹점까지 읽혔을 때만 바로 넣는다.
    // 취소, 계좌 입출금(내 계좌끼리 옮긴 것일 수 있다), 가맹점을 못 읽은 것은 사람이 확인한다.
    confident: approval && !cancelled && !deposit && !transfer && merchant.length > 0,
  };
}

function guessMerchant(body: string): string {
  const rest = body
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ') // [Web발신] (일시불) 같은 괄호
    .replace(/(누적|잔액|한도|잔여)\s*:?\s*-?[0-9][0-9,]*\s*원?/g, ' ')
    .replace(/[0-9][0-9,]*\s*원/g, ' ') // 금액
    .replace(/\d{1,2}[/.]\d{1,2}|\d{1,2}월\s*\d{1,2}일/g, ' ') // 날짜
    .replace(/\d{1,2}:\d{2}(:\d{2})?/g, ' ') // 시각
    .replace(/\S*\*\S*/g, ' ') // 홍*동, 1234-**** 처럼 가린 것
    .replace(/\S*(카드|뱅크|은행|페이|Pay)\S*/gi, ' ') // 카드사·은행 이름
    .replace(
      /(승인취소|승인|결제완료|결제|취소|사용|출금|입금|이체|완료|일시불|체크|신용|해외|국내|안내)/g,
      ' ',
    )
    .replace(/\d+\s*개월|할부/g, ' ')
    .replace(/\d{1,3}(?:[\s,]\d{3})+/g, ' ') // "200 000" 처럼 띄어 쓴 금액
    .replace(/(^|\s)\d+(?=\s|$)/g, ' ') // 홀로 남은 숫자 (카드 끝 번호 등)
    .replace(/[|,·:\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 너무 길면 가맹점이 아니라 못 지운 문장이 남은 것이다.
  return rest.length <= 30 ? rest : '';
}

/** 알림 제목을 그대로 쓸 때: 금액처럼 보이는 숫자("200 000", "200,000원")는 뺀다. */
function stripNumbers(title: string): string {
  return title
    .replace(/\d{1,3}(?:[\s,]\d{3})+\s*원?/g, ' ')
    .replace(/[0-9][0-9,]*\s*원/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
