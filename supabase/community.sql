-- The community (/community.html and the PuppyPlace Pets app): threads with photos, comments,
-- likes, reports and blocks (worker.js → COMMUNITY, docs/community.md). People
-- sign in with the same WhatsApp login as buyers and sellers. Run once in
-- Supabase → SQL Editor, after seller_accounts.sql. Safe to re-run.
--
-- A post or comment shows at once unless it has a link, an email address, a
-- phone number, payment words, an advert or abuse, or is somebody's first photo:
-- those are 'held' until Admin → Community publishes them. 'hidden' is one the
-- admin took down. The public sees only 'published', and only the first name
-- (author_name), never the number. A row from the PuppyPlace team has
-- is_team = true and no account_id.
--
-- For the Worker only (service key): row level security is on with no policies.

-- Who may post: a row is made when somebody agrees to the community rules.
-- banned_at is set when the admin stops them posting.
create table if not exists public.community_members (
  account_id uuid primary key references public.pp_accounts(id) on delete cascade,
  agreed_at timestamptz not null default now(),
  banned_at timestamptz
);

-- A thread. photos are paths in the hero-images bucket (community/…), served
-- from /img/. likes, comments and reports are kept up to date by the triggers
-- below, so a page of threads is one read.
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.pp_accounts(id) on delete cascade,
  author_name text not null default 'A member',
  is_team boolean not null default false,
  topic text not null check (char_length(topic) between 1 and 20),  -- the list is in worker.js
  body text not null check (char_length(body) between 1 and 3000),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
  status text not null default 'published' check (status in ('published', 'held', 'hidden')),
  held_reason text,
  likes int not null default 0,
  comments int not null default 0,   -- the ones people can see
  reports int not null default 0,    -- not dealt with yet
  shown_at timestamptz,              -- first time it was published: the order of the feed
  created_at timestamptz not null default now()
);
create index if not exists community_posts_feed_idx on public.community_posts (shown_at desc) where status = 'published';
create index if not exists community_posts_topic_idx on public.community_posts (topic, shown_at desc) where status = 'published';
create index if not exists community_posts_account_idx on public.community_posts (account_id, created_at desc);
create index if not exists community_posts_status_idx on public.community_posts (status, created_at desc);

-- parent_id is the comment being answered. Replies to a comment nobody can see
-- are not shown either.
create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  parent_id uuid references public.community_comments(id) on delete cascade,
  account_id uuid references public.pp_accounts(id) on delete cascade,
  author_name text not null default 'A member',
  is_team boolean not null default false,
  body text not null check (char_length(body) between 1 and 1000),
  status text not null default 'published' check (status in ('published', 'held', 'hidden')),
  held_reason text,
  reports int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists community_comments_post_idx on public.community_comments (post_id, created_at);
create index if not exists community_comments_parent_idx on public.community_comments (parent_id);
create index if not exists community_comments_account_idx on public.community_comments (account_id, created_at desc);
create index if not exists community_comments_status_idx on public.community_comments (status, created_at desc);

create table if not exists public.community_likes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  account_id uuid not null references public.pp_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, account_id)
);
create index if not exists community_likes_account_idx on public.community_likes (account_id);

-- One report per person per post or comment. closed_at: the admin dealt with it.
create table if not exists public.community_reports (
  id bigint generated always as identity primary key,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  account_id uuid references public.pp_accounts(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 300),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id) = 1),
  unique (post_id, account_id),
  unique (comment_id, account_id)
);
create index if not exists community_reports_account_idx on public.community_reports (account_id, created_at desc);

-- account_id no longer wants to see blocked_id. It works both ways: neither
-- sees or can answer the other.
create table if not exists public.community_blocks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.pp_accounts(id) on delete cascade,
  blocked_id uuid not null references public.pp_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (account_id, blocked_id),
  check (account_id <> blocked_id)
);
create index if not exists community_blocks_blocked_idx on public.community_blocks (blocked_id);

-- What the Activity list and its badge show: somebody commented on your
-- thread, answered your comment, or what you wrote was approved.
create table if not exists public.community_notices (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.pp_accounts(id) on delete cascade,
  kind text not null check (kind in ('comment', 'reply', 'live')),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique nulls not distinct (account_id, kind, post_id, comment_id)
);
create index if not exists community_notices_account_idx on public.community_notices (account_id, created_at desc);
create index if not exists community_notices_post_idx on public.community_notices (post_id);
create index if not exists community_notices_comment_idx on public.community_notices (comment_id);

-- ── Kept up to date by the database ──

-- A thread's place in the feed is when it was first shown, so one that waited
-- for approval starts at the top; its author is told it is up.
create or replace function public.community_post_shown() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'published' and new.shown_at is null then
    new.shown_at := now();
    if tg_op = 'UPDATE' and new.account_id is not null then
      insert into community_notices (account_id, kind, post_id) values (new.account_id, 'live', new.id)
      on conflict do nothing;
    end if;
  end if;
  return new;
end $$;
create or replace trigger community_post_shown before insert or update of status on public.community_posts
  for each row execute function public.community_post_shown();

create or replace function public.community_like_changed() returns trigger
language plpgsql set search_path = public as $$
begin
  update community_posts p
     set likes = (select count(*) from community_likes l where l.post_id = p.id)
   where p.id = coalesce(new.post_id, old.post_id);
  return null;
end $$;
create or replace trigger community_like_changed after insert or delete on public.community_likes
  for each row execute function public.community_like_changed();

create or replace function public.community_comment_changed() returns trigger
language plpgsql set search_path = public as $$
declare
  the_post uuid := coalesce(new.post_id, old.post_id);
  post_author uuid;
  answered uuid;
begin
  -- The comments people can see: published, under comments that are too.
  update community_posts p
     set comments = (
       with recursive shown as (
         select c.id from community_comments c
          where c.post_id = the_post and c.parent_id is null and c.status = 'published'
         union all
         select c.id from community_comments c join shown s on c.parent_id = s.id
          where c.status = 'published'
       ) select count(*) from shown)
   where p.id = the_post
   returning p.account_id into post_author;

  if tg_op = 'DELETE' then return null; end if;
  if new.status <> 'published' then
    delete from community_notices where comment_id = new.id;
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' then return null; end if;

  -- Newly shown: tell whoever it answers and whoever started the thread, once
  -- each, unless one of the two has blocked the other.
  select c.account_id into answered from community_comments c where c.id = new.parent_id;
  insert into community_notices (account_id, kind, post_id, comment_id)
  select w.who, w.kind, new.post_id, new.id
    from (values (answered, 'reply'), (post_author, 'comment')) as w (who, kind)
   where w.who is not null
     and w.who is distinct from new.account_id
     and (w.kind = 'reply' or w.who is distinct from answered)
     and not exists (
       select 1 from community_blocks b
        where (b.account_id = w.who and b.blocked_id = new.account_id)
           or (b.account_id = new.account_id and b.blocked_id = w.who))
  on conflict do nothing;

  -- It waited for approval: tell the person who wrote it.
  if tg_op = 'UPDATE' and old.status = 'held' and new.account_id is not null then
    insert into community_notices (account_id, kind, post_id, comment_id)
    values (new.account_id, 'live', new.post_id, new.id)
    on conflict do nothing;
  end if;
  return null;
end $$;
create or replace trigger community_comment_changed after insert or delete or update of status on public.community_comments
  for each row execute function public.community_comment_changed();

create or replace function public.community_report_changed() returns trigger
language plpgsql set search_path = public as $$
begin
  update community_posts p
     set reports = (select count(*) from community_reports r where r.post_id = p.id and r.closed_at is null)
   where p.id = coalesce(new.post_id, old.post_id);
  update community_comments c
     set reports = (select count(*) from community_reports r where r.comment_id = c.id and r.closed_at is null)
   where c.id = coalesce(new.comment_id, old.comment_id);
  return null;
end $$;
create or replace trigger community_report_changed after insert or delete or update of closed_at on public.community_reports
  for each row execute function public.community_report_changed();

-- Blocking somebody also takes them out of both people's Activity.
create or replace function public.community_block_made() returns trigger
language plpgsql set search_path = public as $$
begin
  delete from community_notices n using community_comments c
   where c.id = n.comment_id
     and ((n.account_id = new.account_id and c.account_id = new.blocked_id)
       or (n.account_id = new.blocked_id and c.account_id = new.account_id));
  return null;
end $$;
create or replace trigger community_block_made after insert on public.community_blocks
  for each row execute function public.community_block_made();

-- ── Only the site's server ──

alter table public.community_members enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_likes enable row level security;
alter table public.community_reports enable row level security;
alter table public.community_blocks enable row level security;
alter table public.community_notices enable row level security;

revoke all on public.community_members, public.community_posts, public.community_comments, public.community_likes,
  public.community_reports, public.community_blocks, public.community_notices from anon, authenticated;
grant select, insert, update, delete on public.community_members, public.community_posts, public.community_comments,
  public.community_likes, public.community_reports, public.community_blocks, public.community_notices to service_role;
revoke all on function public.community_post_shown(), public.community_like_changed(), public.community_comment_changed(),
  public.community_report_changed(), public.community_block_made() from public, anon, authenticated;
