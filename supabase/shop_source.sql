-- Shop products copied from a supplier site (Dec 2026: The Dog Food Shop).
-- source_ref ties a shop row to the supplier product it was made from
-- ("tdfs:<TDFS product id>"), so scripts/tdfs-sync.mjs can update its price
-- every week. Rows added by hand in the admin leave it empty.
alter table public.shop_products add column if not exists source_ref text;
create unique index if not exists shop_products_source_ref_key on public.shop_products (source_ref);
