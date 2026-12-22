-- 이체: 수입도 지출도 아닌 돈의 이동 (예: 적금 넣기, 카드값 결제, 배우자에게 보내기).
-- 내역에는 남지만 수입·지출 합계에는 들어가지 않는다. 분류는 붙이지 않는다.

alter table public.transactions
  drop constraint transactions_kind_check;

alter table public.transactions
  add constraint transactions_kind_check
  check (kind in ('expense', 'income', 'transfer'));
