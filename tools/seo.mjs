// Pages d'atterrissage SEO (une page par intention de recherche) et blocs partagés.
// Appelé par tools/build-i18n.mjs et tools/build-tools.mjs : rien à lancer à part.
//
// Chaque page d'atterrissage réutilise un vrai outil (l'éditeur de détourage ou le compresseur d'images),
// avec un réglage de départ adapté (fond blanc, flou, format JPG…) et un contenu propre à la recherche.
// Textes : src/landings/<code>.json. Une page n'est créée que dans les langues où ses textes existent.
import fs from 'node:fs';

// kind 'bg' : éditeur de détourage (src/template.html) ; kind 'ci' : compresseur d'images (src/tools/compress-image.html)
// preset : réglage appliqué automatiquement (bg : 'white' | 'blur' | '' ; ci : format de sortie)
// guide : guide lié, par langue (anglais, français, espagnol, allemand, portugais)
export const LANDINGS = [
  { slug: 'transparent-background', kind: 'bg', preset: '', guide: { en: 'guides/transparent-png.html', fr: 'fr/guides/png-transparent.html', es: 'es/guias/png-transparente.html', de: 'de/ratgeber/png-transparent.html', pt: 'pt/guias/png-transparente.html' } },
  { slug: 'white-background', kind: 'bg', preset: 'white', guide: { en: 'guides/white-background.html', fr: 'fr/guides/fond-blanc.html', es: 'es/guias/fondo-blanco.html', de: 'de/ratgeber/weisser-hintergrund.html', pt: 'pt/guias/fundo-branco.html' } },
  { slug: 'change-background', kind: 'bg', preset: '', guide: { en: 'guides/change-background-color.html', fr: 'fr/guides/changer-couleur-fond.html', es: 'es/guias/cambiar-color-fondo.html', de: 'de/ratgeber/hintergrundfarbe-aendern.html', pt: 'pt/guias/mudar-cor-do-fundo.html' } },
  { slug: 'blur-background', kind: 'bg', preset: 'blur', guide: { en: 'guides/blur-background.html', fr: 'fr/guides/flouter-arriere-plan.html', es: 'es/guias/desenfocar-fondo.html', de: 'de/ratgeber/hintergrund-unscharf-machen.html', pt: 'pt/guias/desfocar-fundo.html' } },
  { slug: 'compress-jpeg', kind: 'ci', preset: 'jpg' },
  { slug: 'compress-png', kind: 'ci', preset: 'png' },
  { slug: 'convert-to-webp', kind: 'ci', preset: 'webp' },
];

export function loadLandingTexts(ORDER) {
  const out = {};
  for (const code of ORDER) {
    const f = `src/landings/${code}.json`;
    out[code] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  }
  return out;
}

// Langues dans lesquelles une page d'atterrissage existe
export const landingLangs = (texts, ORDER, slug) => ORDER.filter(c => texts[c] && texts[c][slug]);

const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Bloc de contenu propre à la page (sous l'outil)
export function landingSection(L, ui, guideHref) {
  return `    <section class="landing">
      <h2 class="section-title">${escH(L.intro_h)}</h2>
${L.intro.map(p => `      <p>${escH(p)}</p>`).join('\n')}
      <h2>${escH(L.uses_h)}</h2>
      <ul class="landing-uses">
${L.uses.map(([t, d]) => `        <li><strong>${escH(t)}</strong><span>${escH(d)}</span></li>`).join('\n')}
      </ul>
      <h2>${escH(L.tips_h)}</h2>
      <ol class="landing-tips">
${L.tips.map(t => `        <li>${escH(t)}</li>`).join('\n')}
      </ol>
${guideHref ? `      <p class="landing-guide"><a href="${guideHref}">${escH(ui.guide)} ${escH(L.guide_t)}</a></p>\n` : ''}    </section>`;
}

export function faqSection(title, items) {
  return `    <section class="faq" id="faq">
      <h2 class="section-title">${escH(title)}</h2>
${items.map(([q, a]) => `      <details><summary>${escH(q)}</summary><p>${escH(a)}</p></details>`).join('\n')}
    </section>`;
}

export const faqLd = (items) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

export const ldScript = (arr) => `  <script type="application/ld+json">${JSON.stringify(arr).replace(/</g, '\\u003c')}</script>`;

// Liens vers les autres outils et pages de la même langue (maillage interne)
// rootRel : chemin relatif vers la racine de la langue (ex. '' sur l'accueil, '../' sur une page outil)
export function moreToolsSection({ code, d, texts, current, rootRel, ORDER }) {
  const T = texts[code] || {};
  const links = [];
  if (current !== '') links.push(['', d.nav_remove_bg, d.tool_bg_d]);
  for (const L of LANDINGS.filter(l => l.kind === 'bg')) if (T[L.slug] && L.slug !== current) links.push([L.slug + '/', T[L.slug].name, T[L.slug].card]);
  if (current !== 'compress-image') links.push(['compress-image/', d.nav_compress_img, d.tool_img_d]);
  for (const L of LANDINGS.filter(l => l.kind === 'ci')) if (T[L.slug] && L.slug !== current) links.push([L.slug + '/', T[L.slug].name, T[L.slug].card]);
  if (current !== 'compress-pdf') links.push(['compress-pdf/', d.nav_compress_pdf, d.tool_pdf_d]);
  return `    <section class="more-tools">
      <h2 class="section-title">${escH(d.tools_title)}</h2>
      <div class="tool-links">
${links.map(([h, t, s]) => `        <a class="tool-link" href="${rootRel}${h}"><strong>${escH(t)}</strong><span>${escH(s)}</span></a>`).join('\n')}
      </div>
    </section>`;
}
