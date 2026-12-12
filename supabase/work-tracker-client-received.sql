-- Migration 2026-12-13: for each client's Received amount, how often it comes in and the date it was received.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run twice.
-- Adds two columns to public.client_earnings (owner only, same rules as the amount).

alter table public.client_earnings add column if not exists schedule text;
alter table public.client_earnings add column if not exists received_on date;

alter table public.client_earnings drop constraint if exists client_earnings_schedule_check;
alter table public.client_earnings add constraint client_earnings_schedule_check
  check (schedule is null or schedule in ('weekly', 'monthly', 'once'));
