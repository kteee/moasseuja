/** 12345 -> "12,345" */
export function formatWon(amount: number) {
  return String(Math.trunc(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 화면에 보이는 그 날짜 그대로 "YYYY-MM-DD". (UTC 로 바꾸지 않는다) */
export function toDateString(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 화면에 보이는 그 시각 그대로 "HH:MM" */
export function toTimeString(d: Date) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Date -> "오후 1:42" */
export function formatTimeLabel(d: Date) {
  const h = d.getHours();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "2026-12-07" -> 그 날짜의 Date (현지 시간 자정) */
export function parseDateString(dateString: string) {
  const [y, m, d] = dateString.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** Date -> "12월 7일 (월)" */
export function formatDayLabel(d: Date) {
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

/** "2026-12-07" -> "12/07" */
export function formatShortDate(dateString: string) {
  return `${dateString.slice(5, 7)}/${dateString.slice(8, 10)}`;
}

export function addDays(d: Date, days: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function addMonths(d: Date, months: number) {
  return new Date(d.getFullYear(), d.getMonth() + months, 1);
}
