-- Still available? Each live listing's seller is asked on WhatsApp one week
-- after it was posted, then two weeks, three weeks and so on (worker.js →
-- STILL AVAILABLE). availability_week is the last week asked about.
--
-- Featured listings: featured_until set in Admin → Pets (⭐). Until then the
-- pet is shown first, with a Featured badge, on the pet pages and the home page.
--
-- Run once in Supabase → SQL Editor. Safe to re-run.

alter table public.pets add column if not exists availability_week integer;
alter table public.pets add column if not exists featured_until timestamptz;
