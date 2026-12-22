-- 자산 종류(예금·적금·카드·대출 …)를 가계부마다 직접 관리한다.
-- 이제 자산은 고정된 type 대신 asset_groups 의 한 줄(group_id)을 가리킨다.
-- 종류마다 "부채인지"를 정하고, 자산의 debt 는 그 종류를 따라간다.

-- 1) 종류 목록
create table public.asset_groups (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 20),
  -- 부채면 갚을 돈을 적고, 합계에서 뺀다
  debt         boolean not null default false,
  -- 앱이 그림을 고르는 열쇠 (deposit, savings, stock, real_estate, cash, other, card, loan …)
  icon         text not null default 'other',
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  unique (household_id, name)
);
create index asset_groups_household_idx on public.asset_groups (household_id);

alter table public.asset_groups enable row level security;
create policy "가구원만 자산 종류 사용" on public.asset_groups
  for all to authenticated using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create trigger asset_groups_notify_change
  after insert or update or delete on public.asset_groups
  for each row execute function public.notify_household_change();

-- 2) 기본 종류 넣기 (예전 고정 종류와 같은 것)
create function public.seed_asset_groups(p_household_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.asset_groups (household_id, name, debt, icon, sort_order) values
    (p_household_id, '예금', false, 'deposit', 1),
    (p_household_id, '적금', false, 'savings', 2),
    (p_household_id, '주식·투자', false, 'stock', 3),
    (p_household_id, '부동산', false, 'real_estate', 4),
    (p_household_id, '현금', false, 'cash', 5),
    (p_household_id, '기타', false, 'other', 6),
    (p_household_id, '카드', true, 'card', 7),
    (p_household_id, '대출', true, 'loan', 8)
  on conflict (household_id, name) do nothing;
$$;
revoke execute on function public.seed_asset_groups(uuid) from public, anon, authenticated;

select public.seed_asset_groups(id) from public.households;

-- 3) 자산에 종류와 부채 여부를 단다. 예전 type 은 같은 그림 열쇠의 종류로 옮긴다.
alter table public.assets
  add column group_id uuid references public.asset_groups (id) on delete restrict,
  add column debt boolean not null default false;

update public.assets a
set group_id = g.id, debt = g.debt
from public.asset_groups g
where g.household_id = a.household_id and g.icon = coalesce(a.type, 'other');

alter table public.assets alter column group_id set not null;
create index assets_group_idx on public.assets (group_id);

-- type 은 더 이상 쓰지 않는다 (예전 값만 남겨 둔다)
alter table public.assets drop constraint if exists assets_type_check;
alter table public.assets alter column type drop not null;

-- 4) 자산을 넣거나 종류를 바꾸면: 같은 가계부의 종류인지 확인하고, 부채 여부를 종류에 맞춘다.
create function public.sync_asset_group()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_debt boolean;
begin
  select g.debt into v_debt
  from public.asset_groups g
  where g.id = new.group_id and g.household_id = new.household_id;
  if v_debt is null then
    raise exception '이 가계부의 자산 종류만 고를 수 있어요';
  end if;
  new.debt := v_debt;
  return new;
end;
$$;

create trigger assets_sync_group
  before insert or update of group_id, household_id on public.assets
  for each row execute function public.sync_asset_group();

-- 종류의 부채 여부를 바꾸면 그 종류의 자산도 같이 바뀐다 (변동 기록은 자산 트리거가 남긴다)
create function public.propagate_asset_group_debt()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.assets set debt = new.debt where group_id = new.id and debt <> new.debt;
  return null;
end;
$$;

create trigger asset_groups_propagate_debt
  after update of debt on public.asset_groups
  for each row execute function public.propagate_asset_group_debt();

-- 5) 금액 움직임과 변동 기록이 type 대신 debt 를 보게 한다.
create or replace function public.move_asset_amount(
  p_asset_id uuid, p_household_id uuid, p_amount bigint, p_in boolean, p_sign int,
  p_on date)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_debt boolean;
  v_household uuid;
  v_delta bigint;
begin
  if p_asset_id is null then
    return;
  end if;

  select a.debt, a.household_id into v_debt, v_household
  from public.assets a where a.id = p_asset_id;
  if v_household is null then
    return; -- 자산이 이미 지워졌으면 할 일이 없다
  end if;
  if v_household <> p_household_id then
    raise exception '다른 가계부의 자산은 쓸 수 없어요';
  end if;

  v_delta := case when p_in then p_amount else -p_amount end;
  if v_debt then
    v_delta := -v_delta;
  end if;

  perform set_config('moasseuja.effective_on', p_on::text, true);
  update public.assets set amount = amount + p_sign * v_delta where id = p_asset_id;
  perform set_config('moasseuja.effective_on', '', true);
end;
$$;

create or replace function public.record_asset_movement()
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
      values (v_hid, new.id, new.debt, new.amount, v_on);
    end if;
  elsif tg_op = 'DELETE' then
    if old.amount <> 0 then
      insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
      values (v_hid, null, old.debt, -old.amount, v_on);
    end if;
  elsif old.debt <> new.debt then
    -- 자산 ↔ 부채로 바뀌면, 옛 쪽에서 빼고 새 쪽에 더한다
    insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
    values (v_hid, new.id, old.debt, -old.amount, v_on),
           (v_hid, new.id, new.debt, new.amount, v_on);
  elsif new.amount <> old.amount then
    insert into public.asset_movements (household_id, asset_id, debt, amount, effective_on)
    values (v_hid, new.id, new.debt, new.amount - old.amount, v_on);
  end if;

  return null;
end;
$$;

-- 6) 새 가계부를 만들 때 기본 종류도 넣는다
create or replace function public.create_household(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다';
  end if;

  insert into public.households (name, created_by) values (p_name, v_uid) returning id into v_id;
  insert into public.household_members (household_id, user_id, role, nickname)
  values (v_id, v_uid, 'owner', public.default_nickname(v_uid));

  insert into public.categories (household_id, kind, name, sort_order) values
    (v_id, 'expense', '식비', 1), (v_id, 'expense', '생활', 2), (v_id, 'expense', '교통', 3),
    (v_id, 'expense', '주거', 4), (v_id, 'expense', '의료', 5), (v_id, 'expense', '여가', 6),
    (v_id, 'expense', '기타', 99),
    (v_id, 'income', '월급', 1), (v_id, 'income', '기타', 99);

  perform public.seed_subcategories(v_id);
  perform public.seed_asset_groups(v_id);

  return v_id;
end;
$$;
