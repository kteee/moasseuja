-- 모아쓰자 초기 스키마
-- 원칙: 금액은 원 단위 정수(bigint), 거래 날짜는 date, 모든 데이터는 가구(household) 단위로 격리.

-- ───────────── 테이블 ─────────────

create table public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 30),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  nickname     text,
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members (user_id);

create table public.household_invites (
  code         text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  created_by   uuid not null references auth.users (id),
  expires_at   timestamptz not null default now() + interval '7 days'
);

create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind         text not null check (kind in ('expense', 'income')),
  name         text not null check (char_length(name) between 1 and 20),
  sort_order   int  not null default 0,
  unique (household_id, kind, name)
);

create table public.transactions (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by   uuid not null references auth.users (id),
  kind         text not null check (kind in ('expense', 'income')),
  amount       bigint not null check (amount > 0),          -- 원 단위 정수
  occurred_on  date not null,                               -- 사용자가 본 날짜 그대로
  category_id  uuid references public.categories (id) on delete set null,
  merchant     text,
  memo         text,
  -- manual: 직접 입력 / notification: 카드 알림에서 자동 수집
  source       text not null default 'manual' check (source in ('manual', 'notification')),
  -- pending: 알림 파싱이 애매해서 사용자 확인을 기다리는 내역
  status       text not null default 'confirmed' check (status in ('confirmed', 'pending')),
  -- 같은 알림이 두 번 올라오는 것을 막는 키 (알림에서 온 내역만 채운다)
  source_key   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (household_id, source_key)
);
create index transactions_household_date_idx
  on public.transactions (household_id, occurred_on desc);

-- ───────────── 권한 판별 함수 ─────────────
-- 정책 안에서 household_members 를 직접 조회하면 정책이 자기 자신을 다시 부르므로 함수로 뺀다.

create function public.is_household_member(hid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
  );
$$;

-- ───────────── RLS ─────────────

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.categories        enable row level security;
alter table public.transactions      enable row level security;

create policy "가구원만 가구 조회" on public.households
  for select to authenticated using (public.is_household_member(id));
create policy "가구원만 가구 이름 수정" on public.households
  for update to authenticated using (public.is_household_member(id))
  with check (public.is_household_member(id));

create policy "같은 가구원 목록 조회" on public.household_members
  for select to authenticated using (public.is_household_member(household_id));
create policy "본인만 가구 탈퇴" on public.household_members
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "가구원만 초대 조회" on public.household_invites
  for select to authenticated using (public.is_household_member(household_id));
create policy "가구원만 초대 생성" on public.household_invites
  for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = (select auth.uid()));
create policy "가구원만 초대 삭제" on public.household_invites
  for delete to authenticated using (public.is_household_member(household_id));

create policy "가구원만 카테고리 사용" on public.categories
  for all to authenticated using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "가구원만 거래 조회" on public.transactions
  for select to authenticated using (public.is_household_member(household_id));
create policy "가구원만 거래 추가" on public.transactions
  for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = (select auth.uid()));
create policy "가구원만 거래 수정" on public.transactions
  for update to authenticated using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
create policy "가구원만 거래 삭제" on public.transactions
  for delete to authenticated using (public.is_household_member(household_id));

-- ───────────── 가구 만들기 / 초대 코드로 들어가기 ─────────────
-- 가구와 가구원은 테이블에 직접 insert 하지 못하게 하고 아래 함수로만 만든다.

create function public.create_household(p_name text)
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
  insert into public.household_members (household_id, user_id, role) values (v_id, v_uid, 'owner');

  insert into public.categories (household_id, kind, name, sort_order) values
    (v_id, 'expense', '식비', 1), (v_id, 'expense', '생활', 2), (v_id, 'expense', '교통', 3),
    (v_id, 'expense', '주거', 4), (v_id, 'expense', '의료', 5), (v_id, 'expense', '여가', 6),
    (v_id, 'expense', '기타', 99),
    (v_id, 'income', '월급', 1), (v_id, 'income', '기타', 99);

  return v_id;
end;
$$;

create function public.join_household(p_code text)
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

  select household_id into v_id
  from public.household_invites
  where code = p_code and expires_at > now();

  if v_id is null then
    raise exception '초대 코드가 없거나 만료되었습니다';
  end if;

  insert into public.household_members (household_id, user_id)
  values (v_id, v_uid)
  on conflict do nothing;

  return v_id;
end;
$$;

revoke execute on function public.is_household_member(uuid) from public, anon;
revoke execute on function public.create_household(text)   from public, anon;
revoke execute on function public.join_household(text)     from public, anon;
grant  execute on function public.is_household_member(uuid) to authenticated;
grant  execute on function public.create_household(text)   to authenticated;
grant  execute on function public.join_household(text)     to authenticated;

-- ───────────── updated_at 자동 갱신 ─────────────

create function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger transactions_touch_updated_at
  before update on public.transactions
  for each row execute function public.touch_updated_at();
