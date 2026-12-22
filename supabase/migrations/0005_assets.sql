-- 자산 현황판: 예금·적금·주식·부동산·대출 등을 직접 적어두고 순자산과 월별 변화를 본다.
-- 가계부 내역(transactions)과는 따로 움직인다.

create table public.assets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- loan 만 부채, 나머지는 자산
  type         text not null check (type in
                 ('deposit', 'savings', 'stock', 'real_estate', 'cash', 'other', 'loan')),
  name         text not null check (char_length(name) between 1 and 30),
  amount       bigint not null check (amount >= 0),   -- 원 단위 정수, 대출도 양수로 적는다
  memo         text,
  created_by   uuid not null references auth.users (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index assets_household_idx on public.assets (household_id);

-- 달마다의 합계 기록. 자산이 바뀔 때마다 "이번 달" 줄을 덮어쓰고, 달이 넘어가면 지난달 줄은 그대로 남는다.
create table public.net_worth_snapshots (
  household_id uuid not null references public.households (id) on delete cascade,
  month        date not null,                         -- 그 달의 1일 (한국 시간 기준)
  assets       bigint not null,
  debts        bigint not null,
  updated_at   timestamptz not null default now(),
  primary key (household_id, month)
);

alter table public.assets              enable row level security;
alter table public.net_worth_snapshots enable row level security;

create policy "가구원만 자산 조회" on public.assets
  for select to authenticated using (public.is_household_member(household_id));
create policy "가구원만 자산 추가" on public.assets
  for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = (select auth.uid()));
create policy "가구원만 자산 수정" on public.assets
  for update to authenticated using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
create policy "가구원만 자산 삭제" on public.assets
  for delete to authenticated using (public.is_household_member(household_id));

-- 월별 기록은 읽기만 허용한다. 쓰는 것은 아래 트리거뿐이다.
create policy "가구원만 월별 기록 조회" on public.net_worth_snapshots
  for select to authenticated using (public.is_household_member(household_id));

create function public.record_net_worth()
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

  -- 가구 자체가 지워지는 중이면 기록할 곳이 없다.
  if not exists (select 1 from public.households h where h.id = v_hid) then
    return null;
  end if;

  select coalesce(sum(a.amount) filter (where a.type <> 'loan'), 0),
         coalesce(sum(a.amount) filter (where a.type =  'loan'), 0)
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

create trigger assets_record_net_worth
  after insert or update or delete on public.assets
  for each row execute function public.record_net_worth();

create trigger assets_touch_updated_at
  before update on public.assets
  for each row execute function public.touch_updated_at();

-- 실시간 공유: 배우자가 자산을 고치면 내 화면도 바로 갱신된다.
create trigger assets_notify_change
  after insert or update or delete on public.assets
  for each row execute function public.notify_household_change();
