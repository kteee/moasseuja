-- 내역 ↔ 자산 연결.
-- 지출·수입은 자산 하나(asset_id), 이체는 보내는 자산(asset_id) → 받는 자산(to_asset_id).
-- 받는 자산이 비어 있으면 "외부"(내 자산이 아닌 곳)로 보낸 것.
-- 확정된(confirmed) 내역을 넣고·고치고·지우면 그 자산 금액이 자동으로 바뀐다.
-- 예전 내역은 자산이 비어 있어서 금액에 영향이 없다.

-- 1) 자산 종류에 카드 추가. 카드와 대출은 부채(갚을 돈)다.
alter table public.assets drop constraint if exists assets_type_check;
alter table public.assets
  add constraint assets_type_check check (type in
    ('deposit', 'savings', 'stock', 'real_estate', 'cash', 'other', 'card', 'loan'));

-- 내역이 자동으로 빼다 보면 통장이 마이너스가 될 수도 있으니 0 이상 제한을 푼다.
alter table public.assets drop constraint if exists assets_amount_check;

-- 2) 내역에 자산 칸
alter table public.transactions
  add column asset_id    uuid references public.assets (id) on delete set null,
  add column to_asset_id uuid references public.assets (id) on delete set null;

create index transactions_asset_idx    on public.transactions (asset_id);
create index transactions_to_asset_idx on public.transactions (to_asset_id);

-- 3) 자산 금액 바꾸기 도우미.
-- p_in 이 true 면 돈이 그 자산으로 "들어온" 것(수입, 이체 받음), false 면 "나간" 것(지출, 이체 보냄).
-- 일반 자산은 들어오면 +, 나가면 -. 부채(카드·대출)는 반대: 카드로 쓰면 갚을 돈 +, 갚으면 -.
create function public.move_asset_amount(
  p_asset_id uuid, p_household_id uuid, p_amount bigint, p_in boolean, p_sign int)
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

  update public.assets set amount = amount + p_sign * v_delta where id = p_asset_id;
end;
$$;

-- 내역 한 줄이 자산에 주는 영향을 p_sign(+1 적용, -1 되돌리기)만큼 반영한다.
create function public.apply_transaction_to_assets(p_tx public.transactions, p_sign int)
returns void
language plpgsql set search_path = ''
as $$
begin
  if p_tx.status <> 'confirmed' then
    return; -- "확인 필요" 내역은 아직 장부에 없으니 자산도 안 바꾼다
  end if;

  if p_tx.kind = 'expense' then
    perform public.move_asset_amount(p_tx.asset_id, p_tx.household_id, p_tx.amount, false, p_sign);
  elsif p_tx.kind = 'income' then
    perform public.move_asset_amount(p_tx.asset_id, p_tx.household_id, p_tx.amount, true, p_sign);
  elsif p_tx.kind = 'transfer' then
    perform public.move_asset_amount(p_tx.asset_id, p_tx.household_id, p_tx.amount, false, p_sign);
    perform public.move_asset_amount(p_tx.to_asset_id, p_tx.household_id, p_tx.amount, true, p_sign);
  end if;
end;
$$;

create function public.transactions_sync_assets()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.apply_transaction_to_assets(old, -1);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.apply_transaction_to_assets(new, 1);
  end if;
  return null;
end;
$$;

create trigger transactions_sync_assets
  after insert or update or delete on public.transactions
  for each row execute function public.transactions_sync_assets();

-- 4) 월별 순자산 기록: 카드도 부채로 센다. (나머지는 0005 와 동일)
create or replace function public.record_net_worth()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_hid    uuid;
  v_month  date := date_trunc('month', now() at time zone 'Asia/Seoul')::date;
  v_assets bigint;
  v_debts  bigint;
begin
  if tg_op = 'DELETE' then
    v_hid := old.household_id;
  else
    v_hid := new.household_id;
  end if;

  if not exists (select 1 from public.households h where h.id = v_hid) then
    return null;
  end if;

  select coalesce(sum(a.amount) filter (where a.type not in ('loan', 'card')), 0),
         coalesce(sum(a.amount) filter (where a.type in ('loan', 'card')), 0)
    into v_assets, v_debts
  from public.assets a
  where a.household_id = v_hid;

  insert into public.net_worth_snapshots as s (household_id, month, assets, debts)
  values (v_hid, v_month, v_assets, v_debts)
  on conflict (household_id, month)
  do update set assets = excluded.assets, debts = excluded.debts, updated_at = now();

  return null;
end;
$$;
