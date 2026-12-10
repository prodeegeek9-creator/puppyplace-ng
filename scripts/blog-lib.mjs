// Shared helpers for the static blog: reading post files and turning Markdown
// into HTML. Used by build-blog.mjs (runs before every deploy) and
// import-blog.mjs (one-off import of the old Supabase posts).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

export const POST_SLUG = /^[a-z0-9][a-z0-9-]{0,159}$/;

// Front matter keys a post may set. Everything else in the header is an error,
// so a typo ("tittle:") fails the build instead of silently dropping a field.
export const FIELDS = [
  'title', 'category', 'excerpt', 'meta_title', 'meta_description', 'focus_keyword',
  'author', 'published_at', 'updated_at', 'read_time', 'featured_image', 'emoji',
  'bg_color', 'cat_color', 'id', 'draft',
];

/* ── FRONT MATTER ────────────────────────────────────────────────────────
 * A post file starts with a header between two "---" lines:
 *   ---
 *   title: How to deworm a puppy at home
 *   published_at: 2026-12-10
 *   ---
 * One "key: value" per line. A value may be wrapped in double quotes (JSON
 * string rules) when it has a leading/trailing space or a colon you want kept.
 */
export function parseFrontMatter(text, file) {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) throw new Error(`${file}: missing the --- header at the top`);
  const meta = {};
  m[1].split('\n').forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const kv = line.match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) throw new Error(`${file}: header line ${i + 2} is not "key: value": ${line}`);
    const [, key, raw] = kv;
    if (!FIELDS.includes(key)) throw new Error(`${file}: unknown header field "${key}"`);
    let v = raw.trim();
    if (v.startsWith('"')) {
      try { v = JSON.parse(v); } catch { throw new Error(`${file}: bad quoted value for ${key}`); }
    }
    meta[key] = v;
  });
  return { meta, body: src.slice(m[0].length) };
}

export function frontMatterLine(key, value) {
  const s = String(value);
  const plain = s === s.trim() && !/[\n"#]/.test(s) && !s.startsWith("'") && s !== '';
  return `${key}: ${plain ? s : JSON.stringify(s)}`;
}

/* ── MARKDOWN ────────────────────────────────────────────────────────────
 * A small Markdown converter, enough for blog posts: headings, paragraphs,
 * **bold**, *italic*, `code`, [links](url), ![images](url), - and 1. lists,
 * > quotes, --- rules and | tables |. A block that starts with an HTML tag is
 * copied as it is, so anything Markdown can't say can be written in HTML.
 */
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escHtml(s).replace(/"/g, '&quot;');

function safeUrl(u) {
  const url = u.trim();
  return /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(url) ? url : '#';
}

export function inline(text) {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => { codes.push(`<code>${escHtml(c)}</code>`); return `\u0000${codes.length - 1}\u0000`; });
  // Keep inline HTML tags (e.g. <br>, <span>) as written; escape stray < and &
  s = s.replace(/&(?![a-z]+;|#\d+;|#x[0-9a-f]+;)/gi, '&amp;').replace(/<(?![a-z/!])/gi, '&lt;');
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, src, title) =>
    `<img src="${escAttr(safeUrl(src))}" alt="${escAttr(alt)}"${title ? ` title="${escAttr(title)}"` : ''} loading="lazy"/>`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const h = safeUrl(href);
    const ext = /^https?:\/\//i.test(h) && !/^https?:\/\/(www\.)?puppyplace\.ng/i.test(h);
    return `<a href="${escAttr(h)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>').replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[i]);
}

export function slugifyHeading(t) {
  return t.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

export function markdownToHtml(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  const isBlank = (l) => !l || !l.trim();
  const startsBlock = (l) => /^(#{1,6}\s|>\s?|[-*+]\s+|\d+[.)]\s+|\|.*\||<[a-z!/]|(-{3,}|\*{3,}|_{3,})\s*$)/i.test(l.trim());
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (isBlank(line)) { i++; continue; }
    let m;
    if ((m = t.match(/^(#{1,6})\s+(.*?)\s*#*$/))) {
      const lvl = Math.max(2, m[1].length); // the page title is the only <h1>
      out.push(`<h${lvl} id="${slugifyHeading(m[2])}">${inline(m[2])}</h${lvl}>`);
      i++; continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { out.push('<hr/>'); i++; continue; }
    if (/^<[a-z!/]/i.test(t)) { // raw HTML block, up to the next blank line
      const buf = [];
      while (i < lines.length && !isBlank(lines[i])) buf.push(lines[i++]);
      out.push(buf.join('\n'));
      continue;
    }
    if (t.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) buf.push(lines[i++].trim().replace(/^>\s?/, ''));
      out.push(`<blockquote>${markdownToHtml(buf.join('\n'))}</blockquote>`);
      continue;
    }
    if (/^[-*+]\s+/.test(t) || /^\d+[.)]\s+/.test(t)) {
      const ordered = /^\d/.test(t);
      const re = ordered ? /^\d+[.)]\s+/ : /^[-*+]\s+/;
      const items = [];
      while (i < lines.length && !isBlank(lines[i])) {
        const l = lines[i].trim();
        if (re.test(l)) items.push(l.replace(re, ''));
        else if (items.length && !startsBlock(lines[i])) items[items.length - 1] += ' ' + l; // wrapped item
        else break;
        i++;
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (t.startsWith('|') && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1].trim())) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(lines[i]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    const buf = [];
    while (i < lines.length && !isBlank(lines[i]) && (buf.length === 0 || !startsBlock(lines[i]))) buf.push(lines[i++].trim());
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

/* ── POSTS ───────────────────────────────────────────────────────────────── */
export function wordCount(html) {
  return String(html).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

// Every post in dir, newest first, as the rows the Worker renders.
export function loadPosts(dir) {
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir).filter((f) => /\.(md|html)$/.test(f) && !f.startsWith('_')).sort();
  const posts = [];
  const seen = new Map();
  for (const f of files) {
    const slug = basename(f, extname(f));
    if (!POST_SLUG.test(slug)) throw new Error(`${f}: file names must be lower-case letters, numbers and dashes`);
    if (seen.has(slug)) throw new Error(`${f}: same slug as ${seen.get(slug)}`);
    seen.set(slug, f);
    const { meta, body } = parseFrontMatter(readFileSync(join(dir, f), 'utf8'), f);
    if (!meta.title) throw new Error(`${f}: needs a title`);
    if (!meta.published_at || Number.isNaN(Date.parse(meta.published_at))) throw new Error(`${f}: needs a published_at date (YYYY-MM-DD)`);
    if (String(meta.draft) === 'true') continue;
    const content = extname(f) === '.md' ? markdownToHtml(body) : body.trim();
    const iso = (d) => (d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T08:00:00+01:00` : d).toISOString() : null);
    posts.push({
      id: meta.id || slug,
      slug,
      title: meta.title,
      category: meta.category || null,
      cat_color: meta.cat_color || null,
      emoji: meta.emoji || null,
      bg_color: meta.bg_color || null,
      excerpt: meta.excerpt || null,
      author: meta.author || null,
      published_at: iso(meta.published_at),
      updated_at: iso(meta.updated_at) || iso(meta.published_at),
      read_time: Number(meta.read_time) || Math.max(1, Math.round(wordCount(content) / 200)),
      featured_image: meta.featured_image || null,
      meta_title: meta.meta_title || null,
      meta_description: meta.meta_description || null,
      focus_keyword: meta.focus_keyword || null,
      content,
    });
  }
  return posts.sort((a, b) => (b.published_at > a.published_at ? 1 : b.published_at < a.published_at ? -1 : a.slug.localeCompare(b.slug)));
}
