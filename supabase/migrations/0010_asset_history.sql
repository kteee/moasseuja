-- 월별 순자산을 "내역 날짜" 기준으로 계산한다.
-- 예전(0005·0009)에는 자산이 바뀌는 순간의 달에 합계를 찍어 뒀다. 그래서 지난달 내역을 늦게 넣으면
-- 이번 달 변화로 잡혔다. 이제는 자산 금액이 바뀔 때마다 "언제 날짜의 변화인지"를 한 줄씩 남기고,
-- 달마다 그 달 말일까지의 변화를 더해서 합계를 낸다.
--   - 내역 때문에 바뀐 금액: 그 내역의 날짜(occurred_on)
--   - 자산 화면에서 직접 고친 금액, 새 자산, 지운 자산: 고친 날(오늘, 한국 시간)

-- 1) 자산 금액 변동 기록
create table public.asset_movements (
  id           bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  -- 자산을 지우면 비워진다 (지운 기록 자체는 남아야 지난달 합계가 맞는다)
  asset_id     uuid references public.assets (id) on delete set null,
  -- 부채(카드·대출) 쪽 변화인지. 자산을 지워도 알 수 있게 따로 적는다
  debt         boolean not null,
  -- 자산에 적힌 금액이 얼마나 바뀌었는지 (부채는 갚을 돈이 늘면 +)
  amount       bigint not null,
  effective_on date not null,
  created_at   timestamptz not null default now()
);
create index asset_movements_household_idx on public.asset_movements (household_id, effective_on);

alter table public.asset_movements enable row level security;

-- 읽기만 허용한다. 쓰는 것은 아래 트리거뿐이다.
create policy "가구원만 자산 변동 조회" on public.asset_movements
  for select to authenticated using (public.is_household_member(household_id));

-- 2) 내역 때문에 자산이 바뀔 때는, 바꾸기 직전에 내역 날짜를 이 거래 안에서만 쓰는 설정값에 적어 둔다.
--    자산 트리거가 그 날짜를 읽어 변동 기록에 쓴다.
create or replace function public.move_asset_amount(
  p_asset_id uuid, p_household_id uuid, p_amount bigint, p_in boolean, p_sign int,
  p_on date)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_type text;
  v_household uuid;
  v_delta bigint;
begin
  if p_asset_id is null then
    return;
  end if;

  select a.type, a.household_id into v_type, v_household
  from public.assets a where a.id = p_asset_id;
  if v_type is null then
    return; -- 자산이 이미 지워졌으면 할 일이 없다
  end if;
  if v_household <> p_household_id then
    raise exception '다른 가계부의 자산은 쓸 수 없어요';
  end if;

  v_delta := case when p_in then p_amount else -p_amount end;
  if v_type in ('card', 'loan') then
    v_delta := -v_delta;
  end if;

  perform set_config('moasseuja.effective_on', p_on::text, true);
  update public.assets set amount = amount + p_sign * v_delta where id = p_asset_id;
  perform set_config('moasseuja.effective_on', '', true);
end;
$$;

-- 예전 모양(날짜 없는 것)은 이제 안 쓴다
drop function if exists public.move_asset_amount(uuid, uuid, bigint, boolean, int);

create or replace function public.apply_transaction_to_assets(p_tx public.transactions, p_sign int)
returns void
language plpgsql set search_path = ''
as $$
begin
  if p_tx.status <> 'confirmed' then
    return; -- "확인 필요" 내역은 아직 장부에 없으니 자산도 안 바꾼다
  end if;

  if p_tx.kind = 'expense' then
    perform public.move_asset_amount(
      p_tx.asset_id, p_tx.household_id, p_tx.amount, false, p_sign, p_tx.occurred_on);
  elsif p_tx.kind = 'income' then
    perform public.move_asset_amount(
      p_tx.asset_id, p_tx.household_id, p_tx.amount, true, p_sign, p_tx.occurred_on);
  elsif p_tx.kind = 'transfer' then
    perform public.move_asset_amount(
      p_tx.asset_id, p_tx.household_id, p_tx.amount, false, p_sign, p_tx.occurred_on);
    perform public.move_asset_amount(
      p_tx.to_asset_id, p_tx.household_id, p_tx.amount, true, p_sign, p_tx.occurred_on);
  end if;
end;
$$;

-- 3) 자산이 생기고·바뀌고·지워질 때마다 변동을 한 줄씩 남긴다.
create function public.record_asset_movement()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_hid uuid;
  v_on  date := coalesce(
    nullif(current_setting('moasseuja.effective_on', true), '')::date,
    (now() at time zone 'Asia/Seoul')::date);
begin
  v_hid := case when tg_op = 'DELETE' then old.household_id else new.household_id end;
  -- 가계부째 지워지는 중이면 남길 필요가 없다
  if not exists (select 1 from public.households h where h.id = v_hid) then
    return null;
  end if;

  if tg_op = 'INSERT' then
    if new.amount <> 0 then
      insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
      values (v_hid, new.id, new.type in ('card', 'loan'), new.amount, v_on);
    end if;
  elsif tg_op = 'DELETE' then
    if old.amount <> 0 then
      insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
      values (v_hid, null, old.type in ('card', 'loan'), -old.amount, v_on);
    end if;
  elsif (old.type in ('card', 'loan')) <> (new.type in ('card', 'loan')) then
    -- 자산 ↔ 부채로 종류가 바뀌면, 옛 쪽에서 빼고 새 쪽에 더한다
    insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
    values (v_hid, new.id, old.type in ('card', 'loan'), -old.amount, v_on),
           (v_hid, new.id, new.type in ('card', 'loan'), new.amount, v_on);
  elsif new.amount <> old.amount then
    insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
    values (v_hid, new.id, new.type in ('card', 'loan'), new.amount - old.amount, v_on);
  end if;

  return null;
end;
$$;

create trigger assets_record_movement
  after insert or update or delete on public.assets
  for each row execute function public.record_asset_movement();

-- 예전 방식(바뀐 순간의 달에 합계 찍기)은 끈다. 기록 표는 지우지 않고 남겨 둔다.
drop trigger if exists assets_record_net_worth on public.assets;

-- 4) 지금 있는 자산의 지난 기록을 채운다.
--    확정 내역은 그 날짜로, 나머지(처음 적은 금액과 직접 고친 몫)는 자산을 만든 날로 넣는다.
with tx_moves as (
  select t.household_id, t.asset_id, t.occurred_on,
         case when t.kind = 'income' then t.amount else -t.amount end as raw
  from public.transactions t
  where t.status = 'confirmed' and t.asset_id is not null
  union all
  select t.household_id, t.to_asset_id, t.occurred_on, t.amount
  from public.transactions t
  where t.status = 'confirmed' and t.kind = 'transfer' and t.to_asset_id is not null
),
moves as (
  select m.household_id, a.id as asset_id, a.type in ('card', 'loan') as debt, m.occurred_on,
         case when a.type in ('card', 'loan') then -m.raw else m.raw end as amount
  from tx_moves m
  join public.assets a on a.id = m.asset_id
)
insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
select household_id, asset_id, debt, amount, occurred_on from moves
union all
select a.household_id, a.id, a.type in ('card', 'loan'),
       a.amount - coalesce((select sum(m.amount) from moves m where m.asset_id = a.id), 0),
       (a.created_at at time zone 'Asia/Seoul')::date
from public.assets a;

-- 5) 최근 p_months 달의 말일 기준 합계 (이번 달이 맨 앞).
--    known 은 그 달 말일까지 기록이 하나라도 있었는지 (자산을 처음 적기 전 달은 false).
create function public.net_worth_history(p_household_id uuid, p_months int)
returns table (month date, assets bigint, debts bigint, known boolean)
language sql stable set search_path = ''
as $$
  with months as (
    select (date_trunc('month', (now() at time zone 'Asia/Seoul')::date)
            - make_interval(months => g))::date as month
    from generate_series(0, least(greatest(p_months, 1), 60) - 1) g
  )
  select m.month,
         coalesce(sum(v.amount) filter (where not v.debt), 0)::bigint,
         coalesce(sum(v.amount) filter (where v.debt), 0)::bigint,
         count(v.id) > 0
  from months m
  left join public.asset_movements v
    on v.household_id = p_household_id
   and v.effective_on < (m.month + interval '1 month')::date
  group by m.month
  order by m.month desc;
$$;
