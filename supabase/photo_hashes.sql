-- Double listings: every pet photo gets a fingerprint (a 64-bit perceptual
-- hash, written as 16 hex characters) that stays the same when a photo is
-- resized or recompressed, as WhatsApp does. worker.js compares each new
-- listing's photos with every other listing's, and a listing with a photo
-- already used on another one gets photo_dupes, shown in Admin → Pets; the
-- owner is told on WhatsApp when it is waiting for approval. Run once in
-- Supabase → SQL Editor. Safe to re-run.

create table if not exists public.pet_photo_hashes (
  url text primary key,
  pet_id text not null,
  hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists pet_photo_hashes_pet_idx on public.pet_photo_hashes (pet_id);

-- Only the worker (service key) reads and writes it.
alter table public.pet_photo_hashes enable row level security;

-- [{ url, pet_id, slug, breed }]: the other listings a pet's photos were seen on.
alter table public.pets add column if not exists photo_dupes jsonb;
