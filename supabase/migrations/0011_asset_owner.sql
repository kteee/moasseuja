-- 자산 소유: 비어 있으면 공통, 아니면 그 구성원 개인 것.
alter table public.assets
  add column owner_id uuid references auth.users (id) on delete set null;

-- 개인 자산의 주인은 그 가계부 구성원이어야 한다.
create function public.check_asset_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.owner_id is not null and not exists (
    select 1 from public.household_members m
    where m.household_id = new.household_id and m.user_id = new.owner_id
  ) then
    raise exception '이 가계부 구성원만 자산 주인이 될 수 있어요';
  end if;
  return new;
end;
$$;

create trigger assets_check_owner
  before insert or update of owner_id on public.assets
  for each row execute function public.check_asset_owner();
