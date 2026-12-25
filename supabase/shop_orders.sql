-- The shop's checkout (pp-order.js → POST /api/orders in worker.js).
-- Safe to run again.

-- The customer's delivery notes ("Call when you reach the gate"). The checkout
-- always asked for them, but there was nowhere to put them, so every order was
-- refused. Added to the live database on 25 December 2026.
alter table public.orders add column if not exists notes text;

-- Orders are written by the server only. A signed-in visitor could write one
-- directly, with any price and marked as paid. Run this once the new checkout
-- is live. Customers can still read their own orders (account.html).
drop policy if exists "Users can insert own orders" on public.orders;
