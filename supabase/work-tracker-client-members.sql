-- Migration 2026-12-12: assign clients to specific team members on /work.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Only admins can add or remove assignments. An assigned person can see that client
-- (on top of the old rules: the client's lead, or a job of theirs for that client).

create table if not exists public.client_members (
  client_id  uuid not null references public.clients(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, user_id)
);
create index if not exists client_members_user on public.client_members (user_id);

alter table public.client_members enable row level security;
revoke all on public.client_members from anon;
grant select, insert, update, delete on public.client_members to authenticated;

-- Admins see every assignment; a team member sees only their own.
drop policy if exists client_members_read on public.client_members;
create policy client_members_read on public.client_members for select to authenticated
  using (public.is_admin() or (public.is_member() and user_id = auth.uid()));
drop policy if exists client_members_admin_write on public.client_members;
create policy client_members_admin_write on public.client_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Clients: assigned people can now read the client too.
drop policy if exists clients_read on public.clients;
create policy clients_read on public.clients for select to authenticated
  using (
    public.is_admin()
    or (public.is_member() and (
      lead_id = auth.uid()
      or exists (select 1 from public.jobs j where j.client_id = clients.id and j.assignee_id = auth.uid())
      or exists (select 1 from public.client_members m where m.client_id = clients.id and m.user_id = auth.uid())
    ))
  );
