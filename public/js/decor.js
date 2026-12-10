/* Décors vectoriels partagés par les modèles : fleurs, papier déchiré, icônes, texture. */
(function () {
  'use strict';

  // Générateur pseudo-aléatoire déterministe : le même décor à chaque rendu.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // --- Texture papier (générée une fois, réutilisée en data URL) -------------
  let paperUrl = null;
  function paper() {
    if (paperUrl) return paperUrl;
    const size = 160;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const r = rng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r();
      // grain chaud (brun clair / blanc) plutôt que gris, pour ne pas ternir les fonds crème
      if (v > 0.5) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; }
      else { img.data[i] = 150; img.data[i + 1] = 110; img.data[i + 2] = 80; }
      img.data[i + 3] = Math.floor(Math.abs(v - 0.5) * 34);
    }
    ctx.putImageData(img, 0, 0);
    // quelques fibres
    ctx.globalAlpha = 0.05;
    ctx.strokeStyle = '#6b4a3a';
    for (let i = 0; i < 70; i++) {
      const x = r() * size, y = r() * size, l = 6 + r() * 18, a = r() * Math.PI;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * l / 2 + r() * 4, y + Math.sin(a) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    paperUrl = c.toDataURL('image/png');
    // Déclarée une seule fois dans une feuille de style (pseudo-élément) : l'export reste rapide
    const st = document.createElement('style');
    st.id = 'paper-texture';
    st.textContent = `.inv .paper{isolation:isolate}.inv .paper::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:url(${paperUrl}) repeat;background-size:160px 160px}`;
    document.head.appendChild(st);
    return paperUrl;
  }

  // --- Bord de papier déchiré -------------------------------------------------
  // side = 'top' (la section déchirée commence ici) ou 'bottom'
  function tear({ color = '#f5ebe3', core = '#ffffff', seed = 1, side = 'bottom', height = 46, width = 600 } = {}) {
    const r = rng(seed);
    const pts = [];
    // Ondulation lente + petites dents irrégulières : rendu de papier déchiré à la main
    const p1 = r() * 6, p2 = r() * 6, mid = height / 2;
    let x = 0;
    while (x < width) {
      const wave = Math.sin(x / 70 + p1) * 7 + Math.sin(x / 23 + p2) * 3;
      const tooth = (r() - 0.5) * 10 + (r() > 0.9 ? 7 : 0);
      pts.push([x, Math.max(4, Math.min(height - 4, mid + wave + tooth))]);
      x += 3 + r() * 7;
    }
    pts.push([width, mid]);
    const line = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L');
    // Liseré blanc du papier qui dépasse légèrement sous le bord coloré
    const coreLine = pts.map(p => `${p[0].toFixed(1)},${(p[1] + 1 + r() * 4).toFixed(1)}`).join(' L');
    // Pour 'bottom' : papier en haut, bord déchiré vers le bas.
    const mainPath = `M0,0 L${line} L${width},0 Z`;
    const corePath = `M0,0 L${coreLine} L${width},0 Z`;
    const flip = side === 'top' ? ` transform="scale(1,-1) translate(0,-${height})"` : '';
    return `<svg class="tear tear-${side}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" width="${width}" height="${height}" aria-hidden="true"><g${flip}><path d="${corePath}" fill="${core}" opacity=".9"/><path d="${mainPath}" fill="${color}"/></g></svg>`;
  }

  // --- Fleurs -----------------------------------------------------------------
  function daisy(cx, cy, r, { petal = '#f2b66d', petal2 = '#e49a4c', heart = '#c9752e', count = 14, rot = 0 } = {}) {
    let s = `<g transform="rotate(${rot} ${cx} ${cy})">`;
    for (let i = 0; i < count; i++) {
      const a = (360 / count) * i + 360 / count / 2;
      s += `<ellipse cx="${cx}" cy="${cy - r * 0.55}" rx="${r * 0.2}" ry="${r * 0.48}" fill="${petal2}" transform="rotate(${a} ${cx} ${cy})"/>`;
    }
    for (let i = 0; i < count; i++) {
      const a = (360 / count) * i;
      s += `<ellipse cx="${cx}" cy="${cy - r * 0.5}" rx="${r * 0.17}" ry="${r * 0.45}" fill="${petal}" transform="rotate(${a} ${cx} ${cy})"/>`;
    }
    s += `<circle cx="${cx}" cy="${cy}" r="${r * 0.26}" fill="${heart}"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${r * 0.16}" fill="${petal2}" opacity=".55"/>`;
    return s + '</g>';
  }
  function leaf(x, y, len, angle, fill = '#efe2d2', vein = '#c9ab8c') {
    return `<g transform="translate(${x} ${y}) rotate(${angle})">
      <path d="M0,0 C${len * 0.3},${-len * 0.28} ${len * 0.75},${-len * 0.22} ${len},0 C${len * 0.75},${len * 0.22} ${len * 0.3},${len * 0.28} 0,0 Z" fill="${fill}" stroke="${vein}" stroke-width="1.2"/>
      <path d="M2,0 L${len * 0.92},0" stroke="${vein}" stroke-width="1" fill="none"/>
    </g>`;
  }
  // Bouquet d'angle ; mirror = true pour le côté droit
  function bouquet({ mirror = false, palette = {}, scale = 1 } = {}) {
    const p = Object.assign({ petal: '#f4bd78', petal2: '#e59a4e', heart: '#b8642a', leaf: '#f3e6d6', vein: '#cdae8e', leaf2: '#c79a76' }, palette);
    const w = 230, h = 300;
    let s = `<svg class="bouquet${mirror ? ' mirror' : ''}" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><g${mirror ? ` transform="translate(${w} 0) scale(-1 1)"` : ''}>`;
    s += leaf(10, 250, 120, -40, p.leaf, p.vein);
    s += leaf(0, 180, 105, -65, p.leaf2, p.vein);
    s += leaf(30, 290, 110, -8, p.leaf, p.vein);
    s += leaf(60, 120, 80, -100, p.leaf, p.vein);
    s += daisy(40, 215, 38, { ...p, rot: 10 });
    s += daisy(92, 262, 30, { ...p, rot: 30 });
    s += daisy(18, 150, 26, { ...p, rot: 5 });
    s += daisy(110, 210, 20, { ...p, count: 12 });
    s += daisy(58, 165, 18, { ...p, count: 12, rot: 20 });
    s += daisy(150, 280, 18, { ...p, count: 12 });
    s += daisy(22, 290, 24, { ...p, rot: 40 });
    s += `<circle cx="132" cy="246" r="4" fill="${p.petal2}"/><circle cx="84" cy="180" r="3" fill="${p.petal2}"/><circle cx="170" cy="262" r="3" fill="${p.petal}"/>`;
    return s + '</g></svg>';
  }

  // --- Icônes (trait, couleur héritée) ------------------------------------------
  const sw = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    alliances: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><circle cx="25" cy="38" r="13"/><circle cx="39" cy="38" r="13"/><path d="M20 18 l5 -7 h10 l5 7 l-10 8 z"/><path d="M25 11 l5 7 l5 -7 M20 18 h20"/></svg>`,
    eglise: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><path d="M32 4 v10 M27 9 h10"/><path d="M20 30 l12 -14 l12 14"/><path d="M22 28 v28 h20 v-28"/><path d="M10 56 v-18 l10 -8 M54 56 v-18 l-10 -8"/><path d="M6 56 h52"/><path d="M28 56 v-10 a4 4 0 0 1 8 0 v10"/><circle cx="32" cy="34" r="3.5"/></svg>`,
    mairie: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><path d="M6 22 L32 8 L58 22 Z"/><path d="M10 22 h44 M12 26 h40"/><path d="M16 28 v20 M26 28 v20 M38 28 v20 M48 28 v20"/><path d="M10 50 h44 M6 56 h52"/></svg>`,
    diner: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><circle cx="32" cy="34" r="15"/><circle cx="32" cy="34" r="9"/><path d="M8 14 v14 a3 3 0 0 0 6 0 v-14 M11 14 v44"/><path d="M53 14 c-4 4 -4 16 0 20 v24"/></svg>`,
    coupe: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><path d="M14 8 h14 l-1 14 a6 6 0 0 1 -12 0 z"/><path d="M21 28 v20 M15 50 h12"/><path d="M38 12 h14 l-1 14 a6 6 0 0 1 -12 0 z" transform="rotate(14 45 20)"/><path d="M43 33 l-4 19 M35 52 l9 2"/><path d="M30 6 l3 -3 M34 10 l4 -1 M26 4 v-3"/></svg>`,
    fete: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><path d="M22 46 V14 l26 -6 v32"/><circle cx="16" cy="46" r="6"/><circle cx="42" cy="40" r="6"/><path d="M22 22 l26 -6"/></svg>`,
    gateau: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.2"><path d="M12 56 h40 v-14 h-40 z M16 42 v-10 h32 v10 M21 32 v-8 h22 v8"/><path d="M32 24 v-8 M32 10 c-2 2 -2 4 0 6 c2 -2 2 -4 0 -6"/></svg>`,
    horloge: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.4"><circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="19" stroke-width="1"/><path d="M32 18 v14 l9 6"/><path d="M32 13 v2 M32 49 v2 M13 32 h2 M49 32 h2"/></svg>`,
    lieu: `<svg viewBox="0 0 64 64" fill="currentColor"><path d="M32 4c-11 0-20 9-20 20 0 15 20 36 20 36s20-21 20-36C52 13 43 4 32 4zm0 26c-4 0-7-3-7-7s3-7 7-7 7 3 7 7-3 7-7 7z"/></svg>`,
    lieuCoeur: `<svg viewBox="0 0 64 64" fill="currentColor"><path d="M32 4c-11 0-20 9-20 20 0 15 20 36 20 36s20-21 20-36C52 13 43 4 32 4z"/><path d="M32 33 c-6 -4 -9 -7 -9 -10 a4.5 4.5 0 0 1 9 -1 a4.5 4.5 0 0 1 9 1 c0 3 -3 6 -9 10z" fill="#fff"/></svg>`,
    whatsapp: `<svg viewBox="0 0 32 32" fill="currentColor"><path d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.4.7 4.7 1.9 6.6L3 29l7-2.2c1.8 1 3.9 1.6 6 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.1c-2 0-3.9-.6-5.5-1.6l-.4-.2-4.1 1.3 1.3-4-.3-.4c-1.1-1.7-1.7-3.6-1.7-5.6C5.3 9.7 10.1 5 16 5s10.7 4.8 10.7 10.7S21.9 26.1 16 26.1zm5.9-8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.7-.5z"/></svg>`,
    telephone: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.6"><path d="M18 6 h-6 a4 4 0 0 0 -4 4 c0 26 20 46 46 46 a4 4 0 0 0 4 -4 v-6 l-12 -6 l-6 6 c-8 -4 -14 -10 -18 -18 l6 -6 z"/></svg>`,
    cintre: `<svg viewBox="0 0 64 64" ${sw} stroke-width="2.4"><path d="M28 16 a4 4 0 1 1 6 3.5 c-2 1 -2 2 -2 4 v2 L6 44 a3 3 0 0 0 2 5 h48 a3 3 0 0 0 2 -5 L32 25"/></svg>`,
  };
  const EVENT_ICONS = [
    ['alliances', 'Alliances'], ['eglise', 'Église'], ['mairie', 'Mairie / Civil'],
    ['diner', 'Dîner'], ['coupe', 'Coupe / Cocktail'], ['fete', 'Soirée dansante'], ['gateau', 'Gâteau'],
  ];

  function heart(color = 'currentColor', stroke = false) {
    return stroke
      ? `<svg viewBox="0 0 100 92" aria-hidden="true"><path d="M50 86 C20 64 4 46 4 28 A22 22 0 0 1 50 18 A22 22 0 0 1 96 28 C96 46 80 64 50 86Z" fill="none" stroke="${color}" stroke-width="3.5"/></svg>`
      : `<svg viewBox="0 0 100 92" aria-hidden="true"><path d="M50 86 C20 64 4 46 4 28 A22 22 0 0 1 50 18 A22 22 0 0 1 96 28 C96 46 80 64 50 86Z" fill="${color}"/></svg>`;
  }

  // Cercle-monogramme parsemé de petits cœurs (modèle Chocolat)
  function monogramRing(color = '#4b2418') {
    const hearts = [[-60, 10], [-48, 9], [-36, 8], [-120, 9], [-132, 10], [140, 9], [152, 8], [164, 7], [35, 9], [48, 8]];
    let s = `<svg class="mono-ring" viewBox="0 0 300 300" aria-hidden="true"><circle cx="150" cy="150" r="128" fill="none" stroke="${color}" stroke-width="2.2" stroke-dasharray="420 40 280 50"/>`;
    for (const [deg, size] of hearts) {
      const a = (deg * Math.PI) / 180;
      const x = 150 + Math.cos(a) * 128, y = 150 + Math.sin(a) * 128;
      s += `<g transform="translate(${x - size} ${y - size}) scale(${(size * 2) / 100})"><path d="M50 86 C20 64 4 46 4 28 A22 22 0 0 1 50 18 A22 22 0 0 1 96 28 C96 46 80 64 50 86Z" fill="#fff8f2" stroke="${color}" stroke-width="7"/></g>`;
    }
    return s + '</svg>';
  }

  // Ornement classique (volutes) pour Ivoire & Or
  function flourish(color = '#b8935a', width = 240) {
    return `<svg class="flourish" viewBox="0 0 240 30" width="${width}" aria-hidden="true" fill="none" stroke="${color}" stroke-width="1.3" stroke-linecap="round">
      <path d="M120 15 C105 2 92 2 86 10 C81 17 90 23 96 17 C100 12 94 8 90 12"/>
      <path d="M120 15 C135 2 148 2 154 10 C159 17 150 23 144 17 C140 12 146 8 150 12"/>
      <path d="M86 15 H10 M154 15 H230"/>
      <circle cx="120" cy="15" r="3" fill="${color}"/><circle cx="6" cy="15" r="2" fill="${color}"/><circle cx="234" cy="15" r="2" fill="${color}"/>
      <path d="M120 15 C114 22 114 26 120 28 C126 26 126 22 120 15Z" fill="${color}" stroke="none"/>
    </svg>`;
  }

  // Éventail art déco (Émeraude Royale)
  function decoFan(color = '#d6b46a', width = 360, flip = false) {
    let s = `<svg class="deco-fan" viewBox="0 0 360 130" width="${width}" aria-hidden="true" fill="none" stroke="${color}" stroke-width="1.4"${flip ? ' style="transform:scaleY(-1)"' : ''}>`;
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + (Math.PI * i) / 16;
      s += `<line x1="180" y1="124" x2="${(180 + Math.cos(a) * 118).toFixed(1)}" y2="${(124 + Math.sin(a) * 118).toFixed(1)}"/>`;
    }
    s += `<path d="M62 124 A118 118 0 0 1 298 124"/><path d="M92 124 A88 88 0 0 1 268 124"/><path d="M140 124 A40 40 0 0 1 220 124" fill="${color}" fill-opacity=".15"/>`;
    s += `<path d="M0 124 H360 M20 129 H340" /><path d="M180 0 L186 8 L180 16 L174 8 Z" fill="${color}"/>`;
    return s + '</svg>';
  }

  window.Decor = { rng, paper, tear, bouquet, daisy, ICONS, EVENT_ICONS, heart, monogramRing, flourish, decoFan };
})();
