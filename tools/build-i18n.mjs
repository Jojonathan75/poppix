// Génère une page par langue à partir de src/template.html et src/i18n/*.json.
// Usage : node tools/build-i18n.mjs
// L'anglais est à la racine (site/index.html), les autres langues dans site/<code>/index.html.
import fs from 'node:fs';
import path from 'node:path';
import { LANDINGS, loadLandingTexts, landingLangs, landingSection, faqSection, faqLd, ldScript, moreToolsSection, videoSection, videoPlayer, videoLd } from './seo.mjs';

// ======= À RÉGLER =======
const BRAND = 'Poppix';                        // nom du site
const SITE_URL = 'https://poppix.app';  // adresse finale du site, sans / à la fin
const SOURCE_URL = 'https://github.com/Jojonathan75/poppix';                        // lien du dépôt GitHub public (obligatoire pour la licence AGPL)
// Ordre d'affichage dans le menu des langues
const ORDER = ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'ar', 'hi', 'zh', 'ja', 'ko', 'ru', 'tr', 'id'];
const RTL = new Set(['ar', 'he', 'fa', 'ur']);
const HREFLANG = { zh: 'zh-Hans' };
// Dossier des guides par langue (les autres langues renvoient aux guides anglais)
const GUIDES_DIR = { en: 'guides/', fr: 'fr/guides/', es: 'es/guias/', de: 'de/ratgeber/', pt: 'pt/guias/' };
// Langues indexées par Google (contenu complet + guides). Les autres langues restent accessibles depuis le menu,
// mais en noindex, hors plan du site et hors hreflang, tant que leurs traductions n'ont pas été relues par des natifs.
const INDEXED = new Set(['en', 'es', 'fr', 'de', 'pt']);
// ========================

const tpl = fs.readFileSync('src/template.html', 'utf8');
const dicts = {};
for (const code of ORDER) dicts[code] = JSON.parse(fs.readFileSync(`src/i18n/${code}.json`, 'utf8'));
// Textes des outils de compression (src/i18n/tools/) : fusionnés avec ceux de la page principale
for (const code of ORDER) {
  const f = `src/i18n/tools/${code}.json`;
  dicts[code] = { ...dicts[code], ...(fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}) };
}
const en = dicts.en;

// Contrôle : toutes les clés anglaises doivent exister partout
for (const code of ORDER) {
  const missing = Object.keys(en).filter(k => !(k in dicts[code]));
  if (missing.length) console.warn(`[${code}] clés manquantes :`, missing.join(', '));
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const urlFor = (code) => code === 'en' ? `${SITE_URL}/` : `${SITE_URL}/${code}/`;

const nonEn = ORDER.filter(c => c !== 'en');
// Redirection de la première visite (page anglaise) vers la langue du navigateur, si la page existe dans cette langue
const redirectTo = (langs, target) => `<script>(function(){try{var L=${JSON.stringify(langs.filter(c => c !== 'en'))},s=localStorage.getItem('lang');if(s){if(L.indexOf(s)>-1)location.replace(${target});return}var p=navigator.languages||[navigator.language||''];for(var i=0;i<p.length;i++){var c=String(p[i]).slice(0,2).toLowerCase();if(c==='en')return;if(L.indexOf(c)>-1){s=c;location.replace(${target});return}}}catch(e){}})()</script>`;
const altLinks = (langs, url) => langs.map(c => `  <link rel="alternate" hreflang="${HREFLANG[c] || c}" href="${url(c)}">`).join('\n')
  + (langs.includes('en') ? `\n  <link rel="alternate" hreflang="x-default" href="${url('en')}">` : '');

const LTEXTS = loadLandingTexts(ORDER);

// ======= Accueil : guides à la une + « bon à savoir » (contenu éditorial sous l'outil) =======
// Les guides sont lus dans l'index des guides de la langue (src/pages/<GUIDES_DIR>/index.html), la vignette est
// la première illustration {{fig …}} du guide. Textes de la section : src/i18n/home/<code>.json.
const FEATURED = [0, 2, 4, 7, 8, 13]; // positions dans l'index (profil, flou, vente, YouTube, logo, sans envoi)
function homeGuides(code, base) {
  const dir = GUIDES_DIR[code];
  const tf = `src/i18n/home/${code}.json`;
  if (!dir || !fs.existsSync(tf)) return '';
  const T = JSON.parse(fs.readFileSync(tf, 'utf8'));
  const idx = fs.readFileSync(`src/pages/${dir}index.html`, 'utf8');
  const items = [...idx.matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><p>([^<]+)<\/p><\/li>/g)].map(m => ({ href: m[1], title: m[2], desc: m[3] }));
  const cards = FEATURED.map(i => items[i]).filter(Boolean).map(g => {
    const src = fs.readFileSync(`src/pages/${dir}${g.href}`, 'utf8');
    const fig = src.match(/\{\{fig ([^|}]+)\|([^|}]+)/);
    const img = fig ? `<img src="${base}assets/guides/${fig[1].trim()}.webp" alt="" width="320" height="200" loading="lazy" decoding="async">` : '';
    return `        <a class="guide-card" href="${base}${dir}${g.href}">${img}<strong>${esc(g.title)}</strong><span>${esc(g.desc)}</span></a>`;
  }).join('\n');
  return `    <section class="home-guides" id="guides">
      <h2 class="section-title">${esc(T.guides_h)}</h2>
      <p class="home-lead">${esc(T.guides_lead)}</p>
      <div class="guide-cards">
${cards}
      </div>
      <p class="landing-guide"><a href="${base}${dir}">${esc(T.guides_all)} →</a></p>
    </section>
    <section class="home-notes">
      <h2 class="section-title">${esc(T.notes_h)}</h2>
${T.notes.map(([h, p]) => `      <h3>${esc(h)}</h3>\n      <p>${esc(p)}</p>`).join('\n')}
    </section>`;
}

// Page de l'éditeur de détourage : accueil (slug vide) ou page d'atterrissage (slug = nom du dossier)
function renderMain(code, { slug = '', L = null, preset = '', langs = ORDER, guide = null } = {}) {
  const d = { ...en, ...dicts[code] };
  const ui = { ...(LTEXTS.en._ui || {}), ...(LTEXTS[code]._ui || {}) };
  const base = (code === 'en' ? '' : '../') + (slug ? '../' : '');
  const home = slug ? '../' : '';
  const url = (c) => `${SITE_URL}/${c === 'en' ? '' : c + '/'}${slug ? slug + '/' : ''}`;
  const options = ORDER.map(c => `<option value="${c}"${c === code ? ' selected' : ''}>${esc(dicts[c]._name)}</option>`).join('');
  const langselect = `<label class="lang-select"><span class="sr-only">${esc(d.lang_label)}</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><select id="lang" data-base="${base}" data-slug="${slug}" data-langs="${langs.join(',')}">${options}</select></label>`;
  const jsKeys = Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith('js_') || k.startsWith('dl_') || k.startsWith('bg_')));
  const over = L ? {
    meta_title: L.meta_title, meta_desc: L.meta_desc, hero_eyebrow: L.eyebrow, hero_h1a: L.h1a, hero_h1b: L.h1b, hero_lead: L.lead,
  } : {};
  const dd = { ...d, ...over };
  const faqItems = L ? [...L.faq, [d.q1, d.a1], [d.q2, d.a2]] : [1, 2, 3, 4, 5].map(i => [d[`q${i}`], d[`a${i}`]]);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: L ? `${BRAND} · ${L.name}` : BRAND, url: url(code), applicationCategory: 'MultimediaApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript and WebAssembly', inLanguage: code, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: dd.meta_desc },
    faqLd(faqItems),
    videoLd('bg', SITE_URL),
  ];
  if (!slug) ld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND, url: url(code), inLanguage: code }, { '@context': 'https://schema.org', '@type': 'Organization', name: BRAND, url: `${SITE_URL}/`, logo: `${SITE_URL}/assets/icon-512.png` });
  else ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: BRAND, item: urlFor(code) }, { '@type': 'ListItem', position: 2, name: L.name, item: url(code) }] });
  const guideHref = guide && (guide[code] ? base + guide[code] : null);
  const vars = {
    lang: code, dir: RTL.has(code) ? 'rtl' : 'ltr', brand: esc(BRAND), base, home, site_url: SITE_URL, guides: base + (GUIDES_DIR[code] || GUIDES_DIR.en),
    canonical: url(code), alternates: INDEXED.has(code) ? altLinks(langs.filter(c => INDEXED.has(c)), url) : '', jsonld: ldScript(ld), preset,
    redirect: code === 'en' ? redirectTo(langs.filter(c => INDEXED.has(c)), slug ? `'../'+s+'/${slug}/'` : `s+'/'`) : '', langselect,
    robots: INDEXED.has(code) ? '' : '\n  <meta name="robots" content="noindex, follow">',
    homeguides: slug ? '' : homeGuides(code, base),
    landing: L ? landingSection(L, ui, guideHref) : '',
    video: videoSection('bg', code, base),
    faq: faqSection(d.faq_title, faqItems),
    moretools: moreToolsSection({ code, d, texts: LTEXTS, current: slug, rootRel: home, ORDER }),
    i18njson: JSON.stringify(jsKeys).replace(/</g, '\\u003c'),
  };
  const html = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (k in vars) return vars[k];
    if (k in dd) return esc(dd[k]);
    console.warn(`[${code}] clé inconnue dans le modèle : ${k}`);
    return k;
  });
  const out = `site/${code === 'en' ? '' : code + '/'}${slug ? slug + '/' : ''}index.html`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}

// Accueil dans chaque langue
for (const code of ORDER) renderMain(code);
const SITEMAP = [{ url: urlFor, langs: ORDER.filter(c => INDEXED.has(c)) }];

// Pages d'atterrissage « détourage » (fond transparent, fond blanc…)
for (const Ld of LANDINGS.filter(l => l.kind === 'bg')) {
  const langs = landingLangs(LTEXTS, ORDER, Ld.slug);
  for (const code of langs) renderMain(code, { slug: Ld.slug, L: LTEXTS[code][Ld.slug], preset: Ld.preset, langs, guide: Ld.guide });
  SITEMAP.push({ url: (c) => `${SITE_URL}/${c === 'en' ? '' : c + '/'}${Ld.slug}/`, langs: langs.filter(c => INDEXED.has(c)) });
}
console.log(`OK : ${LANDINGS.filter(l => l.kind === 'bg').length} pages d'atterrissage « détourage »`);

// Pages des outils (compression d'images, de PDF) : une page par outil et par langue
SITEMAP.push(...await import('./build-tools.mjs').then(m => m.buildTools({ ORDER, RTL, HREFLANG, dicts, BRAND, SITE_URL, esc, LTEXTS, INDEXED, GUIDES_DIR })));

// Plan du site pour Google
const sitemapGroup = ({ url, langs }) => langs.map(c => `  <url><loc>${url(c)}</loc>\n${langs.map(a => `    <xhtml:link rel="alternate" hreflang="${HREFLANG[a] || a}" href="${url(a)}"/>`).join('\n')}${langs.includes('en') ? `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${url('en')}"/>` : ''}\n  </url>`).join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${SITEMAP.map(sitemapGroup).join('\n')}
</urlset>
`;
fs.writeFileSync('site/sitemap.xml', sitemap);
fs.writeFileSync('site/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);

// ======= Pages annexes (src/pages/**.html) =======
// Chaque fichier commence par un commentaire JSON :
//   <!--{"title":"…","lang":"en","desc":"…","noindex":false,"alt":{"fr":"fr/guides/x.html","es":"es/guias/x.html"}}-->
// « alt » liste les autres versions linguistiques : balises hreflang (+ x-default vers l'anglais) et plan du site.
// Le reste du fichier est le contenu de la page (sans <html>, <head>, en-tête ni pied de page).
const FOOT = {
  en: [['about.html', 'About'], ['guides/', 'Guides'], ['contact.html', 'Contact'], ['terms.html', 'Terms of use'], ['privacy.html', 'Privacy'], ['cookies.html', 'Cookies'], ['legal.html', 'Legal notice'], ['licenses.html', 'Licenses']],
  fr: [['about.html', 'À propos'], ['fr/guides/', 'Guides'], ['contact.html', 'Contact'], ['terms.html', 'CGU'], ['privacy.html', 'Confidentialité'], ['cookies.html', 'Cookies'], ['legal.html', 'Mentions légales'], ['licenses.html', 'Licences']],
};
// Pour les autres langues de guides, le pied de page reprend les libellés de src/i18n/<code>.json
for (const code of ['es', 'de', 'pt']) {
  const d = dicts[code];
  FOOT[code] = [['about.html', d.foot_about], [GUIDES_DIR[code], d.foot_guides], ['contact.html', d.foot_contact], ['terms.html', d.foot_terms], ['privacy.html', d.foot_privacy], ['cookies.html', d.foot_cookies], ['legal.html', d.foot_legal], ['licenses.html', d.foot_licenses]];
}
const CTA = { en: 'Remove a background', fr: 'Détourer une image', es: 'Quitar el fondo', de: 'Hintergrund entfernen', pt: 'Remover o fundo' };
// Illustrations des guides : {{fig nom | texte alternatif | légende}} → <figure> avec l'image site/assets/guides/nom.webp
// (largeur et hauteur lues dans le fichier WebP, pour éviter les décalages de mise en page)
function webpSize(file) {
  const b = fs.readFileSync(file);
  const type = b.toString('ascii', 12, 16);
  if (type === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (type === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
const figure = (base) => (_, name, alt, cap) => {
  const file = `site/assets/guides/${name.trim()}.webp`;
  if (!fs.existsSync(file)) throw new Error(`Image de guide introuvable : ${file}`);
  const [w, h] = webpSize(file);
  return `<figure><img src="${base}assets/guides/${name.trim()}.webp" width="${w}" height="${h}" alt="${esc(alt.trim())}" loading="lazy" decoding="async">${cap && cap.trim() ? `<figcaption>${cap.trim()}</figcaption>` : ''}</figure>`;
};
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const pages = [];
for (const src of walk('src/pages').filter(f => f.endsWith('.html'))) {
  const rel = path.relative('src/pages', src).split(path.sep).join('/');
  const raw = fs.readFileSync(src, 'utf8');
  const m = raw.match(/^<!--(\{[\s\S]*?\})-->\s*/);
  if (!m) { console.warn('Page sans en-tête JSON :', rel); continue; }
  const meta = JSON.parse(m[1]);
  const body = raw.slice(m[0].length);
  const lang = meta.lang || 'en';
  const base = '../'.repeat(rel.split('/').length - 1);
  const urlOf = (r) => `${SITE_URL}/${r.replace(/index\.html$/, '')}`;
  const altMap = meta.alt ? { [lang]: rel, ...meta.alt } : null;
  const alts = altMap ? Object.entries(altMap).map(([l, r]) => `<link rel="alternate" hreflang="${l}" href="${urlOf(r)}">`).join('')
    + (altMap.en ? `<link rel="alternate" hreflang="x-default" href="${urlOf(altMap.en)}">` : '') : '';
  const foot = (FOOT[lang] || FOOT.en).map(([h, t]) => `<a href="${base}${h}">${esc(t)}</a>`).join('');
  const home = lang === 'en' ? `${base}` : `${base}${lang}/`;
  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)} · ${esc(BRAND)}</title>${meta.desc ? `<meta name="description" content="${esc(meta.desc)}">` : ''}${meta.noindex ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${urlOf(rel)}">${alts}
<link rel="icon" href="${base}favicon.ico" sizes="any"><link rel="icon" href="${base}assets/favicon-32.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="${base}assets/apple-touch-icon.png">
<link rel="stylesheet" href="${base}assets/styles.css"></head>
<body><header class="site-header"><a class="brand" href="${home}"><img class="brand-logo" src="${base}assets/logo-40.png" srcset="${base}assets/logo-80.png 2x" width="43" height="40" alt=""><span class="brand-name">${esc(BRAND)}</span></a><a class="btn btn-primary btn-sm page-cta" href="${home}">${esc(CTA[lang] || CTA.en)}</a></header>
<main class="legal">
${body.replace(/\{\{fig ([^|}]+)\|([^|}]+)(?:\|([^}]*))?\}\}/g, figure(base)).replace(/\{\{video (\w+)\}\}/g, (_, k) => videoPlayer(k, lang, base)).replace(/\{\{brand\}\}/g, esc(BRAND)).replace(/\{\{base\}\}/g, base).replace(/\{\{source\}\}/g, `<a href="${esc(SOURCE_URL)}">${esc(SOURCE_URL)}</a>`)}
</main>
<footer class="site-footer"><p>© ${new Date().getFullYear()} ${esc(BRAND)}</p><nav>${foot}</nav><a class="alt-badge" href="https://alternativeto.net/software/poppix/about/?utm_source=badge&amp;utm_medium=referral" target="_blank" rel="noopener"><img src="https://alternativeto.net/static/badges/badge-compact-color.svg" alt="Poppix | AlternativeTo" width="124" height="40" loading="lazy"></a></footer>
</body></html>
`;
  fs.mkdirSync(path.dirname(`site/${rel}`), { recursive: true });
  fs.writeFileSync(`site/${rel}`, html);
  if (!meta.noindex) pages.push({ loc: urlOf(rel), alts: altMap ? Object.entries(altMap).map(([l, r]) => [l, urlOf(r)]) : [] });
}
// Ajoute les pages indexables au plan du site
if (pages.length) {
  const sm = fs.readFileSync('site/sitemap.xml', 'utf8').replace('</urlset>', pages.map(({ loc, alts }) => `  <url><loc>${loc}</loc>${alts.map(([l, u]) => `\n    <xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`).join('')}${alts.some(([l]) => l === 'en') ? `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${alts.find(([l]) => l === 'en')[1]}"/>\n  ` : (alts.length ? '\n  ' : '')}</url>`).join('\n') + '\n</urlset>');
  fs.writeFileSync('site/sitemap.xml', sm);
}

// ads.txt (Google AdSense) : mettre l'identifiant d'éditeur « pub-… » une fois le compte AdSense créé
const ADSENSE_PUB = 'pub-8431223760130789';
fs.writeFileSync('site/ads.txt', ADSENSE_PUB
  ? `google.com, ${ADSENSE_PUB}, DIRECT, f08c47fec0942fa0\n`
  : '# À compléter : google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0\n');

console.log(`OK : ${ORDER.length} langues générées pour ${BRAND}`);

// Manifeste pour l'icône sur l'écran d'accueil des téléphones
fs.writeFileSync('site/site.webmanifest', JSON.stringify({
  name: BRAND, short_name: BRAND, start_url: '/', display: 'standalone',
  background_color: '#fffaf3', theme_color: '#ff7a1a',
  icons: [
    { src: '/assets/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/assets/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
}, null, 2) + '\n');

// ======= Google Search Console et Bing Webmaster Tools =======
// Inutile si le site est validé par DNS (propriété « Domaine », recommandé avec Cloudflare).
// Sinon, coller ici le code donné par Google (balise meta « google-site-verification », la partie content="…")
// et/ou par Bing (balise meta « msvalidate.01 »), puis relancer ce script et pousser.
const GOOGLE_SITE_VERIFICATION = '';
const BING_SITE_VERIFICATION = '';
{
  const tags = (GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${esc(GOOGLE_SITE_VERIFICATION)}">\n` : '')
    + (BING_SITE_VERIFICATION ? `<meta name="msvalidate.01" content="${esc(BING_SITE_VERIFICATION)}">\n` : '');
  if (tags) {
    const h = fs.readFileSync('site/index.html', 'utf8');
    fs.writeFileSync('site/index.html', h.replace('</head>', tags + '</head>'));
    console.log('Balises de vérification Google / Bing ajoutées à la page d\'accueil');
  }
}

// ======= Google AdSense : code de validation dans le <head> de toutes les pages =======
if (ADSENSE_PUB) {
  const snippet = `<meta name="google-adsense-account" content="ca-${ADSENSE_PUB}">\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${ADSENSE_PUB}" crossorigin="anonymous"></script>\n`;
  const walkSite = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walkSite(path.join(d, e.name)) : [path.join(d, e.name)]);
  let n = 0;
  for (const f of walkSite('site').filter(f => f.endsWith('.html'))) {
    const h = fs.readFileSync(f, 'utf8');
    if (h.includes('google-adsense-account') || !h.includes('</head>')) continue;
    fs.writeFileSync(f, h.replace('</head>', snippet + '</head>'));
    n++;
  }
  console.log(`AdSense ajouté à ${n} pages`);
}

// ======= Adresses propres (sans « .html ») =======
// Cloudflare Pages redirige /page.html vers /page (redirection 308) et /dossier/index.html vers /dossier/.
// Si le plan du site, les balises canonical/hreflang ou les liens internes pointent vers la version en .html,
// Google tombe sur une redirection et classe la page en « Page avec redirection » au lieu de l'indexer.
// On réécrit donc toutes les adresses internes vers leur forme finale, dans les pages et dans sitemap.xml.
{
  const clean = (u) => {
    const m = u.match(/^([^?#]*?)(index)?\.html([?#].*)?$/);
    if (!m) return u;
    if (m[2]) return (m[1] || './') + (m[3] || '');   // …/index.html → …/
    return m[1] + (m[3] || '');                       // …/page.html → …/page
  };
  const isInternal = (u) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u) || u.startsWith(SITE_URL + '/');
  const fix = (h) => h
    .replace(/\b(href|content)="([^"]*)"/g, (all, a, u) => (isInternal(u) ? `${a}="${clean(u)}"` : all))
    .replace(new RegExp(SITE_URL.replace(/[.]/g, '\\.') + '/[^"\'\\s<>]*\\.html(?=["\'\\s<>#?])', 'g'), clean);
  const walkSite = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walkSite(path.join(d, e.name)) : [path.join(d, e.name)]);
  let n = 0;
  for (const f of [...walkSite('site').filter(f => f.endsWith('.html')), 'site/sitemap.xml']) {
    const h = fs.readFileSync(f, 'utf8');
    const out = fix(h);
    if (out !== h) { fs.writeFileSync(f, out); n++; }
  }
  console.log(`Adresses sans .html : ${n} fichiers mis à jour`);
}
