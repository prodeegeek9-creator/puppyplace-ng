# Blog posts

Every blog post is one file in `content/blog/`. The file name is the post's
address: `content/blog/how-to-deworm-a-puppy.md` is
`https://puppyplace.ng/posts/how-to-deworm-a-puppy.html`. Use lower-case
letters, numbers and dashes only, and never rename a live post's file (that
changes its address; if you must, add the old slug to `RETIRED_POSTS` in
`worker.js` so the old link redirects).

Cloudflare runs `node scripts/build-blog.mjs` on every deploy, which bundles
the posts into the Worker, so committing a post file to main is all it takes.
Reading the blog never touches Supabase. A GitHub check flags a malformed post.

The n8n workflow "Puppyplace Social Posting" still saves its daily post to
Supabase. `.github/workflows/blog-sync.yml` copies new ones into this folder
every 15 minutes (photo included), and until then `worker.js` serves a post
from the last 3 days straight from Supabase so shared links work at once. Comments under posts still live in
Supabase (`blog_comments`).

## Writing a post

Write new posts in Markdown (`.md`). Posts imported from the old Supabase
blog are `.html` files: the same header, then the body in HTML.

```markdown
---
title: How to Deworm a Puppy at Home in Nigeria
published_at: 2026-12-10
category: Fleas, Ticks & Worms
excerpt: A safe, step-by-step deworming schedule for puppies, with the doses vets use.
meta_description: How and when to deworm a puppy at home in Nigeria, which dewormers to use and what to watch for after.
focus_keyword: deworm puppy at home
featured_image: /images/blog/deworming-puppy.jpg
author: Oluwafemi
---

Intro paragraph…

## When to deworm

- At 2, 4, 6 and 8 weeks
- Then monthly until 6 months

| Age | Dewormer |
| --- | --- |
| 2 weeks | Pyrantel |

> Always weigh the puppy before dosing.

[Read our tick guide](/posts/how-to-get-rid-of-ticks-on-dogs-in-nigeria-treatment-prevention.html)
```

Header fields (only `title` and `published_at` are required):

| Field | What it does |
| --- | --- |
| `title` | Headline (the page's H1) |
| `published_at` | `YYYY-MM-DD` (or a full ISO time). A future date schedules the post: it goes live once the date passes, with no new deploy. |
| `updated_at` | Shown to Google as the last change |
| `category` | One of: Poisoning & First Aid, Fleas, Ticks & Worms, Health & Emergencies, Food & Nutrition, Grooming & Hygiene, Training & Behaviour, Puppy & Kitten Care, Breeds & Buying, Pet Care Tips. Anything else is placed by its title words. |
| `excerpt` | Card text on the blog list |
| `meta_title`, `meta_description`, `focus_keyword` | SEO title, description and keyword (default to the title and excerpt) |
| `featured_image` | Hero and share image. Put photos in `images/blog/` and use `/images/blog/<file>` |
| `author` | Defaults to Oluwafemi |
| `read_time` | Minutes; worked out from the length when left out |
| `emoji`, `bg_color`, `cat_color` | Card look when there is no image |
| `draft` | `true` keeps the file out of the site |
| `id` | Old Supabase id, so very old `/posts/<id>` links keep working |

Markdown supported: `##`/`###` headings (`#` becomes `##`, the title is the
only H1), paragraphs, `**bold**`, `*italic*`, `` `code` ``, links, images,
`-` and `1.` lists, `>` quotes, `---` rules and `|` tables. A paragraph that
starts with an HTML tag is kept as raw HTML, for anything else.

`node scripts/build-blog.mjs` stops with the file and line on any mistake.

## Importing from Supabase

`node scripts/import-blog.mjs export.json --images` turns an export of the old
`blog_posts` table into files here, skipping retired slugs and keeping files
that already exist. See the top of that script.

## Checking the site's SEO

`node scripts/build-blog.mjs && node scripts/seo-test.mjs` runs the site with made-up listings and checks every page in the sitemap: titles, descriptions, canonicals, one `h1`, structured data, redirects, sold and removed pets, internal links, and that a database outage answers 503 and not 404. GitHub runs it on every pull request that changes a page.

In a post, link to other posts as `/posts/<slug>.html`. A link to a post that does not exist is shown as plain text.
