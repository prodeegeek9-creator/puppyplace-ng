#!/usr/bin/env node
// Weekly shop sync with The Dog Food Shop (thedogfoodshop.com).
//
// 1. Signs in to TDFS with the shop's account (TDFS_EMAIL / TDFS_PASSWORD),
//    because TDFS only shows prices to signed-in customers.
// 2. Reads every product from the TDFS catalogue and its product page.
// 3. Groups sizes/flavours into one shop product (see tdfs-lib.mjs).
// 4. New products: saves their photos to images/shop/, writes our own
//    description and adds them to Supabase shop_products.
//    Known products: updates only price, sizes and whether they're on sale,
//    so names, photos and descriptions edited in the admin are kept.
//    Products TDFS no longer lists, or that have no price, are hidden.
//
// Price = TDFS price + 10.2%, at most ₦7,000 added (MARKUP_RATE/MARKUP_CAP).
//
// Usage:
//   node scripts/tdfs-sync.mjs              full sync (needs SUPABASE_SERVICE_KEY)
//   node scripts/tdfs-sync.mjs --dry-run    print what would change, write nothing
//   node scripts/tdfs-sync.mjs --rows out.json   write the shop rows to a file only
// Env: TDFS_EMAIL, TDFS_PASSWORD, SUPABASE_URL, SUPABASE_SERVICE_KEY,
//      TDFS_CACHE (optional folder of saved product pages, for testing).
// The repository is public, so this never prints TDFS cost prices.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as L from './tdfs-lib.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const ROWS_OUT = args.includes('--rows') ? args[args.indexOf('--rows') + 1] : '';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const IMG_DIR = path.join(ROOT, 'images/shop');
const SITE = 'https://puppyplace.ng';
const SB_URL = process.env.SUPABASE_URL || 'https://fsrkzhknqonpjjkjwqlw.supabase.co';
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const CACHE = process.env.TDFS_CACHE || '';
const UA = 'Mozilla/5.0 (compatible; PuppyPlaceShopSync/1.0; +https://puppyplace.ng)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const summary = [];
const note = (s) => { console.log(s); summary.push(s); };

// ── TDFS session ───────────────────────────────────────────────────────────
const jar = new Map();
async function get(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        redirect: 'manual',
        headers: { 'User-Agent': UA, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(init.headers || {}) },
      });
      for (const c of res.headers.getSetCookie?.() || []) {
        const [kv] = c.split(';');
        const i = kv.indexOf('=');
        jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
      }
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) return get(new URL(res.headers.get('location'), url).href);
      if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (attempt >= 4) throw new Error(`${url.replace(/login_token=\w+/, 'login_token=…')}: ${e.message}`);
      await sleep(2000 * attempt);
    }
  }
}

async function login() {
  const email = process.env.TDFS_EMAIL, password = process.env.TDFS_PASSWORD;
  if (!email || !password) return false;
  const page = await get(`${L.TDFS}?route=account/login&language=en-gb`);
  const action = (page.match(/<form id="form-login" action="([^"]+)"/) || [])[1];
  if (!action) throw new Error('TDFS login form not found');
  const body = new URLSearchParams({ email, password });
  const res = await get(L.unescape(action), { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' } });
  let json = {};
  try { json = JSON.parse(res); } catch { /* not JSON */ }
  if (!json.redirect) throw new Error('TDFS sign-in failed: ' + (json.error ? Object.values(json.error).join(' ') : 'unexpected answer'));
  return true;
}

async function readListing() {
  const all = new Map();
  for (let page = 1; page < 200; page++) {
    const html = await get(`${L.TDFS}?route=product/search&language=en-gb&search=&page=${page}`);
    const cards = L.parseListing(html);
    for (const c of cards) all.set(c.id, c);
    const total = L.listingTotal(html);
    if (!cards.length || all.size >= total) break;
    await sleep(700);
  }
  return all;
}

async function readProduct(id) {
  const cached = CACHE && path.join(CACHE, `${id}.html`);
  if (cached && fs.existsSync(cached)) return L.parseProduct(fs.readFileSync(cached, 'utf8'), id);
  const html = await get(`${L.TDFS}?route=product/product&language=en-gb&product_id=${id}`);
  await sleep(600);
  return L.parseProduct(html, id);
}

// ── Photos ─────────────────────────────────────────────────────────────────
async function savePhotos(slug, urls) {
  fs.mkdirSync(IMG_DIR, { recursive: true });
  const out = [];
  for (const [i, url] of urls.entries()) {
    const file = `${slug}${i ? '-' + (i + 1) : ''}.jpg`;
    const dest = path.join(IMG_DIR, file);
    if (!fs.existsSync(dest)) {
      if (DRY) { out.push(`${SITE}/images/shop/${file}`); continue; }
      try {
        const res = await fetch(url, { headers: { 'User-Agent': UA } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = path.join(IMG_DIR, `.${file}.raw`);
        fs.writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
        execFileSync('convert', [raw, '-resize', '800x800>', '-background', 'white', '-flatten', '-strip', '-quality', '82', `jpg:${dest}`], { stdio: 'pipe' });
        fs.unlinkSync(raw);
      } catch (e) {
        console.warn(`photo ${url}: ${e.message}`);
        continue;
      }
    }
    out.push(`${SITE}/images/shop/${file}`);
  }
  return out;
}

// ── Supabase ───────────────────────────────────────────────────────────────
async function sb(pathAndQuery, init = {}) {
  const res = await fetch(`${SB_URL}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`Supabase ${init.method || 'GET'} ${pathAndQuery.split('?')[0]}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}

// ── Main ───────────────────────────────────────────────────────────────────
const fmt = (n) => (n ? '₦' + n.toLocaleString('en-NG') : '—');

async function main() {
  const signedIn = await login();
  note(signedIn ? 'Signed in to TDFS.' : 'No TDFS login set: products are added hidden and prices are left alone.');
  const listing = await readListing();
  note(`TDFS lists ${listing.size} items.`);
  if (!listing.size) throw new Error('TDFS catalogue came back empty; stopping so nothing gets hidden by mistake.');
  const priced = [...listing.values()].filter((c) => c.price > 0).length;
  if (signedIn && priced < listing.size * 0.3) throw new Error(`Only ${priced} of ${listing.size} items have a price even though we're signed in; stopping so the shop isn't emptied. Check the TDFS account.`);

  const details = [];
  for (const id of listing.keys()) details.push(await readProduct(id));
  const groups = L.groupCatalog(details);

  const existing = new Map();
  if (SB_KEY) for (const r of (await sb('shop_products?source_ref=like.tdfs:*&select=id,source_ref,slug,price,active,var_groups')) || []) existing.set(r.source_ref, r);
  const usedSlugs = new Set();
  if (SB_KEY) for (const r of (await sb('shop_products?select=slug&limit=10000')) || []) if (r.slug) usedSlugs.add(r.slug);

  const rows = [];
  for (const g of groups) {
    const hasVariants = g.members.length > 1 || g.optionLabel;
    const name = L.cleanName(g.master.name, hasVariants);
    const brand = L.brandOf(name);
    const c = L.classify(g.master.name, g.master.text);
    // Price each size/flavour; leave out the ones TDFS can't sell.
    const opts = g.members.map((m) => {
      const card = listing.get(m.id) || {};
      return { label: m.label, price: L.sellPrice(card.price || 0), was: card.old ? L.sellPrice(card.old) : 0, ok: card.price > 0 && card.inStock !== false };
    });
    const sellable = signedIn ? opts.filter((o) => o.ok).sort((a, b) => a.price - b.price) : opts;
    const base = sellable[0] || opts[0];
    const varGroups = hasVariants && sellable.length
      ? [{ type: g.optionLabel || 'Option', values: sellable.map((o) => o.label), prices: sellable.map((o) => (signedIn ? o.price : null)) }]
      : [];
    rows.push({
      source_ref: g.ref,
      name, brand, emoji: c.emoji, category: c.category, pet_type: c.pet,
      price: signedIn ? base.price : null,
      original_price: signedIn && base.was > base.price ? base.was : null,
      variants: varGroups.length ? varGroups[0].values : [],
      var_groups: varGroups,
      active: signedIn && sellable.length > 0,
      _photos: L.productPhotos(g.master.images),
      _describe: { name, brand, c, text: g.master.text, values: varGroups.length ? varGroups[0].values : [] },
    });
  }

  if (ROWS_OUT) {
    for (const r of rows) {
      r.slug = uniqueSlug(L.slugify(r.name), usedSlugs);
      r.image_url = JSON.stringify(r._photos.map((u, i) => `${SITE}/images/shop/${r.slug}${i ? '-' + (i + 1) : ''}.jpg`));
      r.description = L.describe(r._describe);
      r._tdfs_photos = r._photos;
      delete r._photos; delete r._describe;
    }
    fs.writeFileSync(ROWS_OUT, JSON.stringify(rows, null, 1));
    note(`Wrote ${rows.length} shop rows to ${ROWS_OUT}.`);
    return;
  }
  if (!SB_KEY && !DRY) throw new Error('SUPABASE_SERVICE_KEY is not set.');

  let added = 0, updated = 0, hidden = 0;
  const changes = [];
  for (const r of rows) {
    const { _photos, _describe, ...row } = r;
    const old = existing.get(r.source_ref);
    if (!old) {
      row.slug = uniqueSlug(L.slugify(r.name), usedSlugs);
      row.image_url = JSON.stringify(await savePhotos(row.slug, _photos));
      row.description = L.describe(_describe);
      if (row.price == null) row.price = 0;
      if (!DRY) await sb('shop_products', { method: 'POST', body: JSON.stringify(row) });
      added++;
      changes.push(`➕ ${row.name}${row.active ? ` at ${fmt(row.price)}` : ' (hidden until it has a price)'}`);
      continue;
    }
    const patch = signedIn
      ? { price: row.price, original_price: row.original_price, variants: row.variants, var_groups: row.var_groups, active: row.active }
      : {};
    if (!Object.keys(patch).length) continue;
    const same = old.price === patch.price && old.active === patch.active && JSON.stringify(old.var_groups) === JSON.stringify(patch.var_groups);
    if (same) continue;
    if (!DRY) await sb(`shop_products?id=eq.${old.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    updated++;
    if (old.active && !patch.active) { hidden++; changes.push(`⏸️ ${row.name}: hidden (no price or out of stock on TDFS)`); }
    else if (old.price !== patch.price) changes.push(`💱 ${row.name}: ${fmt(old.price)} → ${fmt(patch.price)}`);
    else if (!old.active && patch.active) changes.push(`✅ ${row.name}: back on sale at ${fmt(patch.price)}`);
  }
  // Products TDFS dropped.
  const live = new Set(rows.map((r) => r.source_ref));
  for (const [ref, old] of existing) if (!live.has(ref) && old.active) {
    if (!DRY) await sb(`shop_products?id=eq.${old.id}`, { method: 'PATCH', body: JSON.stringify({ active: false }) });
    hidden++;
    changes.push(`⏸️ ${old.slug}: hidden (TDFS no longer sells it)`);
  }
  note(`${DRY ? '[dry run] ' : ''}${added} added, ${updated} updated, ${hidden} hidden.`);
  if (changes.length) note('\n' + changes.map((x) => `- ${x}`).join('\n'));
}

function uniqueSlug(base, used) {
  let s = base, n = 2;
  while (used.has(s)) s = `${base}-${n++}`;
  used.add(s);
  return s;
}

main()
  .catch((e) => { note(`❌ ${e.message}`); process.exitCode = 1; })
  .finally(() => {
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Shop sync\n\n${summary.join('\n')}\n`);
  });
