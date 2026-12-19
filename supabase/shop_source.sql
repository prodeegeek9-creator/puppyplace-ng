-- Shop products copied from a supplier site (Dec 2026: Petrite, petrite.ng).
-- source_ref ties a shop row to the supplier product it was made from
-- ("petrite:<Shopify product id>"). Rows added by hand in the admin leave it
-- empty and are never touched by the sync.
alter table public.shop_products add column if not exists source_ref text;
create unique index if not exists shop_products_source_ref_key on public.shop_products (source_ref);

-- Called once a week by worker.js (shop-petrite.js → syncPetrite) with every
-- supplier product as a row. New products are added whole; known ones only
-- get price, sizes and on-sale status updated, so admin edits to names, photos
-- and descriptions stay. Supplier products that are gone are hidden.
create or replace function public.sync_shop_source(p_source text, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  old record;
  v_slug text;
  n int;
  added int := 0;
  updated int := 0;
  repriced int := 0;
  hidden int := 0;
  refs text[] := '{}';
begin
  for r in select * from jsonb_array_elements(p_rows) loop
    refs := refs || (r->>'source_ref');
    select id, price, active, var_groups into old from shop_products where source_ref = r->>'source_ref';
    if found then
      if old.price is distinct from (r->>'price')::int
         or old.active is distinct from (r->>'active')::boolean
         or old.var_groups is distinct from (r->'var_groups') then
        update shop_products set
          price = (r->>'price')::int,
          original_price = nullif(r->>'original_price', '')::int,
          variants = r->'variants',
          var_groups = r->'var_groups',
          active = (r->>'active')::boolean
        where id = old.id;
        updated := updated + 1;
        if old.price is distinct from (r->>'price')::int then repriced := repriced + 1; end if;
      end if;
    else
      v_slug := r->>'slug';
      n := 2;
      while exists (select 1 from shop_products where slug = v_slug) loop
        v_slug := (r->>'slug') || '-' || n;
        n := n + 1;
      end loop;
      insert into shop_products (source_ref, name, slug, brand, emoji, category, pet_type, price, original_price, variants, var_groups, active, image_url, description)
      values (r->>'source_ref', r->>'name', v_slug, r->>'brand', r->>'emoji', r->>'category', r->>'pet_type',
              (r->>'price')::int, nullif(r->>'original_price', '')::int, r->'variants', r->'var_groups',
              (r->>'active')::boolean, r->>'image_url', r->>'description');
      added := added + 1;
    end if;
  end loop;
  update shop_products set active = false
  where source_ref like p_source || ':%' and active and not (source_ref = any(refs));
  get diagnostics hidden = row_count;
  return jsonb_build_object('source', p_source, 'rows', jsonb_array_length(p_rows), 'added', added, 'updated', updated, 'repriced', repriced, 'hidden', hidden);
end;
$$;

revoke all on function public.sync_shop_source(text, jsonb) from public, anon, authenticated;
grant execute on function public.sync_shop_source(text, jsonb) to service_role;
