// Shared code for the weekly shop sync with The Dog Food Shop (TDFS,
// thedogfoodshop.com). Parses TDFS pages, groups their size/flavour variants
// into one shop product, applies the PuppyPlace markup and writes our own
// product descriptions. Used by scripts/tdfs-sync.mjs.

export const TDFS = 'https://thedogfoodshop.com/index.php';

// Pricing rule set by the owner (Dec 2026): TDFS price + 10.2%, but never more
// than ₦7,000 added to one item.
export const MARKUP_RATE = 0.102;
export const MARKUP_CAP = 7000;
export const sellPrice = (cost) => (cost > 0 ? cost + Math.min(Math.round(cost * MARKUP_RATE), MARKUP_CAP) : 0);

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
export const unescape = (s) =>
  String(s || '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e.toLowerCase()] ?? m;
  });
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const naira = (n) => '₦' + Number(n).toLocaleString('en-NG');
const toInt = (s) => (s ? parseInt(String(s).split('.')[0].replace(/[^\d]/g, ''), 10) || 0 : 0);

function htmlToText(s) {
  return unescape(String(s || '')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>|<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

// ── Parsing ────────────────────────────────────────────────────────────────

// One page of the search listing (index.php?route=product/search&search=&page=N).
export function parseListing(html) {
  const out = [];
  for (const card of html.split('<div class="product-thumb').slice(1)) {
    const id = card.match(/product_id=(\d+)/);
    if (!id) continue;
    const name = card.match(/class="product-title"><a[^>]*>([\s\S]*?)<\/a>/);
    const pNew = card.match(/price-new">([^<]*)</);
    const pOld = card.match(/price-old">([^<]*)</);
    const stock = card.match(/stock-status">\s*<span class="stock-icon (\w+)"><\/span>([^<]*)/);
    out.push({
      id: Number(id[1]),
      name: name ? unescape(name[1]).trim() : '',
      price: toInt(pNew && pNew[1]),
      old: toInt(pOld && pOld[1]),
      inStock: stock ? stock[1] !== 'out' : true,
      stock: stock ? stock[2].trim() : '',
    });
  }
  return out;
}

export const listingTotal = (html) => {
  const m = html.match(/Showing \d+ to \d+ of (\d+)/);
  return m ? Number(m[1]) : 0;
};

// One product page (index.php?route=product/product&product_id=N).
export function parseProduct(html, id) {
  const ld = html.match(/<script type="application\/ld\+json">(\{[\s\S]*?\})<\/script>/);
  let ldj = {};
  try { ldj = JSON.parse(ld[1]); } catch { /* keep empty */ }
  const pick = (re) => { const m = html.match(re); return m ? unescape(m[1]).trim() : ''; };
  const descM = html.match(/<div id="tab-description"[^>]*>([\s\S]*?)<\/div>\s*(?:<div id="tab-|<\/div>)/);
  const options = [];
  const optRe = /<label for="input-option-\d+" class="form-label">([^<]*)<\/label>\s*<select[^>]*>([\s\S]*?)<\/select>/g;
  for (const m of html.matchAll(optRe)) {
    const values = [...m[2].matchAll(/<option([^>]*)value="(\d+)"([^>]*)>([^<]*)/g)].map((o) => ({
      text: unescape(o[4]).replace(/\s+/g, ' ').trim(),
      selected: /selected/.test(o[1] + o[3]),
    }));
    options.push({ label: unescape(m[1]).trim(), values });
  }
  return {
    id,
    name: pick(/<h1><span>([\s\S]*?)<\/span><\/h1>/),
    sku: pick(/Product Code:<\/label>\s*<span>([^<]*)<\/span>/) || ldj.sku || '',
    maker: pick(/manufacturer_id=\d+">([^<]*)<\/a>/),
    master: Number(pick(/name="master_id" value="(\d+)"/)) || 0,
    images: Array.isArray(ldj.image) ? ldj.image : [],
    text: descM ? htmlToText(descM[1]) : '',
    metaDescription: pick(/<meta name="description" content="([^"]*)"/),
    options,
  };
}

// ── Grouping ───────────────────────────────────────────────────────────────

// TDFS lists each size/flavour as its own product whose master_id points at a
// "master" product. One shop product = a master and its variants, or a product
// with no variants. Returns [{ ref, master, members: [{id, label}] }].
export function groupCatalog(details) {
  const byId = new Map(details.map((d) => [d.id, d]));
  const kids = new Map();
  for (const d of details) if (d.master && byId.has(d.master)) {
    if (!kids.has(d.master)) kids.set(d.master, []);
    kids.get(d.master).push(d);
  }
  const groups = [];
  for (const d of details) {
    if (d.master && byId.has(d.master)) continue;
    const vs = (kids.get(d.id) || []).sort((a, b) => a.id - b.id);
    let members = [{ id: d.id, label: '' }];
    let optionLabel = '';
    if (vs.length) {
      // Keep the options whose chosen value differs between variants.
      const sel = vs.map((v) => Object.fromEntries(v.options.map((o) => [o.label, (o.values.find((x) => x.selected) || {}).text || ''])));
      const labels = [...new Set(vs.flatMap((v) => v.options.map((o) => o.label)))]
        .filter((l) => new Set(sel.map((s) => s[l])).size > 1);
      optionLabel = labels.map((l) => LABELS[l] || l).join(' / ') || 'Option';
      members = vs.map((v, i) => ({ id: v.id, label: labels.map((l) => sel[i][l]).filter(Boolean).join(' · ') }))
        // A variant with no option picked on TDFS is a leftover duplicate.
        .filter((m) => m.label);
      const seen = new Set();
      for (const m of members) {
        if (seen.has(m.label)) {
          // TDFS sometimes repeats a flavour by mistake; the product code has the real one.
          const word = (byId.get(m.id).sku.match(/-([A-Z+]+)$/) || [])[1];
          const parts = m.label.split(' · ');
          if (word) parts[0] = titleCase(word.toLowerCase().replace(/\+/g, ' & '));
          m.label = parts.join(' · ');
          if (seen.has(m.label)) m.label += ` (${byId.get(m.id).sku})`;
        }
        seen.add(m.label);
      }
    }
    groups.push({ ref: `tdfs:${d.id}`, master: d, members, optionLabel });
  }
  return groups;
}

const LABELS = { 'Weight/Volume': 'Size', 'Package Option': 'Pack' };
// ── Building shop rows ─────────────────────────────────────────────────────

const BRANDS = ['Reflex Plus', 'Reflex Care', 'Reflex', 'Spectrum', 'Trendline', 'Bonnie', 'King', 'Enjoy', 'New Dog', 'Proline', 'Identiphy'];
export function brandOf(name) {
  const n = name.replace(/^'|'/g, '');
  return BRANDS.find((b) => n.startsWith(b)) || '';
}

// "Reflex Puppy Food | Lamb & Rice (3kg, 10kg, 15kg)" → "Reflex Puppy Food – Lamb & Rice"
export function cleanName(name, hasVariants) {
  let n = name.replace(/\s+/g, ' ').trim();
  if (hasVariants) {
    n = n.replace(/\s*\((?=[^)]*\d\s*(kg|g|l|ml)\b)[^)]*\)\s*$/i, '');
    n = n.replace(/\s*\|\s*[\d.,\s]+(kg|g)[^|]*$/i, '');
    n = n.replace(/\s*\(KDINLW[^)]*\)/, ' (KDINLW)');
  }
  return n.replace(/\s*\|\s*/g, ' – ').replace(/\s{2,}/g, ' ').replace(/['’]New Dog['’]/, 'New Dog').trim();
}

export const slugify = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function classify(name, text) {
  const n = name.toLowerCase();
  const t = (text || '').toLowerCase();
  let kind = 'dry';
  if (/shampoo|conditioner/.test(n)) kind = 'shampoo';
  else if (/litter/.test(n)) kind = 'litter';
  else if (/collar/.test(n)) kind = 'collar';
  else if (/tag reader/.test(n)) kind = 'reader';
  else if (/animal id/.test(n)) kind = 'microchip';
  else if (/dentabone|cracker/.test(n)) kind = 'treat';
  else if (/canned|pouch/.test(n)) kind = 'wet';
  else if (/parrot|parakeet|canary|budgie|rabbit|rodent/.test(n)) kind = 'seed';
  let pet = 'Dog';
  if (/\bcat\b|kitten|litter/.test(n) || /persian|siamese|maine coon|british shorthair|scottish fold/.test(n)) pet = 'Cat';
  if (/parrot|parakeet|canary|budgie/.test(n)) pet = 'Bird';
  if (/rabbit|rodent/.test(n)) pet = 'Rabbit';
  if (kind === 'collar' || kind === 'microchip' || kind === 'reader') pet = 'All';
  if (kind === 'shampoo') pet = 'Dog';
  const category = { shampoo: 'Grooming', litter: 'Cleaning', collar: 'Accessories', reader: 'Accessories', microchip: 'Accessories' }[kind] || 'Food';
  const emoji = { Cat: '🐱', Bird: '🦜', Rabbit: '🐰' }[pet] || (kind === 'treat' ? '🦴' : kind === 'shampoo' ? '🧴' : kind === 'collar' ? '🦮' : kind === 'microchip' || kind === 'reader' ? '🏷️' : kind === 'litter' ? '🪣' : '🐶');
  // Life stage, breed size and age come from the name and the TDFS blurb.
  let stage = /puppy|kitten|junior/.test(n) ? (pet === 'Cat' ? 'kitten' : 'puppy') : /senior/.test(n) ? 'senior' : /mother & baby/.test(n) ? 'mother & baby' : (kind === 'dry' || kind === 'wet') ? 'adult' : '';
  if (/junior/.test(n)) stage = 'junior';
  const size = /x-small/.test(n) ? 'extra-small breed' : /small\/mini|mini\/medium|mini/.test(n) ? (/medium/.test(n) && !/small\/mini/.test(n) ? 'mini and medium breed' : 'small and mini breed') : /medium\/large/.test(n) ? 'medium and large breed' : /maxi|large breed/.test(n) ? 'large breed' : '';
  const breed = (n.match(/(german shepherd|golden retriever|french bulldog|pug|maltese|yorkshire terrier|pomeranian|poodle|scottish fold|maine coon|siamese|persian|british shorthair)/) || [])[1] || '';
  const ageM = t.match(/(?:from|over|between)?\s*\(?(\d+\s*(?:-|–|to)\s*\d+|\d+)\s*months?\s*old/) || t.match(/from\s+(\d+\s*-\s*\d+)\s*months/);
  const age = ageM ? ageM[1].replace(/\s*(?:-|–|to)\s*/, '–') : '';
  const tier = /ultra[- ]premium/.test(t) ? 'ultra-premium' : /super[- ]premium/.test(t) ? 'super-premium' : /premium/.test(t) ? 'premium' : '';
  const special = [];
  if (/sterili[sz]ed/.test(n)) special.push('sterilised');
  if (/urinary/.test(n)) special.push('urinary support');
  if (/hairball|indoor/.test(n)) special.push('hairball and indoor');
  if (/light/.test(n)) special.push('light / weight control');
  if (/derm|hypoallergenic/.test(n)) special.push('hypoallergenic');
  if (/sensitive/.test(n)) special.push('sensitive digestion');
  if (/skin/.test(n)) special.push('skin and coat');
  if (/high energy|active|hunting/.test(n)) special.push('high energy');
  if (/low grain/.test(n)) special.push('low grain');
  if (/slim/.test(n)) special.push('weight control');
  if (/fussy|choosy/.test(n)) special.push('fussy eaters');
  if (/gourmet|multicolour/.test(n)) special.push('multi-coloured kibble');
  const protein = (name.match(/(Lamb & Rice|Lamb, Rice & Vegetables|Beef & Rice|Chicken & Rice|Salmon & Rice|Salmon & Anchovy|Lamb & Blueberry|Lamb-Blueberry|Salmon, Anchovy & (?:Blueberry|Cranberry)|Salmon-Anchovy-Blueberry|Chicken, Turkey & Cranberry|Lamb|Beef|Chicken|Salmon|Fish)/) || [])[1] || '';
  const birds = (n.match(/parrot|parakeet|canary|budgie/) || [])[0];
  return { birds: birds ? { parrot: 'adult parrots', parakeet: 'parakeets', canary: 'canaries', budgie: 'budgies' }[birds] : '', kind, pet, category, emoji, stage, size, breed, age, tier, special, protein: protein.replace(/-/g, ' & ') };
}

// Benefits we mention when the TDFS blurb names the ingredient. The wording is
// ours, so the shop doesn't copy TDFS text.
const BENEFITS = [
  [/krill/, 'Krill, a natural source of omega-3 and glutamine for brain development and immunity'],
  [/l-carnitine|carnitine/, 'L-carnitine to help turn fat into energy and keep muscles lean'],
  [/omega|flaxseed|fish oil|phospholipid/, 'Omega-3 and omega-6 fatty acids for healthy skin and a glossy coat'],
  [/prebiotic|mos\b|xos\b|fos\b|oligosaccharide/, 'Prebiotics (MOS/FOS/XOS) that feed good gut bacteria for firm stools and better digestion'],
  [/yucca/, 'Yucca schidigera extract to reduce stool and litter-box odour'],
  [/beta-?glucan|citristim/, 'Beta-glucans and yeast that support a strong immune system'],
  [/whey/, 'Whey protein for great taste and muscle support'],
  [/yeast/, 'Brewer\'s yeast, rich in B vitamins, for healthy skin and fur'],
  [/biotin/, 'Biotin to strengthen hair, reduce shedding and add shine'],
  [/glucosamine|chondroitin/, 'Glucosamine and chondroitin to protect joints and cartilage'],
  [/taurine/, 'Taurine for heart and eye health'],
  [/aloe/, 'Aloe vera to soothe the skin and support its natural barrier'],
  [/algae/, 'Brown algae to help cut tartar build-up and freshen breath'],
  [/cranberr/, 'Cranberry to support urinary tract health'],
  [/blueberr/, 'Blueberry antioxidants for cell protection'],
  [/folic/, 'Folic acid for healthy red blood cells'],
  [/calcium/, 'Added calcium for strong bones and teeth'],
  [/antioxidant|vitamin e/, 'Natural antioxidants and vitamin E to support immunity'],
  [/digestib/, 'Highly digestible recipe that is gentle on the stomach'],
  [/vitamin|mineral/, 'Complete vitamins and minerals for balanced daily nutrition'],
];

const TIPS = {
  dry: [
    'Switch from the old food over 7 days, mixing a little more of the new food each day.',
    'Follow the feeding guide on the pack for your pet\'s weight, and split the daily amount into two or more meals.',
    'Always keep clean, fresh water available, especially in hot weather.',
    'Store the bag sealed in a cool, dry place away from direct sunlight.',
  ],
  wet: [
    'Serve on its own as a complete meal or mix with dry food for extra taste and moisture.',
    'Once opened, cover and refrigerate and use within 48 hours.',
    'Serve at room temperature and keep fresh water available.',
  ],
  treat: [
    'Give as a reward or for chewing time, alongside a complete diet.',
    'Supervise your dog while chewing and pick a size that suits your dog\'s mouth.',
    'Keep fresh water available.',
  ],
  seed: [
    'Fill the feeder daily and remove husks and old seed.',
    'Offer fresh fruit, greens and clean water alongside the mix.',
    'Store sealed in a cool, dry place.',
  ],
  shampoo: [
    'Wet the coat thoroughly with lukewarm water.',
    'Massage the shampoo into the coat down to the skin, avoiding the eyes.',
    'Leave for a few minutes, then rinse well and dry with a towel.',
    'Bath every 2–4 weeks, or as advised by your vet.',
  ],
  litter: [
    'Fill the litter tray to a depth of about 5–8 cm.',
    'Scoop out clumps and waste daily and top up with fresh litter.',
    'Empty and wash the tray completely every 2–3 weeks.',
  ],
};

const STAGE_WORD = { puppy: 'puppies', kitten: 'kittens', adult: 'adult', senior: 'senior', junior: 'junior dogs', 'mother & baby': 'pregnant and nursing cats and their kittens' };

function audience(c) {
  const animal = { Dog: 'dogs', Cat: 'cats', Bird: 'birds', Rabbit: 'rabbits and rodents', All: 'dogs and cats' }[c.pet];
  if (c.pet === 'Bird') return c.birds || 'pet birds';
  if (c.breed) return `${titleCase(c.breed)} ${c.stage === 'puppy' ? 'puppies' : c.stage === 'kitten' ? 'kittens' : c.pet === 'Cat' ? 'cats' : 'dogs'}`;
  if (c.stage === 'puppy' || c.stage === 'kitten') return `${c.size ? c.size + ' ' : ''}${STAGE_WORD[c.stage]}`;
  if (c.stage === 'mother & baby') return STAGE_WORD[c.stage];
  if (c.stage === 'junior') return `${c.size ? c.size + ' ' : ''}junior dogs`;
  return `${c.stage ? STAGE_WORD[c.stage] + ' ' : ''}${c.size ? c.size + ' ' : ''}${animal}`;
}
const titleCase = (s) => s.replace(/\b\w/g, (m) => m.toUpperCase());

// Our own HTML description: intro, benefits, who it's for, sizes, feeding/use
// tips and a short FAQ. It is shown as-is on the product page.
export function describe({ name, brand, c, text, values }) {
  const t = (text || '').toLowerCase();
  const who = audience(c);
  const brandLine = brand && brand !== 'Identiphy' ? `Made by ${brand} in Türkiye,` : '';
  const ageText = !c.age ? '' : c.age.includes('–') ? `${c.age} months` : `${c.age} months and older`;
  const formWord = { dry: 'dry food', wet: 'wet food', treat: 'dental chew', seed: 'seed mix', shampoo: 'shampoo', litter: 'cat litter', collar: 'collar', microchip: 'microchip ID', reader: 'microchip reader' }[c.kind];
  const p = [];
  const intro = {
    dry: `${name} is a complete and balanced${c.tier ? ' ' + c.tier : ''} dry food for ${who}${ageText ? ` (${ageText})` : ''}. ${brandLine ? brandLine + ' it is' : 'It is'} made${c.protein ? ` with ${c.protein.toLowerCase()} as a main protein source` : ''} to give your pet everything it needs every day${c.special.length ? `, in a ${c.special.join(', ')} formula` : ''}.`,
    wet: `${name} is a${c.tier ? ' ' + c.tier : ''} wet food for ${who}${ageText ? ` (${ageText})` : ''}. ${brandLine ? brandLine + ' it' : 'It'} gives your pet a tasty, moist meal that also helps with daily water intake${c.special.length ? `, in a ${c.special.join(', ')} recipe` : ''}.`,
    treat: c.pet === 'Bird' ? `${name} is a seed cracker treat for budgies and small parrots${/honey/i.test(name) ? ', baked with honey' : /fruit/i.test(name) ? ', with real fruit pieces' : ''}. Hang it in the cage to keep your bird busy pecking, as a tasty extra alongside its daily seed mix.` : `${name} is a dental chew that keeps your dog busy while it cleans the teeth and gums, cuts plaque and tartar, and satisfies the natural urge to chew. ${brandLine ? brandLine + ' it' : 'It'} is enriched with calcium.`,
    seed: `${name} is a complete feed for ${who}, a mix of carefully selected grains and seeds that pets love. ${brandLine ? brandLine + ' it' : 'It'} gives a varied, balanced diet every day.`,
    shampoo: `${name} is a gentle, pH-neutral dog shampoo that cleans the coat without drying out the skin. ${brandLine ? brandLine + ' it' : 'It'} leaves the coat soft, fresh and easy to brush.`,
    litter: `${name} is a ${/silica/i.test(name) ? 'silica crystal' : 'clumping bentonite'} cat litter that locks away moisture and odour fast and keeps dust low. ${brandLine ? brandLine + ' it' : 'It'} makes cleaning the litter tray quick and easy.`,
    collar: `${name} is an anti-bite neck collar with protective studs, available in different sizes and colours for dogs and cats.`,
    microchip: `${name} is an RFID pet microchip for permanent identification of dogs and cats in Nigeria. A vet implants it under the skin, and any compatible reader can scan your pet\'s unique number if it ever gets lost.`,
    reader: `${name} is a handheld scanner that reads pet microchips, so vets, shelters and breeders can identify dogs and cats quickly.`,
  }[c.kind];
  p.push(`<p>${esc(intro)}</p>`);

  const benefits = [];
  if (c.kind === 'treat' && c.pet === 'Bird') {
    benefits.push('Keeps birds busy and helps prevent boredom', 'Natural pecking keeps the beak in shape', 'Easy to hang in any cage');
  } else if (c.kind === 'dry' || c.kind === 'wet' || c.kind === 'seed' || c.kind === 'treat') {
    for (const [re, line] of BENEFITS) if (re.test(t) && benefits.length < 7) benefits.push(line);
    if (c.special.includes('sterilised')) benefits.unshift('Lower calorie, controlled-fat recipe for neutered and spayed pets');
    if (c.special.includes('urinary support')) benefits.unshift('Helps support a healthy urinary tract');
    if (c.special.includes('hairball and indoor')) benefits.unshift('Fibre blend that helps hairballs pass naturally');
    if (c.special.includes('hypoallergenic') || c.special.includes('sensitive digestion')) benefits.unshift('Gentle formula for pets with sensitive stomachs or skin');
    if (c.special.includes('high energy')) benefits.unshift('Extra energy and protein for active and working dogs');
    if (c.stage === 'puppy' || c.stage === 'kitten' || c.stage === 'junior') benefits.unshift('Supports healthy growth, strong bones and a developing immune system');
    if (c.breed) benefits.unshift(`Kibble size and nutrients tailored to the needs of the ${titleCase(c.breed)}`);
    const base = {
      dry: ['Complete and balanced nutrition, so no extra supplements are needed', 'Crunchy kibble that helps keep teeth clean', 'Great taste that pets look forward to'],
      wet: ['High moisture content to support hydration and kidney health', 'Soft, tasty texture that even fussy eaters enjoy', 'Complete and balanced, as a full meal or a topper for dry food'],
      seed: ['Varied mix of grains and seeds for balanced nutrition', 'Encourages natural foraging behaviour'],
      treat: ['Natural chewing helps relieve boredom and stress'],
    }[c.kind] || [];
    for (const b of base) if (benefits.length < 8) benefits.push(b);
  } else if (c.kind === 'shampoo') {
    const map = [[/macadamia/, 'Macadamia oil to moisturise, detangle and add shine to long coats'], [/aloe/, 'Aloe vera to calm and soothe sensitive skin'], [/\boat/, 'Oatmeal to relieve dry, itchy skin'], [/biotin/, 'Biotin for strong, healthy hair'], [/wheat germ/, 'Wheat germ oil, mild enough for puppies'], [/flea|tick|repell/, 'Natural repellent ingredients that help keep fleas and ticks away'], [/dandruff/, 'Helps clear flakes and dandruff'], [/detangl|conditioner/, 'Conditions and detangles for easy brushing'], [/white/, 'Brightens and enhances white coats'], [/brown/, 'Deepens and enriches brown coats'], [/colou?r enhanc/, 'Brings out the natural colour of the coat'], [/moistur/, 'Deep moisturising for dry coats'], [/glycerin/, 'Natural glycerin to keep skin hydrated']];
    for (const [re, line] of map) if (re.test(t + ' ' + name.toLowerCase()) && !benefits.includes(line)) benefits.push(line);
    benefits.push('pH-neutral formula that respects your dog\'s skin');
  } else if (c.kind === 'litter') {
    benefits.push('Strong, fast clumping for easy scooping', 'Excellent odour control', 'Low dust for a cleaner home', 'Natural material');
    if (/marseille/i.test(name)) benefits.push('Fresh Marseille soap scent');
  } else if (c.kind === 'collar') {
    benefits.push('Protective studs discourage biting at the neck', 'Several sizes for small to large pets', 'Adjustable fit');
  } else if (c.kind === 'microchip') {
    benefits.push('Permanent ID that cannot fall off like a tag', 'Works with standard pet microchip readers', 'Packs for pet owners and for vets or breeders');
  } else if (c.kind === 'reader') {
    benefits.push('Reads pet microchips in seconds', 'Portable, handheld design', 'Ideal for vets, shelters, breeders and kennels');
  }
  if (benefits.length) p.push(`<h2>Key benefits</h2><ul>${benefits.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`);

  if (c.kind === 'dry' || c.kind === 'wet') {
    const facts = [`<li><strong>Suitable for:</strong> ${esc(who)}${c.age ? ` (${esc(ageText)})` : ''}</li>`];
    if (c.protein) facts.push(`<li><strong>Main protein:</strong> ${esc(c.protein)}</li>`);
    if (c.tier) facts.push(`<li><strong>Quality:</strong> ${esc(c.tier)}</li>`);
    facts.push(`<li><strong>Brand:</strong> ${esc(brand || 'TDFS')}</li>`);
    p.push(`<h2>Who it's for</h2><ul>${facts.join('')}</ul>`);
  }
  if (values && values.length > 1) p.push(`<h2>Available options</h2><p>${values.map(esc).join(', ')}. Pick your option above to see its price.</p>`);

  const tips = c.kind === 'treat' && c.pet === 'Bird' ? TIPS.seed : TIPS[c.kind];
  if (tips) p.push(`<h2>${c.kind === 'shampoo' || c.kind === 'litter' ? 'How to use' : 'Feeding tips'}</h2><ul>${tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);

  const faq = [
    [`How much is ${name} in Nigeria?`, `The current price is shown on this page and is updated every week. Order online at PuppyPlace.ng and pay securely.`],
    ['Do you deliver?', 'Yes. We deliver to Lagos, Abuja, Port Harcourt, Ibadan and other cities across Nigeria.'],
  ];
  if (c.kind === 'dry') faq.splice(1, 0, [`Is ${brand || 'this food'} good for ${who}?`, `Yes. It is a complete and balanced ${formWord} made for ${who}, so it can be fed every day without extra supplements.`]);
  p.push(`<h2>Frequently asked questions</h2>${faq.map(([q, a]) => `<p><strong>${esc(q)}</strong><br>${esc(a)}</p>`).join('')}`);
  return p.join('\n');
}

// Images worth showing: the product shots, not TDFS's generic icon tiles.
export function productPhotos(images) {
  const shots = images.filter((u) => !/ICONS/i.test(decodeURIComponent(u)));
  return (shots.length ? shots : images.slice(0, 1)).slice(0, 4);
}
