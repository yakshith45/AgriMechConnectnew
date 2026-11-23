const fs = require('fs');
const path = require('path');

global.window = {};
require('vm').runInThisContext(fs.readFileSync('Agri Mech Connect/frontend/translations.js', 'utf8'));
const trans = global.window.AgriMachTranslations;

const html = fs.readFileSync('Agri Mech Connect/frontend/aboutus.html', 'utf8');

// 1. Check data-i18n
const matches = [...html.matchAll(/data-i18n=["']([^"']+)["']/g)].map(m => m[1]);
console.log('Total data-i18n matches:', matches.length);

const missing = { en: [], kn: [], hi: [] };
matches.forEach(key => {
  ['en', 'kn', 'hi'].forEach(lang => {
    const parts = key.split('.');
    let cur = trans[lang];
    for (const p of parts) {
      if (cur && cur[p] !== undefined) cur = cur[p];
      else { cur = undefined; break; }
    }
    if (cur === undefined) {
      missing[lang].push(key);
    }
  });
});

console.log('Missing in en:', missing.en.length ? missing.en : 'None');
console.log('Missing in kn:', missing.kn.length ? missing.kn : 'None');
console.log('Missing in hi:', missing.hi.length ? missing.hi : 'None');

// 2. Check local images
const imgMatches = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/g)].map(m => m[1]);
console.log('Total images:', imgMatches.length);
imgMatches.forEach(src => {
  if (!src.startsWith('http')) {
    const decodedSrc = decodeURIComponent(src);
    const full = path.join('Agri Mech Connect/frontend', decodedSrc);
    const exists = fs.existsSync(full);
    console.log('Image:', decodedSrc, exists ? 'OK' : 'MISSING (' + full + ')');
  }
});

// 3. Check internal fragment anchors
const hrefAnchors = [...html.matchAll(/href=["']#([a-zA-Z0-9_-]+)["']/g)].map(m => m[1]);
console.log('Anchors:', hrefAnchors);
hrefAnchors.forEach(id => {
  const hasId = html.includes('id="' + id + '"');
  console.log('Anchor #' + id + ':', hasId ? 'OK' : 'MISSING');
});
