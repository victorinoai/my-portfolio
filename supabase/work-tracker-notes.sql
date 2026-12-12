-- Migration 2026-12-12: Sticky Notes for /work.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Each note belongs to one person. Only that person can see, add, change or delete it (admins included: notes are private).

create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body       text not null default '' check (length(body) <= 4000),
  color      text not null default 'yellow' check (color in ('yellow', 'pink', 'green', 'blue', 'purple', 'orange')),
  x          real not null default 0 check (x between 0 and 1),
  y          real not null default 0 check (y between 0 and 1),
  z          integer not null default 0,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists notes_user on public.notes (user_id);

alter table public.notes enable row level security;
revoke all on public.notes from anon;
grant select, insert, update, delete on public.notes to authenticated;

drop policy if exists notes_own on public.notes;
create policy notes_own on public.notes for all to authenticated
  using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid() and public.is_member());

-- Keep updated_at current and stop a note from being moved to someone else.
create or replace function public.notes_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.user_id := old.user_id; end if;
  return new;
end $$;
drop trigger if exists notes_touch on public.notes;
create trigger notes_touch before insert or update on public.notes for each row execute function public.notes_touch();
