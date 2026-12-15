// Génère les pages des outils (compression d'images et de PDF) dans toutes les langues.
// Appelé automatiquement par tools/build-i18n.mjs : il n'y a rien à lancer à part.
// Anglais : site/<outil>/index.html ; autres langues : site/<code>/<outil>/index.html
import fs from 'node:fs';
import path from 'node:path';
import { LANDINGS, landingLangs, landingSection, faqSection, faqLd, ldScript, moreToolsSection, videoSection, videoLd } from './seo.mjs';

export const TOOLS = [
  { slug: 'compress-image', tpl: 'src/tools/compress-image.html', key: 'ci', nav: 'nav_compress_img', desc: 'tool_img_d', video: 'ci' },
  { slug: 'compress-pdf', tpl: 'src/tools/compress-pdf.html', key: 'cp', nav: 'nav_compress_pdf', desc: 'tool_pdf_d', video: 'cp' },
];

export function buildTools({ ORDER, RTL, HREFLANG, dicts, BRAND, SITE_URL, esc, LTEXTS, INDEXED, GUIDES_DIR }) {
  const en = dicts.en;
  const nonEn = ORDER.filter(c => c !== 'en');
  const urls = [];

  // Outils de base + pages d'atterrissage construites sur le compresseur d'images (JPEG, PNG, WebP)
  const pages = [
    ...TOOLS.map(t => ({ ...t, langs: ORDER })),
    ...LANDINGS.filter(l => l.kind === 'ci').map(l => ({ slug: l.slug, tpl: 'src/tools/compress-image.html', key: 'ci', nav: 'nav_compress_img', video: 'ci', fmt: l.preset, landing: true, parent: 'compress-image', langs: landingLangs(LTEXTS, ORDER, l.slug) })),
  ];
  for (const tool of pages) {
    const tpl = fs.readFileSync(tool.tpl, 'utf8');
    const langs = tool.langs;
    const urlFor = (code) => code === 'en' ? `${SITE_URL}/${tool.slug}/` : `${SITE_URL}/${code}/${tool.slug}/`;
    const idxLangs = langs.filter(c => INDEXED.has(c));
    urls.push({ url: urlFor, langs: idxLangs });
    const alternates = idxLangs.map(c => `  <link rel="alternate" hreflang="${HREFLANG[c] || c}" href="${urlFor(c)}">`).join('\n')
      + (idxLangs.includes('en') ? `\n  <link rel="alternate" hreflang="x-default" href="${urlFor('en')}">` : '');
    // Même logique que la page d'accueil : première visite en anglais → langue du navigateur
    const redirect = `<script>(function(){try{var L=${JSON.stringify(idxLangs.filter(c => c !== 'en'))},s=localStorage.getItem('lang');if(s){if(L.indexOf(s)>-1)location.replace('../'+s+'/${tool.slug}/');return}var p=navigator.languages||[navigator.language||''];for(var i=0;i<p.length;i++){var c=String(p[i]).slice(0,2).toLowerCase();if(c==='en')return;if(L.indexOf(c)>-1){location.replace('../'+c+'/${tool.slug}/');return}}}catch(e){}})()</script>`;

    for (const code of langs) {
      const L = tool.landing ? LTEXTS[code][tool.slug] : null;
      const ui = { ...(LTEXTS.en._ui || {}), ...(LTEXTS[code]._ui || {}) };
      const d0 = { ...en, ...dicts[code] };
      const d = L ? { ...d0, ci_meta_title: L.meta_title, ci_meta_desc: L.meta_desc, ci_eyebrow: L.eyebrow, ci_h1a: L.h1a, ci_h1b: L.h1b, ci_lead: L.lead } : d0;
      const base = code === 'en' ? '../' : '../../';
      const options = ORDER.map(c => `<option value="${c}"${c === code ? ' selected' : ''}>${esc(dicts[c]._name)}</option>`).join('');
      const langselect = `<label class="lang-select"><span class="sr-only">${esc(d.lang_label)}</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><select id="lang" data-base="${base}" data-slug="${tool.slug}" data-langs="${langs.join(',')}" data-fallback="${tool.parent || tool.slug}">${options}</select></label>`;
      const link = (slug) => slug === '__guides' ? base + (GUIDES_DIR[code] || GUIDES_DIR.en) : slug ? `../${slug}/` : '../';
      const navItems = [
        ['', d.nav_remove_bg],
        ...TOOLS.map(t => [t.slug, d[t.nav]]),
      ];
      navItems.push(['__guides', d.foot_guides]);
      const header = `  <header class="site-header">
    <a class="brand" href="../" aria-label="${esc(BRAND)}">
      <img class="brand-logo" src="${base}assets/logo-40.png" srcset="${base}assets/logo-80.png 2x" width="43" height="40" alt="">
      <span class="brand-name">${esc(BRAND)}</span>
    </a>
    <nav class="site-nav tool-nav" aria-label="${esc(d.foot_tools)}">
${navItems.map(([s, label]) => `      <a href="${link(s)}"${s === (tool.parent || tool.slug) ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('\n')}
    </nav>
    ${langselect}
  </header>`;
      const moretools = moreToolsSection({ code, d, texts: LTEXTS, current: tool.slug, rootRel: '../', ORDER });
      const footer = `  <footer class="site-footer">
    <p>© ${new Date().getFullYear()} ${esc(BRAND)}</p>
    <nav aria-label="${esc(d.foot_tools)}">
${navItems.map(([s, label]) => `      <a href="${link(s)}">${esc(label)}</a>`).join('\n')}
    </nav>
    <nav>
      <a href="${base}legal.html">${esc(d.foot_legal)}</a>
      <a href="${base}privacy.html">${esc(d.foot_privacy)}</a>
      <a href="${base}licenses.html">${esc(d.foot_licenses)}</a>
    </nav>
    <a class="alt-badge" href="https://alternativeto.net/software/poppix/about/?utm_source=badge&amp;utm_medium=referral" target="_blank" rel="noopener"><img src="https://alternativeto.net/static/badges/badge-compact-color.svg" alt="Poppix | AlternativeTo" width="124" height="40" loading="lazy"></a>
  </footer>`;
      const k = tool.key;
      const faqItems = L ? [...L.faq, [d[`${k}q3`], d[`${k}a3`]]] : [1, 2, 3, 4].map(i => [d[`${k}q${i}`], d[`${k}a${i}`]]);
      const ld = [
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: `${BRAND} · ${L ? L.name : d[tool.nav]}`, url: urlFor(code), applicationCategory: 'MultimediaApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript and WebAssembly', inLanguage: code, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: d[`${k}_meta_desc`] },
        faqLd(faqItems),
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: BRAND, item: `${SITE_URL}/${code === 'en' ? '' : code + '/'}` }, { '@type': 'ListItem', position: 2, name: L ? L.name : d[tool.nav], item: urlFor(code) }] },
        videoLd(tool.video, SITE_URL),
      ];
      const jsonld = ldScript(ld);
      const jsKeys = Object.fromEntries(Object.entries(d).filter(([key]) => key.startsWith('tj_')));
      const vars = {
        lang: code, dir: RTL.has(code) ? 'rtl' : 'ltr', brand: esc(BRAND), base, site_url: SITE_URL, slug: tool.slug,
        canonical: urlFor(code), alternates: INDEXED.has(code) ? alternates : '', jsonld, robots: INDEXED.has(code) ? '' : '\n  <meta name="robots" content="noindex, follow">', redirect: code === 'en' ? redirect : '',
        header, footer, moretools, fmt: tool.fmt || '',
        video: videoSection(tool.video, code, base), landing: L ? landingSection(L, ui, null) : '', faq: faqSection(d.faq_title, faqItems), i18njson: JSON.stringify(jsKeys).replace(/</g, '\\u003c'),
      };
      const html = tpl.replace(/\{\{(\w+)\}\}/g, (_, key) => {
        if (key in vars) return vars[key];
        if (key in d) return esc(d[key]);
        console.warn(`[${code}] clé inconnue dans ${tool.tpl} : ${key}`);
        return key;
      });
      const out = code === 'en' ? `site/${tool.slug}/index.html` : `site/${code}/${tool.slug}/index.html`;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, html);
    }
  }
  console.log(`OK : ${pages.length} pages outils (dont ${pages.length - TOOLS.length} pages d'atterrissage)`);
  return urls;
}
