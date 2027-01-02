-- When a listing's own details last changed, for the sitemap's lastmod
-- (worker.js → sitemapRows, petChanged). Run once in Supabase → SQL Editor.
-- The site works without it: the sitemap then uses the date a listing was
-- posted or marked sold.
-- The weekly "still available?" mark, the double-photo flag and featuring do
-- not count as changes, so they do not touch the date.
alter table public.pets add column if not exists updated_at timestamptz;
update public.pets set updated_at = coalesce(sold_at, created_at) where updated_at is null;
alter table public.pets alter column updated_at set default now();

create or replace function public.pets_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - array['updated_at','availability_week','availability_asked_at','photo_dupes','featured_until'])
     is distinct from
     (to_jsonb(old) - array['updated_at','availability_week','availability_asked_at','photo_dupes','featured_until']) then
    new.updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists pets_touch on public.pets;
create trigger pets_touch before update on public.pets
  for each row execute function public.pets_touch();
