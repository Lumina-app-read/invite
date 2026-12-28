/* Palettes et modèles des affiches et « Save the date ».
   Un modèle reçoit (ctx, largeur, hauteur, contenu, nombre de photos, palette) et renvoie :
     slots : cadres des photos · under/over(cadre) : décor sous/sur chaque photo · after() : textes et premier plan */
(function () {
  'use strict';
  const A = window.Affiche, rng = window.Decor.rng;
  const { SCRIPT, SERIF, BODY, SANS, pad2, flow, fitFlow, drawFlow, flourish, rule, dateRow, slotPath, outline, mosaic, arches, ovals, paperBg, fade } = A.kit;
  const CAPS = 'Cinzel', FINE = 'Italiana', DIDOT = 'Bodoni Moda', HAND = 'Allura';

  // paper/tint : fonds clairs · main/ink/soft : textes · metal : filets · label : métal lisible en petit
  // dark/on/gold : fond sombre, texte et métal posés dessus · petal…leaf2 : fleurs et feuillages
  A.PALETTES.push(
    { id: 'emeraude', name: 'Émeraude & Or', paper: '#f8f5ec', tint: '#dfe7dc', main: '#0d4334', ink: '#14302a', soft: '#4b5f57', metal: '#b5924b', label: '#7a5f25', dark: '#0b3328', on: '#fbf6e9', gold: '#e2c47c', petal: '#fdf6ea', petal2: '#ead5b6', heart: '#b98d52', leaf: '#6f9a80', leaf2: '#2c5c47', empty: '#c9d3c6' },
    { id: 'nuit', name: 'Bleu nuit', paper: '#f7f5f0', tint: '#dde3ec', main: '#14264a', ink: '#17213a', soft: '#4c5870', metal: '#b4934f', label: '#7c6028', dark: '#0f1d3a', on: '#f8f5ee', gold: '#e3c888', petal: '#edf1f8', petal2: '#aebfdc', heart: '#4c6699', leaf: '#8fa3ad', leaf2: '#4d6577', empty: '#c8d0dc' },
    { id: 'bordeaux', name: 'Bordeaux', paper: '#fbf5f1', tint: '#f0dcd7', main: '#6b1426', ink: '#35121a', soft: '#75505a', metal: '#b78b55', label: '#86602c', dark: '#470c1a', on: '#fdf3ec', gold: '#e8c489', petal: '#dc8f97', petal2: '#a8324a', heart: '#5e1020', leaf: '#8f9a7c', leaf2: '#56644d', empty: '#e2c9c4' },
    { id: 'noir', name: 'Noir & Or', paper: '#faf8f4', tint: '#e9e4da', main: '#141414', ink: '#1c1c1c', soft: '#55504a', metal: '#b8954e', label: '#7f6225', dark: '#101010', on: '#faf7f0', gold: '#dfc07a', petal: '#fbf7ef', petal2: '#dccdb4', heart: '#a98d62', leaf: '#7d8274', leaf2: '#454a42', empty: '#d6d0c5' },
    { id: 'blush', name: 'Rose poudré', paper: '#fdf8f6', tint: '#f6e1de', main: '#8a4a55', ink: '#4a2b31', soft: '#7d5c62', metal: '#c2927f', label: '#96604f', dark: '#5b2e38', on: '#fff5f1', gold: '#f0c9b4', petal: '#fce6e2', petal2: '#e8b0ad', heart: '#c06f74', leaf: '#b3bda6', leaf2: '#82927a', empty: '#ecd2ce' },
    { id: 'sauge', name: 'Sauge', paper: '#f9f8f2', tint: '#e0e6d8', main: '#3f5443', ink: '#2b372e', soft: '#5c6a5e', metal: '#b09a62', label: '#73622f', dark: '#2f4034', on: '#f8f6ea', gold: '#e0cd9a', petal: '#fffaf0', petal2: '#eedfc8', heart: '#c9a878', leaf: '#a5b9a0', leaf2: '#64836a', empty: '#cfd8c7' },
    { id: 'prune', name: 'Prune & Lilas', paper: '#faf6f9', tint: '#e8dcea', main: '#4b2350', ink: '#2f1a34', soft: '#67546b', metal: '#b5935a', label: '#7d612c', dark: '#361a3d', on: '#faf3f8', gold: '#e6ca90', petal: '#ecd9ef', petal2: '#b58bc0', heart: '#5d3168', leaf: '#97a394', leaf2: '#5f6f60', empty: '#d8c9dc' },
    { id: 'terracotta', name: 'Terracotta', paper: '#fcf6ef', tint: '#f4dfcf', main: '#9a4426', ink: '#42221a', soft: '#7b5546', metal: '#c08a52', label: '#8e5c26', dark: '#6e2d19', on: '#fff4e8', gold: '#f2cd97', petal: '#f6c4a8', petal2: '#d37a54', heart: '#8f3d22', leaf: '#b7ab86', leaf2: '#7c795a', empty: '#ebcdb8' },
    { id: 'ivoire', name: 'Ivoire & Chocolat', paper: '#fbf6ee', tint: '#f1e6d6', main: '#4a2218', ink: '#2a1a14', soft: '#6d5344', metal: '#b08a4f', label: '#8a6530', dark: '#2a1a14', on: '#fff7ee', gold: '#e7c983', petal: '#fbe3cb', petal2: '#e0a67c', heart: '#a85f36', leaf: '#adb08d', leaf2: '#7f8a66', empty: '#e4d5c3' },
  );

  // --- Couleur -------------------------------------------------------------------------
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
  // Reflet métallique en diagonale : un filet doré plutôt qu'un aplat
  function foil(ctx, W, H, color) {
    const g = ctx.createLinearGradient(0, 0, W, H), hi = mix(color, '#ffffff', 0.28), lo = mix(color, '#3a2408', 0.16);
    [[0, lo], [0.18, color], [0.32, hi], [0.48, color], [0.62, lo], [0.78, hi], [1, color]].forEach(([t, c]) => g.addColorStop(t, c));
    return g;
  }

  // --- Fleurs et feuillages (peints une fois par palette, puis réutilisés) -----------------
  const cache = new Map();
  function painted(key, w, h, draw) {
    if (!cache.has(key)) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'));
      cache.set(key, c);
    }
    return cache.get(key);
  }
  function sprig(ctx, x, y, len, angle, p, seed) {
    const r = rng(seed), bend = (r() - 0.5) * len * 0.4, n = Math.round(len / 27);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = alpha(p.leaf2, 0.75);
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len / 2, bend, len, 0); ctx.stroke();
    for (let i = 1; i <= n; i++) {
      const t = i / n, px = len * t, py = 2 * t * (1 - t) * bend, size = (34 - 17 * t) * (0.85 + r() * 0.3);
      for (const side of i === n ? [0] : [-1, 1]) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(side * (0.85 + r() * 0.35));
        const g = ctx.createLinearGradient(0, -size * 0.5, size * 1.6, size * 0.5);
        g.addColorStop(0, p.leaf2); g.addColorStop(0.55, p.leaf); g.addColorStop(1, mix(p.leaf, '#ffffff', 0.35));
        ctx.fillStyle = g;
        ctx.globalAlpha = 0.82 + r() * 0.18;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(size * 0.35, -size * 0.72, size * 1.25, -size * 0.55, size * 1.7, 0);
        ctx.bezierCurveTo(size * 1.25, size * 0.55, size * 0.35, size * 0.72, 0, 0);
        ctx.fill();
        ctx.strokeStyle = alpha(p.leaf2, 0.45);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size * 1.45, 0); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // Pivoine : couronnes de pétales de plus en plus serrées vers le cœur
  function peony(ctx, x, y, R, p, seed) {
    const r = rng(seed);
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = alpha(p.heart, 0.28);
    ctx.shadowBlur = R * 0.1;
    [[1, 8, 0], [0.86, 8, 0.12], [0.7, 7, 0.26], [0.54, 6, 0.42], [0.38, 5, 0.6], [0.23, 4, 0.8]].forEach(([k, n, deep], ring) => {
      const L = R * k, start = r() * 6.28;
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate(start + (i / n) * 6.283 + (r() - 0.5) * 0.25);
        const l = L * (0.92 + r() * 0.14), w = l * (0.62 + r() * 0.12);
        const g = ctx.createRadialGradient(0, 0, l * 0.12, 0, 0, l);
        g.addColorStop(0, mix(p.petal2, p.heart, 0.45 + deep * 0.5));
        g.addColorStop(0.55, mix(p.petal, p.petal2, 0.45 + deep * 0.4));
        g.addColorStop(1, mix(p.petal, p.petal2, deep * 0.55));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-w * 0.75, -l * 0.3, -w * 0.85, -l, -w * 0.2, -l * 0.98);
        ctx.quadraticCurveTo(0, -l * 0.88, w * 0.2, -l * 0.98);
        ctx.bezierCurveTo(w * 0.85, -l, w * 0.75, -l * 0.3, 0, 0);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = alpha(p.heart, 0.13);
        ctx.lineWidth = Math.max(1, R * 0.012);
        ctx.stroke();
        ctx.restore();
      }
      if (ring > 2) ctx.shadowColor = 'transparent';
    });
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.28, d = R * 0.09 * r();
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, R * 0.022, 0, 7);
      ctx.fillStyle = mix(p.heart, '#ffe9b0', 0.55); ctx.fill();
    }
    ctx.restore();
  }
  function bud(ctx, x, y, R, angle, p) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    [[-0.3, p.petal2], [0.3, p.petal2], [0, p.petal]].forEach(([dx, c]) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(dx * R, -R * 0.5, R * 0.42, R * 0.8, dx * 0.7, 0, 7); ctx.fill();
    });
    ctx.fillStyle = p.leaf2;
    ctx.beginPath(); ctx.ellipse(0, R * 0.18, R * 0.4, R * 0.28, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Bouquet d'angle, ancré en bas à gauche (620 × 800)
  const CW = 620, CH = 800;
  const corner = p => painted(`corner-${p.id}`, CW, CH, ctx => {
    [[90, 640, 430, -1.42, 3], [120, 650, 400, -1.05, 5], [150, 660, 400, -0.62, 8], [150, 690, 410, -0.24, 11], [40, 600, 360, -1.62, 13], [170, 700, 330, 0.02, 17]]
      .forEach(a => sprig(ctx, a[0], a[1], a[2], a[3], p, a[4]));
    bud(ctx, 262, 420, 34, 0.5, p);
    bud(ctx, 410, 590, 30, 1.1, p);
    peony(ctx, 60, 490, 92, p, 21);
    peony(ctx, 285, 655, 84, p, 34);
    peony(ctx, 125, 632, 138, p, 55);
    peony(ctx, 215, 520, 62, p, 89);
  });
  function putCorner(ctx, p, x, y, h, flipX, flipY) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.drawImage(corner(p), 0, -h, (h * CW) / CH, h);
    ctx.restore();
  }
  // Couronne d'eucalyptus autour d'un médaillon de rayon 330 (canvas 1000 × 1000)
  const wreath = p => painted(`wreath-${p.id}`, 1000, 1000, ctx => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283, R = 352 + (i % 3) * 16;
      sprig(ctx, 500 + Math.cos(a) * R, 500 + Math.sin(a) * R, 150, a + Math.PI / 2 + (i % 2 ? 0.42 : -0.12), p, i + 40);
    }
    const at = (deg, R, r, s) => peony(ctx, 500 + Math.cos(deg * 0.01745) * R, 500 + Math.sin(deg * 0.01745) * R, r, p, s);
    at(128, 392, 66, 4); at(168, 396, 58, 7); at(147, 386, 88, 9);
    at(-52, 396, 60, 12); at(-14, 398, 52, 15); at(-33, 388, 78, 18);
  });
  function wash(ctx, W, H, p, spots) {
    for (const [x, y, r, c, a] of spots) {
      const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W);
      g.addColorStop(0, alpha(c, a)); g.addColorStop(0.6, alpha(c, a * 0.5)); g.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // --- Textes communs ----------------------------------------------------------------------
  const whenWhere = c => [c.time, c.place].filter(Boolean).join('  ·  ');
  const title = (c, text) => (c.std ? 'Save the Date' : text);
  const initials = c => c.names.map(n => Array.from(n)[0].toLocaleUpperCase('fr-FR'));
  const where = (c, color, size = 27, gap = 14) => whenWhere(c) && (c.std
    ? { text: c.place, font: SANS, weight: 600, size: size + 1, ls: 0.22, upper: true, gap, lh: 1.45, color }
    : { text: whenWhere(c), font: SANS, weight: 500, size, ls: 0.05, gap, lh: 1.5, color });
  const words = (c, color, gap = 12) => c.text && { text: c.text, font: BODY, weight: 500, italic: true, size: 37, gap, lh: 1.24, color };
  const row = (c, o) => c.date && dateRow(c.date, o);
  const story = H => H > 1500;
  // Zones sûres des stories : l'interface de WhatsApp et d'Instagram recouvre les bords
  const foot = (H, base) => (story(H) ? Math.max(base, 120) : base);

  // === 1. Botanique : couronne d'eucalyptus et pivoines =========================================
  function botanique(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, p.paper);
    wash(ctx, W, H, p, [[0.05, 0.1, 0.6, p.petal2, 0.26], [0.95, 0.35, 0.6, p.leaf, 0.26], [0.1, 0.95, 0.6, p.leaf, 0.22], [0.95, 0.98, 0.5, p.petal2, 0.24]]);
    const sq = H === W, tw = sq ? 460 : W - 190;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Nous nous marions'), font: c.std ? HAND : SANS, weight: c.std ? 400 : 500, size: c.std ? 92 : 24, ls: c.std ? 0 : 0.3, upper: !c.std, lh: 1.15, color: p.label },
      { names: c.names, font: c.std ? CAPS : HAND, size: c.std ? 46 : 148, lh: c.std ? 1.5 : 1.02, gap: 4, color: p.main },
      row(c, { size: c.std ? 170 : 116, color: p.main, line: p.metal, gap: c.std ? 18 : 40, font: DIDOT }),
      where(c, p.ink), words(c, p.soft),
    ], tw, sq ? H - 150 : H * 0.42, story(H) ? 1.16 : 1);
    const ty = sq ? (H - f.h) / 2 : H - foot(H, 66) - f.h;
    // Rayon du médaillon : la couronne déborde de moitié autour
    const box = sq ? { x: 4, y: 20, w: 560, h: H - 40 } : { x: 0, y: story(H) ? 70 : 10, w: W, h: ty - (story(H) ? 90 : 20) };
    const circle = (cx, cy, r) => ({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, shape: 'oval' });
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    let slots;
    if (n === 1) slots = [circle(cx, cy, Math.min(box.w, box.h) * 0.355)];
    else {
      const r = Math.min(box.w, box.h) * (sq || story(H) ? 0.32 : 0.34), d = r * (n === 2 ? 0.8 : 0.58);
      const flat = !sq && !story(H);
      if (n === 2) slots = flat
        ? [circle(cx - r * 0.72, cy, r), circle(cx + r * 1.02, cy + r * 0.28, d)]
        : [circle(cx, cy - d * 0.95, r), circle(cx + r * 0.1, cy + r * 1.02, d)];
      else slots = flat
        ? [circle(cx, cy - r * 0.12, r), circle(cx - r * 1.42, cy + r * 0.42, d), circle(cx + r * 1.42, cy + r * 0.42, d)]
        : [circle(cx, cy - r * 0.62, r), circle(cx - d * 1.08, cy + r * 0.98, d), circle(cx + d * 1.08, cy + r * 0.98, d)];
    }
    // Le groupe (couronne comprise) est ramené dans la zone des photos
    const ext = slots.map((s, i) => ({ x: s.x + s.w / 2, y: s.y + s.h / 2, r: (s.w / 2) * (i ? 1.05 : 1.33) }));
    const x0 = Math.min(...ext.map(e => e.x - e.r)), x1 = Math.max(...ext.map(e => e.x + e.r));
    const y0 = Math.min(...ext.map(e => e.y - e.r)), y1 = Math.max(...ext.map(e => e.y + e.r));
    const z = Math.min((box.w - 16) / (x1 - x0), box.h / (y1 - y0));
    slots = slots.map(s => ({ ...s, x: cx + (s.x - (x0 + x1) / 2) * z, y: cy + (s.y - (y0 + y1) / 2) * z, w: s.w * z, h: s.h * z }));
    const put = s => { const k = s.w / 700; ctx.drawImage(wreath(p), s.x + s.w / 2 - 500 * k, s.y + s.h / 2 - 500 * k, 1000 * k, 1000 * k); };
    put(slots[0]);
    return {
      slots,
      under(s, i) { slotPath(ctx, { ...s, x: s.x - 11, y: s.y - 11, w: s.w + 22, h: s.h + 22 }); ctx.fillStyle = p.paper; ctx.fill(); if (i) outline(ctx, s, 11, foil(ctx, W, H, p.metal), 2.5); },
      over(s, i) { if (!i) outline(ctx, s, 5, foil(ctx, W, H, p.metal), 2.5); },
      after() { drawFlow(ctx, f, sq ? 578 : 95, ty, tw); },
    };
  }

  // === 2. Royal : gala art déco sur fond profond ===================================================
  function royal(ctx, W, H, c, n, p) {
    ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, H);
    wash(ctx, W, H, p, [[0.5, 0.3, 0.8, p.gold, 0.13]]);
    const g = foil(ctx, W, H, p.gold);
    ctx.strokeStyle = g;
    // Cadre à gradins
    [[34, 4, 46], [50, 1.5, 46]].forEach(([m, lw, s]) => {
      ctx.lineWidth = lw; ctx.beginPath();
      const X = W - m, Y = H - m;
      [[m + s, m], [X - s, m], [X - s, m + s / 2], [X - s / 2, m + s / 2], [X - s / 2, m + s], [X, m + s], [X, Y - s], [X - s / 2, Y - s], [X - s / 2, Y - s / 2], [X - s, Y - s / 2], [X - s, Y], [m + s, Y], [m + s, Y - s / 2], [m + s / 2, Y - s / 2], [m + s / 2, Y - s], [m, Y - s], [m, m + s], [m + s / 2, m + s], [m + s / 2, m + s / 2], [m + s, m + s / 2]].forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath(); ctx.stroke();
    });
    // Éventail derrière la photo
    const fan = (x, y, R) => {
      ctx.save(); ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.55;
      for (let i = 0; i <= 36; i++) { const a = Math.PI + (Math.PI * i) / 36; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * R * 0.3, y + Math.sin(a) * R * 0.3); ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); ctx.stroke(); }
      for (const k of [1, 0.96]) { ctx.beginPath(); ctx.arc(x, y, R * k, Math.PI, 0); ctx.stroke(); }
      ctx.restore();
    };
    const sq = H === W, tw = sq ? 440 : W - 250;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Ils se disent oui'), font: c.std ? SCRIPT : SANS, weight: c.std ? 400 : 500, size: c.std ? 104 : 23, ls: c.std ? 0 : 0.34, upper: !c.std, lh: c.std ? 1.1 : 1.4, color: g },
      { names: c.names, font: CAPS, size: c.std ? 54 : 88, ls: 0.02, lh: 1.22, gap: 8, color: p.on, stack: !c.std && !sq && story(H) },
      row(c, { size: c.std ? 176 : 116, color: g, side: p.on, line: p.gold, gap: 20, font: CAPS }),
      where(c, p.gold), words(c, mix(p.on, p.dark, 0.15)),
    ], tw, sq ? H - 230 : H * 0.44, story(H) ? 1.12 : 1);
    const P = 104, ty = sq ? (H - f.h) / 2 : H - Math.max(P, foot(H, P)) - f.h;
    const box = sq ? { x: P, y: P + 20, w: 400, h: H - P * 2 - 40 } : { x: P + 26, y: P + (story(H) ? 30 : 8), w: W - P * 2 - 52, h: ty - P - (story(H) ? 80 : 48) };
    let slots;
    if (n === 1) { const w = Math.min(box.w, box.h * 0.82), h = Math.min(box.h, w * 1.4); slots = [{ x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }]; }
    else slots = sq && n === 2
      ? [0, 1].map(i => ({ x: box.x, y: box.y + i * (box.h / 2 + 15), w: box.w, h: box.h / 2 - 15 }))
      : mosaic(n, box.x, box.y, box.w, box.h, 34);
    slots.forEach(s => { s.shape = 'octo'; });
    const s0 = slots[0];
    if (!sq && n === 1 && !story(H)) fan(W / 2, s0.y + s0.h * 0.62, Math.min(W / 2 - 74, s0.h * 0.62 + 20));
    return {
      slots,
      under(s) { slotPath(ctx, { ...s, x: s.x - 15, y: s.y - 15, w: s.w + 30, h: s.h + 30 }); ctx.fillStyle = p.dark; ctx.fill(); },
      over(s) { outline(ctx, s, 0, g, 4); outline(ctx, s, 12, g, 1.6); },
      after() { drawFlow(ctx, f, sq ? 548 : 125, ty, tw); },
    };
  }

  // === 3. Magazine : couverture, prénoms en titre ======================================================
  function magazine(ctx, W, H, c, n, p) {
    ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, H);
    const P = 64, top = story(H) ? 130 : 58;
    const head = fitFlow(ctx, [
      { one: true, text: title(c, 'Le mariage de'), font: SANS, weight: 600, size: c.std ? 34 : 23, ls: 0.42, upper: true, color: p.gold },
      { names: c.names, font: DIDOT, size: 168, lh: 1.04, gap: 6, upper: true, color: '#ffffff' },
    ], W - P * 2, H * 0.26, story(H) ? 0.8 : 1);
    const footer = fitFlow(ctx, [
      c.date && { one: true, text: c.std ? c.dateLong : c.dateDots, font: DIDOT, size: c.std ? 92 : 104, lh: 1.12, color: '#ffffff' },
      rule(W - P * 2, alpha(p.gold, 0.9), 16, 2),
      where(c, p.gold, 28, 18), words(c, '#f3ece4', 8),
    ], W - P * 2, H * 0.3, story(H) ? 1.1 : 1);
    const fy = H - foot(H, 58) - footer.h, y0 = n === 1 ? 0 : top + head.h + 26; // plusieurs photos : titre au-dessus, visages dégagés
    const end = fy + footer.h * (n === 3 ? 0.04 : 0.35);
    return {
      slots: mosaic(n, 0, y0, W, end - y0, 8),
      after() {
        const g = ctx.createLinearGradient(0, 0, 0, top + head.h + 130);
        [[0, 0.82], [0.55, 0.55], [1, 0]].forEach(([t, a]) => g.addColorStop(t, alpha(p.dark, a)));
        if (n === 1) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, top + head.h + 130); }
        fade(ctx, W, H, fy - H * (n === 3 ? 0.04 : 0.1), end, p.dark);
        drawFlow(ctx, head, P, top, W - P * 2);
        drawFlow(ctx, footer, P, fy, W - P * 2, 'left');
      },
    };
  }

  // === 4. Faire-part : carton posé sur la photo ===========================================================
  function fairepart(ctx, W, H, c, n, p) {
    ctx.fillStyle = p.main; ctx.fillRect(0, 0, W, H);
    const cw = W - 170, pad = 58;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Le mariage de'), font: c.std ? SCRIPT : SANS, weight: c.std ? 400 : 500, size: c.std ? 108 : 21, ls: c.std ? 0 : 0.24, upper: !c.std, lh: c.std ? 1.05 : 1.5, color: p.label },
      { names: c.names, font: c.std ? SERIF : 'Pinyon Script', size: c.std ? 50 : 122, lh: c.std ? 1.35 : 1.1, gap: 2, color: p.main },
      flourish(300, 2, p.metal),
      row(c, { size: c.std ? 150 : 108, color: p.main, line: p.metal, gap: 14, font: DIDOT }),
      where(c, p.ink, 26, 12), words(c, p.soft, 8),
    ].filter((x, i) => !(i === 2 && H === W)), cw - pad * 2 - 20, H * (H === W ? 0.4 : 0.38), story(H) ? 1.14 : 1);
    const ch = f.h + pad * 2, y = H - foot(H, 56) - ch, x = (W - cw) / 2, end = y + ch * (n === 3 ? 0.05 : 0.22);
    return {
      slots: mosaic(n, 0, 0, W, end, 8),
      after() {
        ctx.fillStyle = foil(ctx, W, H, p.gold);
        ctx.fillRect(0, end, W, 5);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.38)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
        ctx.fillStyle = p.paper; ctx.fillRect(x, y, cw, ch);
        ctx.restore();
        ctx.strokeStyle = foil(ctx, W, H, p.metal);
        // Filet intérieur aux angles rentrants
        for (const [m, lw] of [[18, 3], [27, 1.3]]) {
          const X = x + cw - m, Y = y + ch - m, a = x + m, b = y + m, r = 26;
          ctx.lineWidth = lw; ctx.beginPath();
          ctx.moveTo(a + r, b); ctx.lineTo(X - r, b); ctx.arc(X, b, r, Math.PI, Math.PI / 2, true);
          ctx.lineTo(X, Y - r); ctx.arc(X, Y, r, -Math.PI / 2, Math.PI, true);
          ctx.lineTo(a + r, Y); ctx.arc(a, Y, r, 0, -Math.PI / 2, true);
          ctx.lineTo(a, b + r); ctx.arc(a, b, r, Math.PI / 2, 0, true);
          ctx.closePath(); ctx.stroke();
        }
        drawFlow(ctx, f, x + pad + 10, y + pad, cw - pad * 2 - 20);
      },
    };
  }

  // === 5. Riviera : grande arche aux bandes de couleur =======================================================
  function riviera(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, p.paper);
    const sq = H === W, tw = sq ? 440 : W - 190;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Nous nous marions'), font: c.std ? FINE : SANS, weight: c.std ? 400 : 500, size: c.std ? 84 : 24, ls: c.std ? 0.02 : 0.3, upper: !c.std, lh: 1.25, color: p.label },
      { names: c.names, font: FINE, size: c.std ? 56 : 128, lh: c.std ? 1.35 : 1.08, gap: 6, color: p.main },
      row(c, { size: c.std ? 176 : 124, color: p.main, line: p.metal, gap: 20, font: DIDOT }),
      where(c, p.ink), words(c, p.soft),
    ], tw, sq ? H - 150 : H * 0.4, story(H) ? 1.18 : 1);
    const ty = sq ? (H - f.h) / 2 : H - foot(H, 62) - f.h;
    const band = sq ? 20 : 30, bands = [p.main, p.petal2, p.tint], out = band * bands.length;
    const top = (story(H) ? 110 : 52) + out, bottom = sq ? H : ty - (story(H) ? 60 : 38);
    const w = sq ? 390 : Math.min(W - 200 - out * 2 + 60, (bottom - top) * (story(H) ? 0.9 : 1.05)), x = sq ? 40 + out : (W - w) / 2, h = bottom - top;
    bands.slice().reverse().forEach((col, i) => {
      const o = band * (bands.length - i);
      slotPath(ctx, { x: x - o, y: top - o, w: w + o * 2, h: h + o, shape: 'arch' });
      ctx.fillStyle = col; ctx.fill();
    });
    slotPath(ctx, { x: x - 6, y: top - 6, w: w + 12, h: h + 6, shape: 'arch' }); ctx.fillStyle = p.paper; ctx.fill();
    const g = 8, hw = (w - g) / 2, up = h * 0.62;
    const slots = n === 1 ? [{ x, y: top, w, h, shape: 'arch' }]
      : n === 2 && sq ? [{ x, y: top, w, h: h * 0.54, shape: 'arch' }, { x, y: top + h * 0.54 + g, w, h: h * 0.46 - g }]
      : n === 2 ? [{ x, y: top, w: hw, h, shape: 'archL' }, { x: x + hw + g, y: top, w: hw, h, shape: 'archR' }]
        : [{ x, y: top, w, h: up, shape: 'arch' }, { x, y: top + up + g, w: hw, h: h - up - g }, { x: x + hw + g, y: top + up + g, w: hw, h: h - up - g }];
    return {
      slots,
      after() {
        if (!sq) { ctx.fillStyle = foil(ctx, W, H, p.metal); ctx.fillRect(x - out - 40, bottom, w + out * 2 + 80, 3); }
        drawFlow(ctx, f, sq ? W - 62 - tw : 95, ty, tw);
      },
    };
  }

  // === 6. Blason : monogramme sur bloc de couleur ===============================================================
  function blason(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, p.paper);
    const r = H === W ? 74 : 96, P = 62;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Le mariage de'), font: c.std ? SCRIPT : BODY, italic: !c.std, weight: c.std ? 400 : 500, size: c.std ? 112 : 42, lh: 1.1, color: p.label },
      { names: c.names, font: CAPS, size: c.std ? 50 : 82, lh: 1.25, gap: 4, color: p.main },
      c.std ? row(c, { size: 150, color: p.main, line: p.metal, gap: 12, font: CAPS })
        : c.date && { one: true, text: c.dateLong, font: SERIF, size: 40, gap: 10, lh: 1.3, color: p.ink },
      where(c, p.label, 26, 10), words(c, p.soft, 8),
    ], W - 180, H * 0.37, story(H) ? 1.24 : 1);
    const ty = H - foot(H, 54) - f.h, py = ty - r - 24, px = story(H) ? 100 : P;
    const block = py - (H === W ? 90 : 150);
    ctx.fillStyle = p.main; ctx.fillRect(0, 0, W, block);
    // Semis de losanges ton sur ton
    ctx.fillStyle = alpha(p.gold, 0.17);
    for (let y = 26, k = 0; y < block - 10; y += 38, k++) for (let x = k % 2 ? 0 : 38; x <= W; x += 76) {
      ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 6, y); ctx.fill();
    }
    const g = foil(ctx, W, H, p.gold);
    ctx.fillStyle = g; ctx.fillRect(0, block, W, 5);
    const box = { x: P + 34, y: px, w: W - (P + 34) * 2, h: py - px };
    ctx.fillStyle = p.paper; ctx.fillRect(box.x - 16, box.y - 16, box.w + 32, box.h + 32);
    ctx.strokeStyle = foil(ctx, W, H, p.metal); ctx.lineWidth = 3; ctx.strokeRect(box.x - 16, box.y - 16, box.w + 32, box.h + 32);
    return {
      slots: mosaic(n, box.x, box.y, box.w, box.h, 10),
      after() {
        const cx = W / 2, disc = (rad, fill) => { ctx.beginPath(); ctx.arc(cx, py, rad, 0, 7); ctx.fillStyle = fill; ctx.fill(); };
        disc(r + 10, p.paper); disc(r, p.main);
        ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, py, r - 7, 0, 7); ctx.stroke();
        ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, py, r - 14, 0, 7); ctx.stroke();
        const [a, b] = initials(c), m = flow(ctx, [{ text: `${a}·${b}`, font: CAPS, size: r * 0.62, lh: 1, color: g }], r * 1.4, 1);
        drawFlow(ctx, m, cx - r * 0.7, py - m.h / 2, r * 1.4);
        drawFlow(ctx, f, 90, ty, W - 180);
      },
    };
  }

  // === 7. Galerie : tirages photo posés sur un fond teinté =========================================================
  function galerie(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, p.tint);
    wash(ctx, W, H, p, [[0.15, 0.1, 0.7, '#ffffff', 0.55], [0.9, 0.9, 0.7, p.petal2, 0.22]]);
    const sq = H === W, tw = sq ? 430 : W - 180;
    const f = fitFlow(ctx, [
      { names: c.names, font: c.std ? CAPS : HAND, size: c.std ? 46 : 160, lh: c.std ? 1.5 : 1, color: p.main },
      { one: true, text: title(c, 'se marient'), font: c.std ? HAND : SANS, weight: c.std ? 400 : 500, size: c.std ? 130 : 25, ls: c.std ? 0 : 0.34, upper: !c.std, gap: c.std ? 8 : 26, lh: c.std ? 1 : 1.4, color: c.std ? p.main : p.label },
      row(c, { size: c.std ? 170 : 122, color: p.main, line: p.metal, gap: 22, font: DIDOT }),
      where(c, p.ink), words(c, p.soft),
    ], tw, sq ? H - 140 : H * 0.4, story(H) ? 1.16 : 1);
    const ty = sq ? (H - f.h) / 2 : H - foot(H, 60) - f.h, t0 = story(H) ? 110 : 56;
    const box = sq ? { x: 56, y: 60, w: 480, h: H - 120 } : { x: 90, y: t0, w: W - 180, h: ty - t0 - (story(H) ? 90 : 56) };
    const print = (cx, cy, w, h, rot) => ({ x: box.x + cx * box.w - w / 2, y: box.y + cy * box.h - h / 2, w, h, rot });
    const { w: bw, h: bh } = box, wide = bw > bh * 1.02;
    let slots;
    if (n === 1) { const w = Math.min(bw * 0.86, bh * 0.8); slots = [print(0.5, 0.48, w, Math.min(bh * 0.88, w * 1.24), -0.035)]; }
    else if (wide) {
      slots = n === 2
        ? [print(0.27, 0.47, bw * 0.45, bh * 0.82, -0.055), print(0.73, 0.52, bw * 0.45, bh * 0.82, 0.045)]
        : [print(0.18, 0.45, bw * 0.31, bh * 0.66, -0.08), print(0.82, 0.45, bw * 0.31, bh * 0.66, 0.08), print(0.5, 0.52, bw * 0.36, bh * 0.8, 0.012)];
    } else {
      slots = n === 2
        ? [print(0.4, 0.25, bw * 0.7, bh * 0.45, -0.05), print(0.6, 0.74, bw * 0.7, bh * 0.45, 0.045)]
        : [print(0.5, 0.27, bw * 0.8, bh * 0.5, -0.03), print(0.27, 0.78, bw * 0.45, bh * 0.36, 0.05), print(0.74, 0.77, bw * 0.45, bh * 0.36, -0.045)];
    }
    return {
      slots,
      under(s) {
        const b = 18, low = 46;
        ctx.save();
        ctx.shadowColor = alpha(p.ink, 0.34); ctx.shadowBlur = 34; ctx.shadowOffsetY = 14;
        ctx.fillStyle = '#fffdf9'; ctx.fillRect(s.x - b, s.y - b, s.w + b * 2, s.h + b + low);
        ctx.restore();
      },
      after() { drawFlow(ctx, f, sq ? W - 56 - tw : 90, ty, tw); },
    };
  }

  // === 8. Constellation : nuit étoilée et anneaux d'or ==================================================================
  function constellation(ctx, W, H, c, n, p) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, mix(p.dark, '#000000', 0.35)); bg.addColorStop(0.55, p.dark); bg.addColorStop(1, mix(p.dark, p.main, 0.6));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    wash(ctx, W, H, p, [[0.8, 0.12, 0.6, p.petal2, 0.13], [0.1, 0.55, 0.6, p.gold, 0.09]]);
    const star = (x, y, s) => { ctx.fillStyle = p.gold; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, d = i % 2 ? s * 0.16 : s; ctx.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); } ctx.fill(); };
    const sq = H === W, tw = sq ? 450 : W - 170, g = foil(ctx, W, H, p.gold);
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Nous nous marions'), font: c.std ? SCRIPT : SANS, weight: c.std ? 400 : 500, size: c.std ? 122 : 22, ls: c.std ? 0 : 0.32, upper: !c.std, lh: c.std ? 1.05 : 1.4, color: g },
      { names: c.names, font: c.std ? SERIF : SCRIPT, size: c.std ? 54 : 146, lh: c.std ? 1.35 : 1.1, gap: 4, color: p.on },
      row(c, { size: c.std ? 176 : 122, color: g, side: p.on, line: p.gold, gap: 26, font: DIDOT }),
      where(c, p.gold), words(c, mix(p.on, p.dark, 0.12)),
    ], tw, sq ? H - 150 : H * 0.42, story(H) ? 1.16 : 1);
    const ty = sq ? (H - f.h) / 2 : H - foot(H, 64) - f.h, t0 = story(H) ? 130 : 66;
    const r = rng(77);
    for (let i = 0; i < 260; i++) {
      const s = r() ** 5 * 3.4 + 0.8;
      const x = r() * W, y = r() * H;
      if (y > ty - 24 && y < ty + f.h + 24 && (!sq || x > W / 2)) continue; // rien derrière les textes
      ctx.fillStyle = alpha(i % 3 ? '#ffffff' : p.gold, 0.25 + r() * 0.6);
      ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
    }
    const box = sq ? [66, 130, 440, H - 260] : [110, t0, W - 220, ty - t0 - 62];
    const slots = n === 1 ? (() => { const d = Math.min(box[2], box[3]); return [{ x: box[0] + (box[2] - d) / 2, y: box[1] + (box[3] - d) / 2, w: d, h: d, shape: 'oval' }]; })() : ovals(n, ...box);
    const s0 = slots[0], cx = s0.x + s0.w / 2, cy = s0.y + s0.h / 2;
    ctx.strokeStyle = g;
    [[1.13, 1.6, 0.9], [1.26, 1.2, 0.5], [1.42, 1, 0.3]].forEach(([k, lw, a], i) => {
      ctx.globalAlpha = a; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(cx, cy, (s0.w / 2) * k, (s0.h / 2) * k, 0, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      const t = [-0.7, 2.5, -2.3][i]; star(cx + Math.cos(t) * (s0.w / 2) * k, cy + Math.sin(t) * (s0.h / 2) * k, [26, 20, 16][i]);
    });
    return {
      slots,
      under(s) { if (n > 1) { slotPath(ctx, { ...s, x: s.x - 14, y: s.y - 14, w: s.w + 28, h: s.h + 28 }); ctx.fillStyle = p.dark; ctx.fill(); } },
      over(s) { outline(ctx, s, 3, g, 5); },
      after() { drawFlow(ctx, f, sq ? W - 56 - tw : 85, ty, tw); },
    };
  }

  // === 9. Épure : colonne de couleur et date verticale ====================================================================
  function epure(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, p.paper);
    const col = H === W ? 210 : 250, P = 66;
    const f = fitFlow(ctx, [
      { names: c.names, font: FINE, size: c.std ? 84 : H === W ? 116 : 148, lh: 1.04, stack: H > W && !c.std, color: p.main },
      { one: true, text: title(c, 'Nous nous marions'), font: c.std ? HAND : SANS, weight: c.std ? 400 : 500, size: c.std ? 110 : 23, ls: c.std ? 0 : 0.32, upper: !c.std, gap: 22, lh: c.std ? 1.05 : 1.7, color: p.label },
      c.date && { one: true, text: c.dateLong, font: SERIF, size: c.std ? 58 : 40, gap: 6, lh: 1.3, color: p.ink },
      where(c, p.ink, 27, 8), words(c, p.soft, 8),
    ], W - P * 2, H * 0.4, story(H) ? 1.18 : 1);
    const ty = H - foot(H, 54) - f.h, h = ty - (story(H) ? 60 : 30);
    ctx.fillStyle = p.main; ctx.fillRect(0, 0, col, h);
    const g = foil(ctx, W, H, p.gold);
    ctx.fillStyle = g; ctx.fillRect(col, 0, 5, h);
    return {
      slots: mosaic(n, col + 5, 0, W - col - 5, h, 8),
      after() {
        const [a, b] = initials(c);
        const big = flow(ctx, [{ text: c.date ? `${pad2(c.date.day)}.${c.dateDots.slice(3, 5)}.${c.dateDots.slice(8)}` : `${a} & ${b}`, font: DIDOT, size: col * 0.66, lh: 1, color: g }], h - 90, 1);
        ctx.save();
        ctx.translate(col / 2, h / 2); ctx.rotate(-Math.PI / 2);
        drawFlow(ctx, big, -(h - 90) / 2, -big.h / 2, h - 90);
        ctx.restore();
        drawFlow(ctx, f, P, ty, W - P * 2, 'left');
      },
    };
  }

  // === 10. Pivoines : médaillons et bouquets d'angle ==========================================================================
  function pivoines(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, mix(p.paper, p.tint, 0.45));
    const sq = H === W, tw = sq ? 460 : W - 200;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Le mariage de'), font: c.std ? SCRIPT : BODY, italic: !c.std, weight: c.std ? 400 : 500, size: c.std ? 122 : 44, lh: 1.08, color: p.label },
      { names: c.names, font: c.std ? SERIF : SCRIPT, size: c.std ? 52 : 142, lh: c.std ? 1.35 : 1.12, gap: 2, color: p.main },
      row(c, { size: c.std ? 166 : 118, color: p.main, line: p.metal, gap: 14 }),
      where(c, p.ink), words(c, p.soft),
    ], tw, sq ? 720 : H * 0.42, story(H) ? 1.16 : 1);
    const ty = sq ? (H - f.h) / 2 : H - foot(H, 60) - f.h, t0 = story(H) ? 120 : 56, bh = story(H) ? 560 : 430;
    const flowers = () => {
      if (sq) { putCorner(ctx, p, 0, H, 440); putCorner(ctx, p, W, 0, 270, true, true); return; }
      putCorner(ctx, p, 0, ty + 34, bh); putCorner(ctx, p, W, ty + 34, bh, true);
      putCorner(ctx, p, 0, 0, bh * 0.62, false, true); putCorner(ctx, p, W, 0, bh * 0.62, true, true);
    };
    if (n === 3) flowers(); // les petits médaillons touchent les bouquets : les fleurs passent dessous
    return {
      slots: sq ? ovals(n, 62, 110, 440, H - 220) : ovals(n, 100, t0, W - 200, ty - t0 - 34),
      under(s) { slotPath(ctx, { ...s, x: s.x - 14, y: s.y - 14, w: s.w + 28, h: s.h + 28 }); ctx.fillStyle = p.paper; ctx.fill(); },
      over(s) { outline(ctx, s, 7, foil(ctx, W, H, p.metal), 3); },
      after() { if (n !== 3) flowers(); drawFlow(ctx, f, sq ? 552 : 100, ty, tw); },
    };
  }

  // === 11. Classique : arches et double filet ==================================================================================
  function classique(ctx, W, H, c, n, p) {
    paperBg(ctx, W, H, p.paper);
    const g = foil(ctx, W, H, p.metal);
    ctx.strokeStyle = ctx.fillStyle = g;
    ctx.lineWidth = 4; ctx.strokeRect(34, 34, W - 68, H - 68);
    ctx.lineWidth = 1.5; ctx.strokeRect(50, 50, W - 100, H - 100);
    for (const [x, y] of [[50, 50], [W - 50, 50], [50, H - 50], [W - 50, H - 50]]) {
      ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 16, y); ctx.lineTo(x, y + 16); ctx.lineTo(x - 16, y); ctx.fill();
    }
    const P = 96, sq = H === W, tx = P + 464, tw = sq ? W - P - tx + 10 : W - 250;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Nous nous marions'), font: c.std ? 'Pinyon Script' : SANS, weight: c.std ? 400 : 500, size: c.std ? 104 : 25, ls: c.std ? 0 : 0.3, upper: !c.std, lh: c.std ? 1.1 : 1.3, color: p.label },
      { names: c.names, font: c.std ? SERIF : 'Pinyon Script', size: c.std ? 52 : 134, lh: c.std ? 1.35 : 1.12, gap: 6, color: p.main },
      !c.std && flourish(380, 6, p.metal),
      c.std ? row(c, { size: 160, color: p.main, line: p.metal, gap: 16 }) : c.date && { one: true, text: c.dateLong, font: SERIF, size: 40, gap: 18, lh: 1.35, color: p.ink },
      where(c, p.ink), words(c, p.soft, 14),
    ], tw, sq ? H - P * 2 : H * 0.44, story(H) ? 1.16 : 1);
    const ty = sq ? (H - f.h) / 2 : H - P - f.h;
    return {
      slots: sq ? arches(n, P + 6, P + 6, 420, H - P * 2 - 12) : arches(n, P + 14, P + 14, W - P * 2 - 28, ty - P - 58),
      over(s) { outline(ctx, s, 10, g, 2.5); },
      after() { drawFlow(ctx, f, sq ? tx : 125, ty, tw); },
    };
  }

  // === 12. Moderne : photo pleine page, texte à gauche ===========================================================================
  function moderne(ctx, W, H, c, n, p) {
    const dark = mix(p.dark, '#000000', 0.25).match(/\d+/g).reduce((s, v) => s + pad2((+v).toString(16)), '#');
    ctx.fillStyle = dark; ctx.fillRect(0, 0, W, H);
    const P = 76, tall = H > W;
    const f = fitFlow(ctx, [
      { one: true, text: title(c, 'Mariage'), font: SANS, weight: 600, size: c.std ? 34 : 24, ls: 0.42, upper: true, color: p.gold },
      { names: c.names, stack: tall, font: SERIF, size: tall ? 122 : 100, lh: 1.08, gap: 10, color: '#ffffff' },
      rule(110, p.gold, 24),
      c.date && { one: true, text: c.std ? c.dateLong : c.dateDots, font: SANS, weight: 400, size: c.std ? 54 : 58, ls: c.std ? 0 : 0.08, gap: 24, lh: 1.2, color: '#ffffff' },
      where(c, p.gold, 28, 8), words(c, mix(p.on, dark, 0.12)),
    ], W - P * 2, H * (tall ? 0.42 : 0.46), story(H) ? 1.2 : 1);
    const ty = H - foot(H, P) - f.h;
    // À trois photos, les plus basses s'arrêtent au-dessus des prénoms pour garder les visages visibles
    const end = ty + f.h * (n === 3 ? 0.06 : 0.42);
    return {
      slots: mosaic(n, 0, 0, W, end, 8),
      after() { fade(ctx, W, H, ty - H * (n === 3 ? 0.06 : 0.13), end, dark); drawFlow(ctx, f, P, ty, W - P * 2, 'left'); },
    };
  }

  // === Save the date « Signature » : 1 photo plein cadre, 2 photos et médaillon =====================================================
  function signature(ctx, W, H, c, n, p) {
    const sq = H === W, tall = story(H);
    if (n === 1) {
      ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, H);
      const g = foil(ctx, W, H, p.gold);
      const f = fitFlow(ctx, [
        { one: true, text: 'Save the Date', font: SCRIPT, size: 132, lh: 1.05, color: g },
        { names: c.names, font: SERIF, size: 54, lh: 1.25, gap: 6, color: p.on },
        row(c, { size: 214, color: p.on, line: p.gold, gap: 26 }),
        where(c, p.gold, 29, 22), words(c, p.on, 10),
      ], W - 200, H * (sq ? 0.56 : 0.48), tall ? 1.2 : 1);
      const ty = H - (tall ? 130 : 78) - f.h, end = ty + f.h * 0.4;
      return {
        slots: [{ x: 0, y: 0, w: W, h: end }],
        after() {
          fade(ctx, W, H, ty - H * (sq ? 0.08 : 0.13), end, p.dark);
          ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.strokeRect(36, 36, W - 72, H - 72);
          drawFlow(ctx, f, 100, ty, W - 200);
        },
      };
    }
    paperBg(ctx, W, H, p.paper);
    const r = c.date ? (sq ? 142 : tall ? 205 : 172) : 0;
    const f = fitFlow(ctx, [
      { one: true, text: 'Save the Date', font: SCRIPT, size: 128, lh: 1.08, color: p.main },
      { names: c.names, font: SERIF, size: 54, lh: 1.25, gap: 2, color: p.ink },
      where(c, p.label, 27, 12), words(c, p.soft, 8),
    ], W - 180, H * 0.34, tall ? 1.25 : 1);
    const ty = H - (tall ? 110 : 56) - f.h, ph = ty - (r ? r + 24 : 40);
    return {
      slots: mosaic(2, 0, 0, W, ph, 10),
      after() {
        ctx.fillStyle = foil(ctx, W, H, p.metal); ctx.fillRect(0, ph, W, 4);
        if (c.date) medallion(ctx, W / 2, ph, r, c.date, p);
        drawFlow(ctx, f, 90, ty, W - 180);
      },
    };
  }
  function medallion(ctx, x, y, r, d, p) {
    const disc = (rad, fill) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fillStyle = fill; ctx.fill(); };
    disc(r + 12, p.paper); disc(r, p.main);
    ctx.beginPath(); ctx.arc(x, y, r - 12, 0, 7); ctx.strokeStyle = p.gold; ctx.lineWidth = 2; ctx.stroke();
    const f = flow(ctx, [
      { text: d.dayName, font: SANS, weight: 500, size: r * 0.13, ls: 0.2, upper: true, color: p.gold },
      { text: pad2(d.day), font: SERIF, size: r * 0.8, lh: 1.02, color: '#ffffff' },
      { text: d.month, font: SANS, weight: 600, size: r * 0.15, ls: 0.16, upper: true, gap: r * 0.08, color: '#ffffff' },
      { text: String(d.year), font: SANS, weight: 500, size: r * 0.14, ls: 0.2, lh: 1.4, color: p.gold },
    ], r * 1.5, 1);
    drawFlow(ctx, f, x - r * 0.75, y - f.h / 2, r * 1.5);
  }

  A.MODELS.push(
    { id: 'signature', name: 'Signature', palette: 'bordeaux', only: 'std', draw: signature },
    { id: 'botanique', name: 'Botanique', palette: 'sauge', draw: botanique },
    { id: 'royal', name: 'Royal', palette: 'emeraude', draw: royal },
    { id: 'fairepart', name: 'Faire-part', palette: 'bordeaux', draw: fairepart },
    { id: 'magazine', name: 'Magazine', palette: 'noir', draw: magazine },
    { id: 'constellation', name: 'Constellation', palette: 'nuit', draw: constellation },
    { id: 'pivoines', name: 'Pivoines', palette: 'blush', draw: pivoines },
    { id: 'riviera', name: 'Riviera', palette: 'terracotta', draw: riviera },
    { id: 'blason', name: 'Blason', palette: 'nuit', draw: blason },
    { id: 'galerie', name: 'Galerie', palette: 'prune', draw: galerie },
    { id: 'epure', name: 'Épure', palette: 'emeraude', draw: epure },
    { id: 'classique', name: 'Classique', palette: 'ivoire', draw: classique },
    { id: 'moderne', name: 'Moderne', palette: 'ivoire', draw: moderne },
  );
})();
