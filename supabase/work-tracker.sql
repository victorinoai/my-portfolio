-- VICTO /work tracker: employees, clients, deadlines.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Access model:
--   admin    = sees and edits everything (Reb)
--   employee = sees their own jobs and the clients on them, can change status/notes of their own jobs
--   pending  = anyone who signed up through victohq.com/work; sees nothing until an admin approves them
--   nobody else (no profile, inactive, or signed out) sees anything.

create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text not null default '',
  title      text not null default '',
  role       text not null default 'employee' check (role in ('admin', 'employee')),
  active     boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.clients (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 200),
  lead_id    uuid references public.profiles(id) on delete set null,
  notes      text not null default '' check (length(notes) <= 4000),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.jobs (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 1 and 300),
  client_id   uuid references public.clients(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date    date,
  status      text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'delivered')),
  notes       text not null default '' check (length(notes) <= 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Helpers (security definer so policies can read profiles without recursion)
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin');
$$;

-- New user -> pending profile (employee, no access until an admin approves)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, active)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), false)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Employees may only change status and notes on their own jobs
create or replace function public.jobs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s text := new.status;
  n text := new.notes;
begin
  if not public.is_admin() then
    new := old;
    new.status := s;
    new.notes := n;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists jobs_guard on public.jobs;
create trigger jobs_guard before update on public.jobs
  for each row execute function public.jobs_guard();

-- Row level security
alter table public.profiles enable row level security;
alter table public.clients  enable row level security;
alter table public.jobs     enable row level security;

revoke all on public.profiles, public.clients, public.jobs from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.clients, public.jobs to authenticated;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (public.is_admin() or id = auth.uid());
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists jobs_read on public.jobs;
create policy jobs_read on public.jobs for select to authenticated
  using (public.is_admin() or (public.is_member() and assignee_id = auth.uid()));
drop policy if exists jobs_insert on public.jobs;
create policy jobs_insert on public.jobs for insert to authenticated
  with check (public.is_admin());
drop policy if exists jobs_update on public.jobs;
create policy jobs_update on public.jobs for update to authenticated
  using (public.is_admin() or (public.is_member() and assignee_id = auth.uid()))
  with check (public.is_admin() or (public.is_member() and assignee_id = auth.uid()));
drop policy if exists jobs_delete on public.jobs;
create policy jobs_delete on public.jobs for delete to authenticated
  using (public.is_admin());

drop policy if exists clients_read on public.clients;
create policy clients_read on public.clients for select to authenticated
  using (
    public.is_admin()
    or (public.is_member() and (
      lead_id = auth.uid()
      or exists (select 1 from public.jobs j where j.client_id = clients.id and j.assignee_id = auth.uid())
    ))
  );
drop policy if exists clients_admin_write on public.clients;
create policy clients_admin_write on public.clients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- AFTER you have signed in once yourself, make yourself an approved admin (replace the email):
-- update public.profiles set role = 'admin', active = true where email = 'you@example.com';
