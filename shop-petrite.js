// Shop products copied from Petrite (petrite.ng, a Shopify store).
//
// worker.js runs syncPetrite() every Monday at 06:00 Lagos time (wrangler.jsonc
// → triggers). It reads Petrite's public catalogue (products.json), adds the
// PuppyPlace markup, and hands all rows to the Supabase function
// sync_shop_source (supabase/shop_source.sql) in one call. That function adds
// new products, updates price/sizes/stock on known ones (names, photos and
// descriptions edited in the admin are kept) and hides the ones Petrite
// dropped or sold out of. scripts/petrite-sync.mjs runs the same code by hand.
//
// Descriptions are written here from Petrite's product tags and a few facts
// in its text, so the shop doesn't copy Petrite's wording.

export const PETRITE = 'https://petrite.ng';
export const SOURCE = 'petrite';

// Pricing rule set by the owner (Dec 2026): Petrite price + 10.2%, but never
// more than ₦7,000 added to one item.
export const MARKUP_RATE = 0.102;
export const MARKUP_CAP = 7000;
export const sellPrice = (cost) => {
  const c = Math.round(Number(cost) || 0);
  return c > 0 ? c + Math.min(Math.round(c * MARKUP_RATE), MARKUP_CAP) : 0;
};

// All products, 250 a page (Shopify's maximum).
export async function fetchPetrite(fetchFn = fetch) {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetchFn(`${PETRITE}/products.json?limit=250&page=${page}`, { headers: { 'User-Agent': 'PuppyPlaceShopSync/1.0 (+https://puppyplace.ng)' } });
    if (!res.ok) throw new Error(`Petrite catalogue page ${page}: HTTP ${res.status}`);
    const { products = [] } = await res.json();
    all.push(...products);
    if (products.length < 250) break;
  }
  return all;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const words = (s) => s.replace(/-/g, ' ');
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const slugify = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const textOf = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function tagMap(tags) {
  const m = {};
  for (const t of tags || []) {
    const i = t.indexOf(':');
    if (i < 0) continue;
    (m[t.slice(0, i)] ||= []).push(t.slice(i + 1));
  }
  return m;
}

function classify(p, t) {
  const type = p.product_type || '';
  const title = p.title.toLowerCase();
  const pets = new Set(t.pet || []);
  if (/^cat & dog/i.test(type)) { pets.add('cat'); pets.add('dog'); }
  else if (/^cat/i.test(type)) pets.add('cat');
  else if (/^dog/i.test(type)) pets.add('dog');
  const pet = pets.has('cat') && pets.has('dog') ? 'All' : pets.has('cat') ? 'Cat' : pets.has('dog') ? 'Dog' : 'All';
  const cat = (t.category || [])[0] || '';
  const types = t.type || [];
  let category = 'Accessories';
  let kind = 'accessory';
  if (/food/i.test(type) || cat === 'food') { category = 'Food'; kind = /wet/i.test(type) || types.includes('wet-food') ? 'wet' : 'dry'; }
  else if (/treat/i.test(type) || cat === 'treats') { category = 'Food'; kind = 'treat'; }
  else if (/toy/i.test(type) || cat === 'toys') { category = 'Toy'; kind = 'toy'; }
  else if (/groom/i.test(type) || cat === 'grooming') { category = 'Grooming'; kind = 'grooming'; }
  else if (/pharmacy/i.test(type) || cat === 'pharmacy') { category = 'Health'; kind = 'health'; }
  else if (/cleaning|potty/i.test(type) || cat === 'cleaning-potty') { category = 'Cleaning'; kind = types.includes('cat-litter') || /litter/.test(title) ? 'litter' : 'cleaning'; }
  else if (/bundle/i.test(type) || cat === 'bundles') { category = /food|weight/i.test(title) ? 'Health' : 'Grooming'; kind = 'bundle'; }
  if (types.includes('beds') || /\bbed\b/.test(title)) { category = 'Housing'; kind = 'bed'; }
  const emoji = { Food: kind === 'treat' ? '🦴' : pet === 'Cat' ? '🐟' : '🥩', Toy: '🧸', Grooming: '🛁', Health: '💊', Cleaning: '🧹', Housing: '🛏️' }[category] || (pet === 'Cat' ? '🐱' : '🐾');
  return { pet, category, kind, emoji };
}

const STAGE = { adult: 'adult', puppy: 'puppies', kitten: 'kittens', senior: 'senior', 'pregnant-nursing': 'pregnant and nursing mothers', 'all-life-stages': 'all life stages', 'all-ages': 'all ages', all: 'all ages' };
const SIZE = { 'x-small': 'extra-small', small: 'small', medium: 'medium', large: 'large', giant: 'giant' };
const HEALTH = {
  'skin-coat': 'healthy skin and a shiny coat', 'ticks-fleas': 'protection against ticks and fleas', dental: 'clean teeth and fresh breath', immune: 'a strong immune system', immunity: 'a strong immune system',
  deworming: 'getting rid of intestinal worms', 'weight-gain': 'healthy weight gain', joints: 'mobile, comfortable joints', digestive: 'healthy digestion', wound: 'faster wound healing', ear: 'clean, healthy ears', eye: 'clean, healthy eyes', 'eye-care': 'clean, healthy eyes',
  mange: 'relief from mange', energy: 'energy and stamina', heart: 'heart health', allergy: 'relief from allergies', hairball: 'fewer hairballs', urinary: 'urinary tract health', appetite: 'a better appetite',
};
const FEATURE = {
  clumping: 'Clumps firmly for quick, clean scooping', 'odour-control': 'Strong odour control', scented: 'Light, fresh scent', unscented: 'Unscented, for sensitive noses', flushable: 'Flushable for easy disposal',
  adjustable: 'Adjustable for a comfortable fit', 'non-slip': 'Non-slip base that stays in place', 'stainless-steel': 'Durable, easy-clean stainless steel', 'double-bowl': 'Double bowl for food and water', raised: 'Raised design for comfortable eating',
  squeaky: 'Squeaker that keeps pets interested', rope: 'Tough braided rope for tugging and chewing', catnip: 'Filled with catnip cats love', feather: 'Feathers that trigger the hunting instinct', bell: 'Built-in bell for extra fun',
  'treat-dispensing': 'Treat-dispensing design for mental stimulation', 'slow-feeder': 'Slows down fast eaters', automatic: 'Automatic, hands-free operation', 'machine-washable': 'Machine washable', bolster: 'Raised bolster edges for head support',
  'paraben-free': 'Paraben-free formula', 'sulfate-free': 'Sulfate-free and gentle', 'tear-free': 'Tear-free formula', deshedding: 'Removes loose undercoat to cut shedding', dematting: 'Gently works out mats and tangles', slicker: 'Fine slicker pins for a smooth finish',
  'high-protein': 'High in protein', 'leak-proof': 'Leak-proof design', mesh: 'Breathable mesh', sisal: 'Natural sisal for satisfying scratching', 'self-cleaning': 'Self-cleaning design', training: 'Great for training', nylon: 'Strong, lightweight nylon', chain: 'Strong metal chain',
  'mother-and-baby': 'Made for mothers and their young', 'working-dog': 'Extra energy for working and active dogs', rotating: 'Rotating parts that keep pets playing', tactical: 'Heavy-duty tactical build', 'multiple-sizes': 'Available in several sizes', bath: 'Made for bath time',
};
const BODY_FACTS = [
  [/omega[- ]?3|omega[- ]?6|fish oil/i, 'Omega fatty acids for skin and coat'], [/prebiotic|probiotic/i, 'Pre- or probiotics for gut health'], [/glucosamine|chondroitin/i, 'Glucosamine and chondroitin for joints'],
  [/taurine/i, 'Taurine for heart and eye health'], [/vitamin|mineral/i, 'Added vitamins and minerals'], [/grain[- ]free/i, 'Grain-free recipe'], [/no artificial|without artificial|free from artificial/i, 'No artificial colours or flavours'],
  [/antioxidant/i, 'Antioxidants to support immunity'], [/calcium/i, 'Calcium for strong bones and teeth'], [/digestib/i, 'Easy to digest'], [/dust[- ]free|low dust|99\.9% dust/i, 'Low dust'],
];
const TIPS = {
  dry: ['Switch from the old food over 7 days, mixing in a little more of the new food each day.', 'Follow the feeding guide on the pack for your pet\'s weight, split over two or more meals.', 'Keep clean, fresh water out at all times, especially in hot weather.', 'Store sealed in a cool, dry place.'],
  wet: ['Serve on its own or mixed with dry food for extra taste and moisture.', 'Cover and refrigerate after opening and use within 48 hours.', 'Serve at room temperature and keep fresh water available.'],
  treat: ['Give as a reward or snack alongside a complete diet; treats should be no more than about 10% of daily food.', 'Supervise your pet while it chews.', 'Keep fresh water available.'],
  toy: ['Supervise play, especially with a new toy.', 'Check the toy regularly and replace it once it is worn or broken.', 'Rotate toys to keep your pet interested.'],
  grooming: ['Follow the directions on the label.', 'Avoid the eyes and rinse thoroughly where needed.', 'Groom regularly to keep the coat and skin in good condition.'],
  health: ['Use exactly as directed on the label.', 'Check the dose for your pet\'s weight and age.', 'Ask your vet before use if your pet is pregnant, very young, unwell or on other medicine.'],
  litter: ['Fill the tray to about 5–8 cm deep.', 'Scoop clumps and waste daily and top up with fresh litter.', 'Empty and wash the tray every 2–3 weeks.'],
  cleaning: ['Follow the directions on the pack.', 'Clean and replace regularly to keep your home fresh.'],
  accessory: ['Choose the right size for your pet.', 'Check fit and wear regularly.'],
  bed: ['Place it in a quiet, draught-free spot.', 'Shake out and wash the cover regularly.'],
};

function describe(p, t, c, brand, optionValues) {
  const name = p.title;
  const stages = (t['life-stage'] || []).map((s) => STAGE[s]).filter(Boolean);
  const sizes = (t['breed-size'] || []).map((s) => SIZE[s]).filter(Boolean);
  const proteins = (t.protein || []).map(words);
  const forms = (t.form || []).map(words);
  const healths = [...new Set([...(t.health || [])].map((h) => HEALTH[h]).filter(Boolean))];
  const animal = c.pet === 'Cat' ? 'cats' : c.pet === 'Dog' ? 'dogs' : 'dogs and cats';
  const who = stages.length && !/all/.test(stages[0])
    ? (stages[0] === 'puppies' || stages[0] === 'kittens' ? `${sizes.length ? list(sizes) + ' breed ' : ''}${stages[0]}` : stages[0].startsWith('pregnant') ? `${stages[0]} (${animal})` : `${stages[0]} ${sizes.length ? list(sizes) + ' breed ' : ''}${animal}`)
    : `${sizes.length ? list(sizes) + ' breed ' : ''}${animal}${stages.length ? ' of all ages' : ''}`;
  const what = {
    dry: 'complete dry food', wet: `wet food${forms.length ? ' (' + forms.filter((f) => !/can|pouch/.test(f)).join(', ') + ')' : ''}`.replace(' ()', ''), treat: 'treat', toy: 'toy', grooming: 'grooming product',
    health: 'pet health product', litter: 'cat litter', cleaning: 'cleaning and hygiene product', accessory: 'accessory', bed: 'bed', bundle: 'care bundle',
  }[c.kind];
  const by = brand ? ` from ${brand}` : '';
  const plainAnimal = who === animal;
  const p1 = [`${name} is a${/^[aeiou]/.test(what) ? 'n' : ''} ${what}${by}${plainAnimal && (c.kind === 'litter' || /\b(cat|dog)s?\b/i.test(name)) ? '' : ` for ${who}`}.`];
  if (proteins.length && (c.kind === 'dry' || c.kind === 'wet' || c.kind === 'treat')) p1.push(`It is made with ${list(proteins)} as ${proteins.length > 1 ? 'main ingredients' : 'the main ingredient'}${healths.length ? ` and helps support ${list(healths.slice(0, 3))}` : ''}.`);
  else if (healths.length) p1.push(`It helps support ${list(healths.slice(0, 3))}.`);
  if ((t.concern || []).includes('tick-season')) p1.push('A good pick for the rainy season, when ticks and fleas are at their worst in Nigeria.');
  if ((t.concern || []).includes('harmattan-coat')) p1.push('Especially useful in harmattan, when dry, dusty air is hard on skin and coat.');
  const out = [`<p>${esc(p1.join(' '))}</p>`];

  const body = textOf(p.body_html);
  const feats = [];
  for (const f of t.feature || []) if (FEATURE[f]) feats.push(FEATURE[f]);
  for (const [re, line] of BODY_FACTS) if (re.test(body) && feats.length < 8 && !feats.includes(line)) feats.push(line);
  for (const h of healths.slice(0, 3)) if (feats.length < 8) feats.push(`Supports ${h}`);
  if (c.kind === 'dry' && feats.length < 3) feats.push('Complete and balanced for everyday feeding', 'Crunchy kibble that helps keep teeth clean');
  if (c.kind === 'wet' && feats.length < 3) feats.push('High moisture to help with daily water intake', 'Soft, tasty texture even fussy eaters enjoy');
  const generic = {
    litter: ['Locks in moisture and odour', 'Makes cleaning the tray quick and easy', 'Soft on paws'],
    cleaning: ['Keeps your home clean and fresh', 'Easy to use'],
    toy: ['Encourages active play and exercise', 'Helps relieve boredom and stress', 'Great for bonding time with your pet'],
    grooming: ['Keeps the coat clean, soft and fresh', 'Makes regular grooming easier'],
    health: ['Easy to add to your pet\'s routine', 'Trusted pet care brand stocked in Nigeria'],
    accessory: ['Built for everyday use', 'Easy to clean'],
    bed: ['Soft, cosy place to rest', 'Easy to keep clean'],
    bundle: ['Everything you need in one pack', 'Better value than buying each item alone'],
    treat: ['Tasty reward for training and good behaviour', 'Easy to give between meals'],
  }[c.kind] || [];
  for (const g of generic) if (feats.length < 4 && !feats.includes(g)) feats.push(g);
  if (feats.length) out.push(`<h2>Key features</h2><ul>${feats.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`);

  const facts = [`<li><strong>Suitable for:</strong> ${esc(who)}</li>`];
  if (brand) facts.push(`<li><strong>Brand:</strong> ${esc(brand)}</li>`);
  if (proteins.length) facts.push(`<li><strong>Main protein:</strong> ${esc(list(proteins.map(cap)))}</li>`);
  if (forms.length) facts.push(`<li><strong>Form:</strong> ${esc(list(forms))}</li>`);
  if ((t.size || []).length && !optionValues.length) facts.push(`<li><strong>Size:</strong> ${esc(t.size.join(', '))}</li>`);
  out.push(`<h2>At a glance</h2><ul>${facts.join('')}</ul>`);
  if (optionValues.length > 1) out.push(`<h2>Options</h2><p>${esc(optionValues.join(', '))}. Choose one above to see its price.</p>`);
  const tips = TIPS[c.kind] || TIPS.accessory;
  out.push(`<h2>${c.kind === 'dry' || c.kind === 'wet' || c.kind === 'treat' ? 'Feeding tips' : 'How to use'}</h2><ul>${tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
  out.push(`<h2>Frequently asked questions</h2><p><strong>How much is ${esc(name)} in Nigeria?</strong><br>The current price is on this page and is checked every week. Order online at PuppyPlace.ng.</p><p><strong>Do you deliver?</strong><br>Yes, to Lagos, Abuja, Port Harcourt, Ibadan and other cities across Nigeria.</p>`);
  return out.join('\n');
}

// Shopify image → its resized CDN address.
const photo = (src) => `${String(src).split('?')[0]}?width=800`;

// Petrite products → shop_products rows. Only variants Petrite can sell are
// offered; a product with none is sent with active=false.
export function buildRows(products) {
  const rows = [];
  for (const p of products) {
    const t = tagMap(p.tags);
    const c = classify(p, t);
    const vendor = String(p.vendor || '').trim();
    const brand = /^petrite$/i.test(vendor) ? '' : vendor;
    const name = p.title.replace(/\bPetrite\b\s*/gi, '').replace(/\s{2,}/g, ' ').trim();
    const live = (p.variants || []).filter((v) => v.available && Number(v.price) > 0)
      .sort((a, b) => Number(a.price) - Number(b.price));
    const hasOptions = (p.variants || []).length > 1 || (p.options || []).some((o) => o.name !== 'Title');
    let values = hasOptions ? live.map((v) => v.title.replace(/\s+\/\s+/g, ' · ')) : [];
    if (values.length < 2) values = []; // one choice needs no picker
    const base = live[0];
    const price = base ? sellPrice(base.price) : 0;
    const was = base && Number(base.compare_at_price) > Number(base.price) ? sellPrice(base.compare_at_price) : null;
    const optionName = (p.options || []).filter((o) => o.name !== 'Title').map((o) => o.name.replace(/^Pack size$/i, 'Pack Size').replace(/^Colour$/i, 'Color')).join(' / ') || 'Option';
    rows.push({
      source_ref: `${SOURCE}:${p.id}`,
      name,
      slug: slugify(name),
      brand,
      emoji: c.emoji,
      category: c.category,
      pet_type: c.pet,
      price,
      original_price: was,
      variants: values,
      var_groups: values.length ? [{ type: optionName, values, prices: live.map((v) => sellPrice(v.price)) }] : [],
      active: !!base,
      image_url: JSON.stringify((p.images || []).slice(0, 5).map((i) => photo(i.src))),
      description: describe({ ...p, title: name }, t, c, brand, values),
    });
  }
  return rows;
}

// Full sync: Petrite → Supabase. env needs SUPABASE_URL and SUPABASE_SERVICE_KEY.
export async function syncPetrite(env, fetchFn = fetch) {
  const products = await fetchPetrite(fetchFn);
  if (products.length < 50) throw new Error(`Petrite returned only ${products.length} products; stopping so the shop isn't emptied.`);
  const rows = buildRows(products);
  const res = await fetchFn(`${env.SUPABASE_URL}/rest/v1/rpc/sync_shop_source`, {
    method: 'POST',
    // Legacy keys are JWTs and also go in Authorization; sb_secret_ keys only in apikey.
    headers: { apikey: env.SUPABASE_SERVICE_KEY, 'Content-Type': 'application/json', ...(String(env.SUPABASE_SERVICE_KEY).startsWith('eyJ') ? { Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` } : {}) },
    body: JSON.stringify({ p_source: SOURCE, p_rows: rows }),
  });
  if (!res.ok) throw new Error(`sync_shop_source: ${res.status} ${await res.text()}`);
  return res.json();
}
