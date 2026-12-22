-- 0017: 예산. 가계부 전체 월 예산 + 지출 대분류별 월 예산.
-- 한 번 정하면 다음 달에도 그대로 이어진다: 어떤 달의 예산은 "그 달 이전(포함)에 정한 것 중 가장 최근 것".
-- 금액 0 은 "그 달부터 예산 없음".

create table public.budgets (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households (id) on delete cascade,
  -- null 이면 가계부 전체 예산, 아니면 지출 대분류 예산
  category_id    uuid references public.categories (id) on delete cascade,
  -- 이 예산이 시작되는 달 (그 달 1일)
  effective_from date not null check (extract(day from effective_from) = 1),
  amount         bigint not null check (amount >= 0),
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  unique nulls not distinct (household_id, category_id, effective_from)
);
create index budgets_household_idx on public.budgets (household_id);

alter table public.budgets enable row level security;
create policy "가구원만 예산 사용" on public.budgets
  for all to authenticated using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create trigger budgets_notify_change
  after insert or update or delete on public.budgets
  for each row execute function public.notify_household_change();

-- 예산 정하기: 그 달부터 적용 (같은 달에 이미 정한 게 있으면 바꾼다)
create or replace function public.set_budget(
  p_household_id uuid,
  p_category_id uuid,
  p_month date,
  p_amount bigint
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_month)::date;
begin
  delete from public.budgets
  where household_id = p_household_id
    and category_id is not distinct from p_category_id
    and effective_from = v_from;
  insert into public.budgets (household_id, category_id, effective_from, amount)
  values (p_household_id, p_category_id, v_from, greatest(p_amount, 0));
end;
$$;

grant execute on function public.set_budget(uuid, uuid, date, bigint) to authenticated;
