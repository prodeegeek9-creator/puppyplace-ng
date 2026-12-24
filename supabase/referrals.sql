-- Referrals: every account gets a link (puppyplace.ng/?ref=CODE). People who
-- open it and then sign up (log in with a WhatsApp code, or list a pet through
-- the WhatsApp assistant from the Sell page) are counted for that account.
-- Every REFERRAL_GOAL sign-ups (worker.js) earn a free featured week, used from
-- My listings on whichever listing the seller chooses.
-- Run once in Supabase → SQL Editor. Safe to re-run.

alter table public.pp_accounts add column if not exists referral_code text unique;
alter table public.pp_accounts add column if not exists referred_by uuid references public.pp_accounts(id) on delete set null;
alter table public.pp_accounts add column if not exists referred_at timestamptz;
-- Free featured weeks not used yet, and how many have been earned in all.
alter table public.pp_accounts add column if not exists feature_credits integer not null default 0;
alter table public.pp_accounts add column if not exists referral_weeks_earned integer not null default 0;

create index if not exists pp_accounts_referred_by_idx on public.pp_accounts (referred_by) where referred_by is not null;
