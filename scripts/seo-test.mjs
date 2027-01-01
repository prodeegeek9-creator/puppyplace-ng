// Checks what search engines see: titles, descriptions, canonicals, headings,
// structured data, redirects, sold and removed pets, sitemap, internal links.
//   node scripts/build-blog.mjs && node scripts/seo-test.mjs
// Uses made-up listings. --rows file.json runs it on a listing export instead.
import { readFileSync } from 'node:fs';
import { startWorker, ORIGIN } from './worker-harness.mjs';

const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const pet = (n, breed, type, price, location, extra = {}) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  slug: `${breed.toLowerCase().replace(/[^a-z]+/g, '-')}-20261201-0900-${String(n).padStart(4, '0')}`,
  breed, type, price, location, listing_type: 'sale', name: null, breeder: `Test Seller ${n}`, pedigree: null, age: '8 weeks',
  specs: 'Playful and eating well.', image_url: null, image_urls: [`${ORIGIN}/images/pets-hero-puppy.jpg`],
  vaccinated: n % 2 === 0, dewormed: true, sold_at: null, featured_until: null, active: true, created_at: daysAgo(n), ...extra,
});
const PETS = [
  pet(1, 'Lhasa Apso', 'Dog', 120000, 'Ikeja, Lagos'),
  pet(2, 'Lhasa Apso', 'Dog', 80000, 'Lekki, Lagos'),
  pet(3, 'Lhasa Apso', 'Dog', 100000, 'Ikorodu, Lagos', { sold_at: daysAgo(2) }),
  pet(4, 'Cane Corso', 'Dog', 450000, 'Benin City, Edo'),
  pet(5, 'Boerboel', 'Dog', 150000, 'Surulere, Lagos', { breeder: 'Test Kennels' }),
  pet(6, 'Boerboel', 'Dog', 200000, 'Abuja'),
  pet(7, 'German Shepherd', 'Dog', 180000, 'Abuja'),
  pet(8, 'Persian', 'Cat', 90000, 'Yaba, Lagos'),
  pet(9, 'Persian', 'Cat', 95000, 'Ajah, Lagos'),
  pet(10, 'Chihuahua', 'Dog', 0, 'Ibadan, Oyo'),
  pet(11, 'Mixed breed', 'Dog', 0, 'Ibadan, Oyo', { listing_type: 'adoption' }),
  // The same seller's words twice: the pages still need their own titles
  pet(13, 'Rottweiler', 'Dog', 150000, 'Lagos', { vaccinated: false }), pet(14, 'Rottweiler', 'Dog', 150000, 'Lagos', { vaccinated: false }),
  pet(12, 'Caucasian Shepherd', 'Dog', 300000, 'Warri, Delta', { active: false }),
];
const SHOP = [
  { id: 'p1', slug: 'test-dog-food', name: 'Test Dog Food 2kg', category: 'Food', pet_type: 'Dog', price: 9000, image_url: `["${ORIGIN}/images/pets-hero-puppy.jpg"]`, description: 'Dry food for adult dogs.', active: true, created_at: daysAgo(9) },
  { id: 'p2', slug: 'test-dog-leash', name: 'Test Dog Leash', category: 'Accessories', pet_type: 'Dog', price: 3000, image_url: `["${ORIGIN}/images/pets-hero-puppy.jpg"]`, description: 'A strong leash.', active: true, created_at: daysAgo(9) },
];
const rowsArg = process.argv.indexOf('--rows');
const real = rowsArg > 0 ? JSON.parse(readFileSync(process.argv[rowsArg + 1], 'utf8')) : null;
const pets = real || PETS;
const { get, state } = await startWorker({ pets, shop_products: SHOP });

const fails = [];
let checks = 0;
const ok = (cond, what) => { checks++; if (!cond) fails.push(what); };
const text = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const attr = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(tag || '') || [])[1];
const tags = (html, re) => html.match(re) || [];

function read(html) {
  // Markup inside scripts is not on the page
  const visible = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const meta = (key) => attr(tags(visible, /<meta\b[^>]*>/gi).find((t) => attr(t, 'name') === key || attr(t, 'property') === key), 'content') || '';
  return {
    visible,
    title: text((/<title>([\s\S]*?)<\/title>/i.exec(visible) || [])[1] || ''),
    description: meta('description'), robots: meta('robots'), ogTitle: meta('og:title'), ogImage: meta('og:image'),
    canonical: attr(tags(visible, /<link\b[^>]*>/gi).find((t) => attr(t, 'rel') === 'canonical'), 'href') || '',
    h1: tags(visible, /<h1\b[\s\S]*?<\/h1>/gi).map(text),
    noAlt: tags(visible, /<img\b[^>]*>/gi).filter((t) => !/\salt=/i.test(t)).length,
    links: tags(visible, /<a\b[^>]*>/gi).map((t) => attr(t, 'href')).filter((h) => h && /^(\/(?!\/)|https:\/\/puppyplace\.ng)/.test(h)).map((h) => h.replace(ORIGIN, '').split('#')[0].replace(/&amp;/g, '&') || '/'),
    ld: tags(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/gi).flatMap((s) => {
      try { const j = JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/gi, '')); return j['@graph'] || [j].flat(); } catch (e) { return [{ '@type': 'INVALID', error: e.message }]; }
    }),
  };
}
const types = (page) => page.ld.map((x) => x['@type']).flat();

// ── Every page in the sitemap ──
const sitemap = await (await get('/sitemap.xml')).text();
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
ok(locs.length === new Set(locs).size, 'sitemap: an address is listed twice');
const pages = new Map();
const linked = new Map();
for (const loc of locs) {
  const path = loc.replace(ORIGIN, '') || '/';
  const res = await get(path);
  ok(res.status === 200, `${path}: in the sitemap but answers ${res.status}`);
  if (res.status !== 200) continue;
  const page = read(await res.text());
  pages.set(path, page);
  ok(page.title, `${path}: no title`);
  ok(page.description.length >= 50, `${path}: description missing or very short`);
  ok(page.canonical === loc, `${path}: canonical is "${page.canonical}"`);
  ok(!/noindex/i.test(page.robots), `${path}: noindex, but in the sitemap`);
  ok(page.h1.length === 1 && page.h1[0], `${path}: ${page.h1.length} h1 headings`);
  ok(page.ogTitle && page.ogImage, `${path}: no og:title or og:image`);
  ok(!page.noAlt, `${path}: ${page.noAlt} images without alt`);
  ok(!types(page).includes('INVALID'), `${path}: JSON-LD does not parse`);
  ok(!/\{\{[A-Z_]+\}\}|<!--PP:|undefined<|>NaN|₦NaN/.test(page.visible), `${path}: unfilled placeholder`);
  ok(!page.ld.some((x) => x.aggregateRating || x.review), `${path}: ratings in JSON-LD, which the site does not collect`);
  for (const l of page.links) if (!linked.has(l)) linked.set(l, path);
}
for (const field of ['title', 'description']) {
  const seen = new Map();
  for (const [path, page] of pages) {
    const other = seen.get(page[field]);
    ok(!other, `${path}: same ${field} as ${other}: "${page[field].slice(0, 80)}"`);
    seen.set(page[field], path);
  }
}

// ── Internal links lead straight to a page ──
for (const [path, from] of linked) {
  if (/^\/(api|img|blog-img|sb)\//.test(path)) continue;
  const res = await get(path);
  ok(res.status === 200, `link on ${from} to ${path}: ${res.status}${res.headers.get('Location') ? ` → ${res.headers.get('Location')}` : ''}`);
}

// ── Addresses that move ──
const moves = {
  '/index.html': '/', '/pets': '/pets.html', '/pets/': '/pets.html', '/pets-for-sale.html': '/pets.html',
  '/dogs-for-sale-in-lagos': '/dogs-for-sale-in-lagos.html', '/dogs-for-sale-in-lagos/': '/dogs-for-sale-in-lagos.html',
  '/puppies-for-sale-in-lagos': '/dogs-for-sale-in-lagos.html', '/puppies-for-sale-in-nigeria': '/dogs-for-sale.html',
  '/lhasa-apso-puppies-for-sale-in-lagos/': '/lhasa-apso-for-sale-in-lagos.html', '/cane-corso-puppies-for-sale-in-nigeria': '/cane-corso-for-sale.html',
  '/posts/lhasa-apso-price-in-nigeria': '/posts/lhasa-apso-price-in-nigeria.html', '/product/test-dog-food': '/product/test-dog-food.html',
};
for (const [from, to] of Object.entries(moves)) {
  const res = await get(from);
  ok(res.status === 301 && (res.headers.get('Location') || '').replace(ORIGIN, '') === to, `${from}: ${res.status} → ${res.headers.get('Location')}, wanted 301 → ${to}`);
}
for (const path of ['/dogs-for-sale-in-atlantis.html', '/unicorn-for-sale.html', '/no-such-page', '/pets/%E0%A4%A', '/pets/lhasa-apso-20200101-0000-gone']) {
  ok((await get(path)).status === 404, `${path}: should be a 404`);
}

// ── Robots and llms.txt ──
const robots = await (await get('/robots.txt')).text();
ok(robots.includes(`Sitemap: ${ORIGIN}/sitemap.xml`), 'robots.txt: no sitemap line');
ok(!/^Disallow: \/\s*$/m.test(robots), 'robots.txt: blocks the whole site');
for (const [, path] of (await (await get('/llms.txt')).text()).matchAll(/\(https:\/\/puppyplace\.ng([^)]*)\)/g)) {
  ok((await get(path || '/')).status === 200, `llms.txt: ${path} does not open`);
}
ok(/noindex/.test(read(await (await get('/account.html')).text()).robots), '/account.html: should be noindex');

// ── Structured data ──
const home = pages.get('/');
for (const t of ['Organization', 'WebSite']) ok(types(home).some((x) => x === t || (t === 'Organization' && /Store|Business/.test(x))), `/: no ${t} JSON-LD`);
// Single listings and shop items open for buyers but stay out of Google (THIN_PAGE in worker.js)
ok(!locs.some((l) => /\/pets\/[^/]+$|\/product\//.test(l)), 'a single listing or shop item is in the sitemap');
for (const p of pets.filter((x) => x.active !== false && x.slug)) {
  const res = await get(`/pets/${p.slug}`);
  ok(res.status === 200, `/pets/${p.slug}: answers ${res.status}`);
  if (res.status !== 200) continue;
  ok(/noindex/i.test(res.headers.get('X-Robots-Tag') || ''), `/pets/${p.slug}: should be noindex`);
  const page = read(await res.text());
  ok(types(page).includes('BreadcrumbList'), `/pets/${p.slug}: no BreadcrumbList`);
  // Sellers are not verified (Terms, section 9), so no tick beside the name
  ok(!/<svg/.test((/<div class="seller">([\s\S]*?)<\/div>/.exec(page.visible) || ['', '<svg'])[1]), `/pets/${p.slug}: a badge beside the seller's name`);
  const offer = page.ld.find((x) => x['@type'] === 'Product')?.offers;
  if (!Number(p.price) && p.listing_type !== 'adoption') { ok(!offer, `/pets/${p.slug}: an offer with no price`); continue; }
  ok(offer?.availability === `https://schema.org/${p.sold_at ? 'SoldOut' : 'InStock'}`, `/pets/${p.slug}: availability is ${offer?.availability}`);
  ok(Number(offer?.price) === Number(p.price || 0) && offer?.priceCurrency === 'NGN', `/pets/${p.slug}: offer price ${offer?.price}, listing ${p.price}`);
}
{
  const res = await get('/product/test-dog-food.html');
  ok(res.status === 200 && /noindex/i.test(res.headers.get('X-Robots-Tag') || ''), '/product/test-dog-food.html: should open and be noindex');
}
for (const [path, page] of pages) if (path.startsWith('/posts/')) ok(types(page).some((t) => /Article|BlogPosting/.test(t)), `${path}: no Article JSON-LD`);

if (!real) {
  // ── Counts leave out sold pets; nothing claims stock that is not there ──
  ok(/\b2\b/.test(pages.get('/lhasa-apso-for-sale-in-lagos.html')?.title + pages.get('/lhasa-apso-for-sale-in-lagos.html')?.description), 'Lhasa Lagos page: should count 2 available');
  const guide = pages.get('/tibetan-mastiff-for-sale.html');
  ok(guide && !/for sale/i.test(guide.title + guide.description + guide.h1[0]), 'a breed with no listings is presented as for sale');
  const empty = await get('/rottweiler-for-sale-in-abuja.html');
  ok(empty.status === 200 && /noindex/.test(read(await empty.text()).robots), 'a city page with no listings should be noindex');
  ok(!locs.some((l) => l.includes('caucasian-shepherd-2026')), 'an unapproved listing is in the sitemap');
  const json = await (await get('/api/pets-page?path=/dogs-for-sale.html')).json().catch(() => null);
  ok(json, '/api/pets-page: not JSON (the mobile app reads it)');
}

// ── A database outage must not look like removed pages ──
state.down = true;
for (const path of [`/pets/${pets[0].slug}`, '/product/test-dog-food.html']) {
  const res = await get(path);
  ok(res.status === 503 && res.headers.get('Retry-After'), `${path}: ${res.status} during an outage, should be 503 with Retry-After`);
}
ok((await get('/')).status === 200, '/: should still open during an outage');
// Listings pages keep showing the last saved pets list (R2) while Supabase is down or refusing
{
  const res = await get('/dogs-for-sale.html');
  const page = res.status === 200 ? read(await res.text()) : null;
  ok(page && !/noindex/.test(page.robots || ''), `/dogs-for-sale.html: ${res.status} during an outage, should show the saved listings`);
}

console.log(`${checks - fails.length} of ${checks} checks passed on ${pages.size} pages and ${linked.size} internal links`);
if (fails.length) { console.log(fails.map((f) => `  ✗ ${f}`).join('\n')); process.exit(1); }
