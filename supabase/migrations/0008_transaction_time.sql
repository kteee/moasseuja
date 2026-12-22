-- 내역 시간: 날짜(occurred_on)에 더해 몇 시 몇 분에 쓴 돈인지.
-- 예전 내역은 시간이 없어서 비워 둔다(null). 같은 날 안에서는 시간 늦은 것이 위로 온다.
alter table public.transactions
  add column occurred_time time;
