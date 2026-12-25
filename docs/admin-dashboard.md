# Admin dashboard

Admin → **Dashboard**, **Orders** and **Pets** read their numbers from the Worker, which holds the database key. Nothing here is readable without the admin sign-in.

## Setup (once)

Run `supabase/admin_dashboard.sql` in Supabase → SQL Editor. It is safe to re-run. It creates:

- `shop_events`: one row each time a visitor adds to the wishlist or cart, starts checkout, or taps a WhatsApp button on a pet page. No cookies; `visitor_hash` is the same daily anonymous hash `page_views` uses.
- `admin_overview(days)`: one function that adds up traffic, pets, orders, events and the catalogue for the last 7 to 90 days and the same number of days before (for the up and down arrows). Days are Lagos days. A part whose table is missing comes back empty with the reason, and the rest still shows.

Until it is run the dashboard says so and the rest of the admin works as before. Wishlist and cart numbers only count from the day the SQL is run (and this version is live); older ones were never recorded because wishlists and carts live in the visitor's browser.

## How the page is laid out

One list in `admin.html` (`MENU`) makes the menu on a computer, the bottom bar and the **More** sheet on a phone, and the tabs inside a page:

| Menu | Pages | On a phone |
|---|---|---|
| Dashboard | Dashboard | bottom bar |
| Pets | Listings, Edit requests, Breed guides | bottom bar |
| Messages | Buyers and sellers, To PuppyPlace | bottom bar |
| Orders | Orders | bottom bar |
| Community, Products, Blog (Posts, Comments), Homepage (Hero images, Cards), Settings | | More |

- Every page has its own address, which the WhatsApp alerts use: `/admin.html#pets`, `#edits`, `#guides`, `#messages`, `#enquiries`, `#orders`, `#community`, `#products`, `#blog`, `#comments`, `#hero`, `#homepage`, `#settings`. The old `#stats` opens the dashboard with today's visits, and `#leads` opens Messages (`OLD_PAGES`).
- An orange number is something to do, never a total. `need(page, n)` sets it, and `need(page, null)` says a page could not be looked at, so the dashboard never says "nothing is waiting" when it does not know.
- From 901 px a list is a table. Below that every row is a card with its buttons in words (`.rt`). From 901 to 1179 px the menu is a slim one.
- Products are fetched the first time a page needs them (`haveProducts()`), not at sign-in.

## What it shows

- **Dashboard**: first what needs you (pets and edit requests to approve, conversations, customers waiting for an answer, community posts and blog comments to look at, orders not paid yet, orders to send out, breed guides to read), then six numbers against the days before (visits, WhatsApp clicks, new listings, live pets, orders, revenue; unpaid and cancelled orders not counted), then four parts that fold: **Visitors** (visits by day, countries, top pages, where they come from), **Pets** (new listings by day, by type, most viewed, most active sellers), **Shop** (revenue by day, from visit to order, best sellers, most wishlisted and carted) and **Content**. On a phone only Visitors starts open; each browser remembers what you fold. A bar shows its number on hover, with a tap or with the arrow keys, and *See the numbers* has them in a table.
- **One day** (the 📅 button, or a click on a day in the chart): everybody who visited on one day, midnight to midnight in Lagos: visitors, page views, by hour, by page with the time spent, by source and by country. This was the Stats page.
- **Orders**: every order with search (name, email, phone, reference, item), status, date range, sorting, a detail view (payment, items with their size or colour, address, notes, WhatsApp, call and email buttons), a status change (not paid yet, processing, shipped, delivered, cancelled) and CSV export. *Check payment* and *Check price* in the list say what to look at before sending anything. How an order gets here: [shop-orders.md](shop-orders.md).
- **Pets**: search, status (including "Sold" and "Needs a fix"), a 🏷️ button to mark a pet sold (stamped SOLD, removed after 30 days) or available again, ⭐ to feature it, type and listing filters, sorting (including most viewed), views and WhatsApp clicks over 30 days, when each was uploaded, a detail view with every photo, who sent it and what is missing or looks wrong, approve or hide, and CSV export. "Looks wrong" catches answers that went into the wrong box on WhatsApp: a price under ₦1,000 (usually ₦70 meant as ₦70,000), a breed that reads like a message, an age that is a question, and a seller name that is the pet's name or a stray word ("Done", "Or", "Zoe is her name"). Below the list: whether approved pets are posted to Facebook and Instagram.

- **Messages → Buyers and sellers**: one list of every buyer who wrote to a seller or tapped **Contact on WhatsApp** (last 7, 30 or 90 days, or 12 months; the latest 500 taps): who (name and number, tappable), which pet, what they did, when, and **where they came from**: the site or post the visit began from (Instagram, Facebook, Google, TikTok…, or Direct), the first page they landed on and the page just before the pet's page. *Read* opens the conversation. Conversations that were reported or talk about payment come first and make the orange number, until you open them (remembered in this browser). This was Messages and Leads.

  Where-from is remembered by `/pp-pixel.js` on every page (`pp_entry` in the browser's session storage) and sent by `pp-contact.js` with the tap (`/api/contact?…&fu=&er=&ep=&pg=`, and `src` on `/api/dm/send`). The Worker keeps our own pages' path and `?query` (the `utm_` tags say which post or ad) and another site's address without its query. **Run `supabase/lead_sources.sql` once** in Supabase → SQL Editor to add the four columns to `pet_leads`; until then taps are still saved and listed, without where-from (Messages says so).

- **Messages → To PuppyPlace**: what people wrote on the Contact page, and the products they asked for with *Find a product* on the home page. **To answer**, Answered or All, with WhatsApp (your reply already begun), email and call buttons, **Mark answered** and Delete. You also get each one on WhatsApp. How it works: `docs/messages.md`.

- **Blog → Comments**: readers can comment under every blog post once they sign in with their WhatsApp number and code (only their first name shows, never the number; 5 comments an hour, 20 a day). A comment shows at once, unless it has a link, an email address, a phone number or payment words: that one waits, and you get a WhatsApp message. The page lists Waiting, Showing, Hidden or All, with who wrote it (number tappable), the post, and **Publish / Hide / Reply / Delete**. A reply is marked "PuppyPlace team" and shows under the comment. **Run `supabase/blog_comments.sql` once** (already run on the live database); until then the comment box stays hidden.

- **Community**: what people post and comment on puppyplace.ng/community.html and in the PuppyPlace Pets app. **Needs you** (waiting or reported), Posts, Comments, Taken down and Banned, with who wrote it (number tappable), its photos and why it waits or was reported, and **Publish / Keep it / Take down / Reply / Delete / Ban**. *New post* writes one as PuppyPlace. **Run `supabase/community.sql` once** (already run on the live database); until then the app says the community is opening soon. How it works: [community.md](community.md).

- **Homepage**: the pictures behind the big cards of the home page and the shop (*Hero images*, saved one by one) and behind the trust strip and the category cards (*Cards*). Saving *Cards* changes only those two parts of `homepage_settings`; whatever else is stored there stays.

## API (admin token, from the sign-in)

| Route | Body | Returns |
|---|---|---|
| `POST /api/admin/overview` | `{ token, days }` | `{ ok, overview }`; 503 with `setup: true` when the SQL has not been run |
| `POST /api/admin/orders` | `{ token, action: 'list' }` | `{ ok, orders }`, newest 500 |
| `POST /api/admin/orders` | `{ token, action: 'status', id, status }` | `{ ok }` |
| `GET /api/stats?token=&date=YYYY-MM-DD` | none | One Lagos day: `{ total, visitors, hours, pages, referrers, countries }` |
| `POST /api/admin/leads` | `{ token, days }`, up to 365 | `{ ok, days, sources, leads }`, newest 500: `{ id, kind: 'whatsapp'\|'message', at, buyer: { name, phone }, pet: { slug, breed, type }, from_url, entry_ref, entry_page, page, thread_id }`; `sources` is false until `lead_sources.sql` has been run |
| `POST /api/admin/enquiries` | `{ token, action: 'list' }` | `{ ok, enquiries }`, newest 500 |
| `POST /api/admin/enquiries` | `{ token, action: 'status', id, status: 'new' \| 'answered' }` / `'delete', id` | `{ ok }` |
| `POST /api/track-event` | `{ event, id?, name?, price?, path? }` | 204 always; `event` is `wishlist_add`, `cart_add`, `checkout_start` or `whatsapp_click`; bots and other origins are ignored; data centre and VPN networks are counted here (a button tap is a person), though their page views are not |
| `GET /api/blog-comments?slug=` | none | `{ ok, ready, comments }`, published only, oldest first; no phone numbers |
| `POST /api/blog-comments` | `{ slug, body }` (reader sign-in cookie) | `{ ok, held, comment? }`; 401 `{ login: true }` when not signed in; 409 duplicate; 429 over the limit |
| `POST /api/admin/comments` | `{ token, action: 'list' }` | `{ ok, comments }` with `phone` and `held_reason`; 503 `setup: true` before the SQL |
| `POST /api/admin/comments` | `{ token, action: 'set', id, status }` / `'delete', id` / `'reply', parent_id, body` | `{ ok }` |
| `POST /api/admin/community` | `{ token, action: 'list' }` | `{ ok, topics, posts, comments, banned }`, with `phone`, `held_reason` and `report_reasons`; 503 `setup: true` before the SQL |
| `POST /api/admin/community` | `{ token, action: 'set', post_id \| comment_id, status }` / `'delete', …` / `'post', topic, body, photos` / `'reply', post_id, parent_id?, body` / `'ban' \| 'unban', account_id` | `{ ok }` |
