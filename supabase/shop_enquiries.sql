-- What people write to PuppyPlace: "Find a product" on the home page and the
-- form on the Contact page (pp-enquiry.js → POST /api/enquiries in worker.js).
-- Read in Admin → Messages → To PuppyPlace. Safe to run again.

create table if not exists public.shop_enquiries (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('product', 'contact')),
  name       text not null,
  email      text,
  phone      text,
  subject    text,            -- Contact page: the topic they chose
  order_ref  text,            -- Contact page: the order it is about, if they gave one
  message    text not null,   -- what they wrote, or the product they want
  status     text not null default 'new' check (status in ('new', 'answered')),
  created_at timestamptz not null default now()
);
create index if not exists shop_enquiries_created on public.shop_enquiries (created_at desc);

-- Names, numbers and email addresses: only the site's server may read or write them.
alter table public.shop_enquiries enable row level security;
revoke all on public.shop_enquiries from anon, authenticated;
grant select, insert, update, delete on public.shop_enquiries to service_role;
