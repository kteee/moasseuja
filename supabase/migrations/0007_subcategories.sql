-- 소분류: 분류 아래 한 단계 더 (예: 식비 > 외식). 2단계까지만.
-- 내역(transactions.category_id)은 소분류나 대분류 중 하나를 가리킨다. 소분류는 골라도 되고 안 골라도 된다.

alter table public.categories
  add column parent_id uuid references public.categories (id) on delete cascade;

create index categories_parent_idx on public.categories (parent_id);

-- 이름 중복 검사를 "같은 대분류 아래에서만"으로 바꾼다.
-- (식비 > 기타 와 생활 > 기타 처럼 다른 대분류 밑에 같은 이름은 괜찮다. 대분류끼리는 지금처럼 겹치면 안 된다.)
-- 예전 (household_id, kind, name) 겹침 금지 규칙을 이름이 무엇이든 찾아서 지운다.
do $$
declare
  v_name text;
begin
  select con.conname into v_name
  from pg_constraint con
  where con.conrelid = 'public.categories'::regclass
    and con.contype = 'u'
    and (
      select array_agg(att.attname::text order by att.attname)
      from unnest(con.conkey) as k (attnum)
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = k.attnum
    ) = array['household_id', 'kind', 'name'];
  if v_name is not null then
    execute format('alter table public.categories drop constraint %I', v_name);
  end if;
end;
$$;
alter table public.categories
  add constraint categories_name_unique unique nulls not distinct (household_id, kind, parent_id, name);

-- 소분류 규칙: 부모는 대분류여야 하고(3단계 금지), 같은 가계부·같은 종류(지출/수입)여야 한다.
-- 소분류를 가진 대분류는 다른 대분류 밑으로 옮길 수 없다.
create function public.check_category_parent()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_parent public.categories;
begin
  if new.parent_id is null then
    return new;
  end if;

  select * into v_parent from public.categories where id = new.parent_id;
  if v_parent.id is null then
    raise exception '상위 분류가 없어요';
  end if;
  if v_parent.parent_id is not null then
    raise exception '소분류 아래에는 분류를 더 만들 수 없어요';
  end if;
  if v_parent.household_id <> new.household_id or v_parent.kind <> new.kind then
    raise exception '상위 분류와 같은 가계부·같은 종류여야 해요';
  end if;
  if exists (select 1 from public.categories c where c.parent_id = new.id) then
    raise exception '소분류가 있는 분류는 다른 분류 밑으로 옮길 수 없어요';
  end if;
  return new;
end;
$$;

create trigger categories_check_parent
  before insert or update of parent_id, kind, household_id on public.categories
  for each row execute function public.check_category_parent();

-- 기본 소분류 넣기: 그 가계부에 해당 대분류가 있을 때만, 이미 있는 이름은 건너뛴다.
-- 서버 안에서만 쓰는 함수라 앱에서는 호출할 수 없게 막는다.
create function public.seed_subcategories(p_household_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.categories (household_id, kind, name, sort_order, parent_id)
  select p.household_id, p.kind, d.name, d.sort_order, p.id
  from (values
    ('식비', '외식', 1), ('식비', '배달', 2), ('식비', '장보기', 3), ('식비', '카페·간식', 4),
    ('생활', '생필품', 1), ('생활', '통신비', 2), ('생활', '구독', 3),
    ('교통', '대중교통', 1), ('교통', '택시', 2), ('교통', '주유·주차', 3),
    ('주거', '월세·관리비', 1), ('주거', '공과금', 2),
    ('의료', '병원', 1), ('의료', '약국', 2),
    ('여가', '쇼핑', 1), ('여가', '문화·여행', 2), ('여가', '운동', 3)
  ) as d (parent_name, name, sort_order)
  join public.categories p
    on p.household_id = p_household_id
   and p.kind = 'expense'
   and p.parent_id is null
   and p.name = d.parent_name
  on conflict do nothing;
$$;
revoke execute on function public.seed_subcategories(uuid) from public, anon, authenticated;

-- 지금 있는 가계부들에 기본 소분류 넣기
select public.seed_subcategories(id) from public.households;

-- 가구 만들기: 기본 대분류 다음에 기본 소분류도 넣는다. (나머지는 0004 와 동일)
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

  return v_id;
end;
$$;
