# The community

People ask about pet care and breeds, look for lost pets and show theirs off. A
post has a topic, text and up to 4 photos. Others comment, answer a comment and
like the post. It is one community in two places: puppyplace.ng/community.html
and the **Community** tab of the PuppyPlace Pets app (`apps/pets`). Both show the
same posts, with the same accounts, rules and approval.

Anyone can read. Writing needs the same sign in as buying and selling (a
WhatsApp number and a code), and one yes to the community rules. Only the first
name ever shows, never the number.

## Setup

Run `supabase/community.sql` once in Supabase → SQL Editor (after
`seller_accounts.sql`); already run on the live database. Safe to re-run. Until
then, or until the site has this version, the tab says "The community is opening
soon". There is nothing to set in Cloudflare.

## What shows at once, and what waits

A post or comment shows straight away, unless it:

- has a phone number, a link, an email address or payment words
- looks like an advert ("for sale", "we deliver", "DM me for price"): selling
  belongs on the **Sell** page (the app's Sell tab), where every listing is
  checked first
- may have rude or abusive words
- is somebody's **first post with photos**. Once you have approved one, their
  next photos show at once

Those wait in **Admin → Community**, and you get a WhatsApp message with a link
to it. The person sees "Waiting for approval" on it, and finds out in their
activity (the bell) when it is live.

## Reports, blocks and bans

- Anyone signed in can **report** a post or comment. You get a WhatsApp message
  at the first report. When **3 people** have reported it, it comes down until
  you have looked. *Keep it* closes the reports, and it can be reported again.
- Anyone signed in can **block** a person: neither sees the other's posts and
  comments any more. They undo it under Blocked people (on the website in My
  posts, in the app in Account).
- **Ban** (admin only) stops somebody posting and takes down everything they
  wrote. *Let them back* lets them post again; what was taken down stays down
  until you publish it.

Google Play and the App Store both ask for this in an app where people post:
rules to agree to, a way to report, a way to block, and somebody who acts on it.

## Admin → Community

**Needs you** lists what is waiting or reported; then Posts, Comments, Taken down
and Banned. Each item shows who wrote it (full name and number, tappable), with
**Publish**, **Keep it**, **Take down**, **Reply**, **Delete** and **Ban**. *New
post as PuppyPlace* writes one with photos, and what the team writes is marked
*Team*. The Dashboard's "Needs your attention" counts what needs you.

## Limits

5 posts an hour and 10 a day, 30 comments an hour and 100 a day, 20 reports a
day, and at most 3 posts (or comments) waiting at a time, for each person. Posts
are up to 3,000 characters, comments 1,000. The same text twice in a day is
refused. The numbers are at the top of the COMMUNITY section in `worker.js`, with
the topics.

## What it costs

- **Photos** are made small on the phone or computer before they are sent (1,280 px, about
  0.3 MB, no location inside), kept in the `hero-images` bucket under
  `community/`, and served from `/img/`, so Supabase sends each one once a month
  per Cloudflare location. The free plan keeps 1 GB: about 3,000 photos, shared
  with the listings' photos.
- **Reading while signed out** comes from Cloudflare's cache for 30 seconds.
- Deleting a post deletes its photos. A copy can stay in Cloudflare's cache for
  up to 30 days for somebody who has the photo's exact link.

## Routes

`Authorization: Bearer u1.…` (the app) or the `pp_s` cookie says who is asking.
Changes are `POST` with JSON. An error is `{ error }`, in words for the person;
`login: true` means sign in first, `rules: true` means agree to the rules first
(send it again with `agreed: true`), `banned: true` that they can no longer post.

| Route | What it does |
|---|---|
| `GET /api/community/posts?topic=&before=&mine=1` | `{ ready, topics, posts, next }`, newest first, 20 at a time. `next` goes in `before`. `mine=1`: my own, with the ones waiting or taken down. `ready: false` until the SQL has been run |
| `GET /api/community/post?id=` | `{ topics, post, comments }`; 404 when it is gone, or by somebody blocked |
| `POST /api/community/post` | `{ topic, body, photos: [data URIs], agreed?, name? }` → `{ held, why, post }` |
| `POST /api/community/comment` | `{ post_id, parent_id?, body, agreed?, name? }` → `{ held, why, comment }` |
| `POST /api/community/like` | `{ post_id, like }` → `{ liked, likes }` |
| `POST /api/community/report` | `{ post_id }` or `{ comment_id }`, and `reason` |
| `POST /api/community/block` | `{ post_id }` or `{ comment_id }`: blocks whoever wrote it → `{ name }` |
| `GET /api/community/blocks`, `POST /api/community/unblock` | `{ blocks: [{ id, name, at }] }`; `{ id }` |
| `POST /api/community/delete` | `{ post_id }` or `{ comment_id }`: one's own, with the comments or answers under it |
| `GET /api/community/unread` | `{ count }`, for the badge on the tab |
| `GET /api/community/activity` | `{ notices }`: comments on my posts, replies to me, and what was approved. Marks them seen |
| `POST /api/admin/community` | `{ token, action }`: `list`, `set` (`status`: `published` or `hidden`), `delete`, `post`, `reply`, `ban`, `unban` |

A post is `{ id, name, team, tint, topic, body, photos, likes, comments, liked, mine, status, at }`.
`status` is `published`, `held` (waiting) or `hidden` (taken down); only the
person who wrote it, and the admin, get the last two.
