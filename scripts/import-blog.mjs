// One-off: turn an export of the old Supabase blog_posts table into post files
// in content/blog/ (one <slug>.html per published post, HTML body kept as is).
//
//   node scripts/import-blog.mjs export.json [--images] [--force]
//
// export.json is the JSON array from
//   GET <SUPABASE_URL>/rest/v1/blog_posts?status=eq.published&select=*
// or "select row_to_json(b) from blog_posts b where status = 'published'".
// --images  copies every Supabase storage photo the posts use into
//           images/blog/ and points the posts at those copies, so the blog
//           no longer needs Supabase storage either.
//
// .github/workflows/blog-sync.yml runs this every 15 minutes on the posts of
// the last few days, so posts n8n still saves to Supabase land in the repo.
// --force   overwrite post files that already exist (by default they are kept,
//           so posts edited in the repo are never clobbered).
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { POST_SLUG, FIELDS, frontMatterLine } from './blog-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('usage: node scripts/import-blog.mjs export.json [--images] [--force]'); process.exit(1); }
const withImages = args.includes('--images');
const force = args.includes('--force');

// Slugs retired in worker.js (RETIRED_POSTS) are redirects, not posts
const worker = readFileSync(join(root, 'worker.js'), 'utf8');
const retiredBlock = worker.match(/const RETIRED_POSTS = \{([\s\S]*?)\n\};/);
const retired = new Set(retiredBlock ? [...retiredBlock[1].matchAll(/^\s*'([^']+)':/gm)].map((m) => m[1]) : []);

let rows = JSON.parse(readFileSync(file, 'utf8'));
if (!Array.isArray(rows)) rows = rows.rows || rows.data || [];
rows = rows.map((r) => r.row_to_json || r).filter((r) => !r.status || r.status === 'published');

const STORAGE = /https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/hero-images\/([^"'\s)<>?]+)/g;
const CDN = /https:\/\/puppyplace\.ng\/img\/([^"'\s)<>?]+)/g;
const imgDir = join(root, 'images', 'blog');
const fetched = new Map();
let imageFailed = false;
async function localImage(name) {
  if (fetched.has(name)) return fetched.get(name);
  // Saved as <name>.jpg, at most 1200 px wide, like the photos imported on
  // 17 Dec 2026 (ImageMagick does the resizing where it is installed, as on
  // GitHub's runners; elsewhere the original is kept as it is)
  const base = decodeURIComponent(name).replace(/\.[a-z0-9]+$/i, '').replace(/[^\w.\-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  const dest = join(imgDir, `${base}.jpg`);
  let out = `/images/blog/${base}.jpg`;
  if (!existsSync(dest)) {
    // Through the site's own photo cache, so this costs no Supabase egress
    const src = `https://puppyplace.ng/img/${name}`;
    try {
      const r = await fetch(src, { headers: { Accept: 'image/jpeg,image/png,*/*;q=0.1' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      mkdirSync(imgDir, { recursive: true });
      const raw = join(imgDir, `.${base}.download`);
      writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
      try {
        execFileSync('convert', [raw, '-resize', '1200x>', '-background', 'white', '-flatten', '-strip', '-quality', '82', `jpg:${dest}`], { stdio: 'pipe' });
      } catch {
        renameSync(raw, dest);
      }
      rmSync(raw, { force: true });
    } catch (e) {
      console.warn(`  image ${name}: ${e.message}`);
      imageFailed = true;
      out = null;
    }
  }
  fetched.set(name, out);
  return out;
}
async function localise(text) {
  if (!withImages || !text) return text;
  let s = String(text);
  for (const re of [STORAGE, CDN]) {
    for (const m of [...s.matchAll(re)]) {
      const local = await localImage(m[1]);
      if (local) s = s.split(m[0]).join(local);
    }
  }
  return s;
}

const dir = join(root, 'content', 'blog');
mkdirSync(dir, { recursive: true });
let written = 0, kept = 0, skipped = 0;
for (const r of rows) {
  const slug = String(r.slug || '').trim().toLowerCase();
  if (!POST_SLUG.test(slug)) { console.warn(`skip: post ${r.id} "${r.title}" has no usable slug`); skipped++; continue; }
  if (retired.has(slug)) { skipped++; continue; }
  const dest = join(dir, `${slug}.html`);
  if (existsSync(dest) && !force) { kept++; continue; }
  imageFailed = false;
  const meta = {
    title: r.title,
    published_at: r.published_at || r.created_at,
    updated_at: r.updated_at && r.updated_at !== r.published_at ? r.updated_at : null,
    category: r.category,
    author: r.author,
    excerpt: r.excerpt,
    meta_title: r.meta_title,
    meta_description: r.meta_description,
    focus_keyword: r.focus_keyword,
    featured_image: await localise(r.featured_image),
    emoji: r.emoji,
    bg_color: r.bg_color,
    cat_color: r.cat_color,
    read_time: r.read_time,
    id: r.id && String(r.id) !== slug ? r.id : null,
  };
  const head = FIELDS.filter((k) => meta[k] !== null && meta[k] !== undefined && String(meta[k]).trim() !== '')
    .map((k) => frontMatterLine(k, String(meta[k]).replace(/\s*\n\s*/g, ' ')));
  const body = (await localise(r.content || '')).trim();
  // A photo that didn't copy: leave the post for the next run rather than
  // write it pointing at Supabase (an existing file is never revisited)
  if (imageFailed) { console.warn(`skip for now: ${slug} (photo not copied)`); skipped++; continue; }
  writeFileSync(dest, `---\n${head.join('\n')}\n---\n${body}\n`);
  written++;
}
console.log(`import: ${written} written, ${kept} already there, ${skipped} skipped (retired or no slug)`);
