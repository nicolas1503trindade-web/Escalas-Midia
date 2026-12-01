-- Escalas Mídia: schema inicial para Supabase
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'member' check (role in ('admin','member')),
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  service_date date not null,
  time text not null,
  type text not null default 'Culto regular',
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  role text not null check (role in ('PC','Notebook','Câmera')),
  member_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(service_id, role),
  unique(service_id, member_id)
);

create table if not exists public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  requester_id uuid not null references public.profiles(id),
  suggested_member_id uuid references public.profiles(id),
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name','Novo membro'), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.assignments enable row level security;
alter table public.swap_requests enable row level security;

drop policy if exists "profiles visible to authenticated" on public.profiles;
create policy "profiles visible to authenticated" on public.profiles
for select to authenticated using (true);
drop policy if exists "services visible to authenticated" on public.services;
create policy "services visible to authenticated" on public.services
for select to authenticated using (true);
drop policy if exists "admins manage services" on public.services;
create policy "admins manage services" on public.services
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "assignments visible to authenticated" on public.assignments;
create policy "assignments visible to authenticated" on public.assignments
for select to authenticated using (true);
drop policy if exists "admins manage assignments" on public.assignments;
create policy "admins manage assignments" on public.assignments
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "members see own requests and admins see all" on public.swap_requests;
create policy "members see own requests and admins see all" on public.swap_requests
for select to authenticated using (requester_id = auth.uid() or public.is_admin());
drop policy if exists "members create own requests" on public.swap_requests;
create policy "members create own requests" on public.swap_requests
for insert to authenticated with check (requester_id = auth.uid());
drop policy if exists "admins review requests" on public.swap_requests;
create policy "admins review requests" on public.swap_requests
for update to authenticated using (public.is_admin()) with check (public.is_admin());


-- Permissões SQL para usuários autenticados.
-- As políticas RLS acima continuam controlando quais linhas cada usuário pode acessar.
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.services to authenticated;
grant select, insert, update, delete on public.assignments to authenticated;
grant select, insert, update, delete on public.swap_requests to authenticated;
grant execute on function public.is_admin() to authenticated;

do $
begin
  alter publication supabase_realtime add table public.services;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.assignments;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.swap_requests;
exception when duplicate_object then null;
end $$;
