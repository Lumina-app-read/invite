// Copie dans public/ les fichiers servis tels quels au navigateur :
//   - les polices utilisées par public/css/fonts.css  → public/fonts/<paquet>/files/
//   - les librairies d'export (capture + PDF)         → public/vendor/
// Lancé automatiquement après « npm install » et par « npm run build » (Vercel).
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const nm = path.join(root, 'node_modules');

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

// Polices : uniquement celles déclarées dans fonts.css
const css = fs.readFileSync(path.join(pub, 'css', 'fonts.css'), 'utf8');
const fonts = [...css.matchAll(/url\('\/fonts\/([^']+)'\)/g)].map(m => m[1]);
for (const rel of new Set(fonts)) {
  copy(path.join(nm, '@fontsource', rel), path.join(pub, 'fonts', rel));
}

// Librairies d'export
copy(path.join(nm, 'modern-screenshot', 'dist', 'index.js'), path.join(pub, 'vendor', 'modern-screenshot.js'));
copy(path.join(nm, 'jspdf', 'dist', 'jspdf.umd.min.js'), path.join(pub, 'vendor', 'jspdf.js'));

console.log(`Ressources copiées : ${new Set(fonts).size} polices, 2 librairies.`);
