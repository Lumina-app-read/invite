/* Rendu canvas des affiches et « Save the date ».
   Tout est dessiné dans le navigateur : l'aperçu et l'export utilisent exactement le même code. */
(function () {
  'use strict';
  const D = window.Decor;

  const FORMATS = {
    '1:1': { w: 1080, h: 1080, name: 'Carré' },
    '4:5': { w: 1080, h: 1350, name: 'Portrait' },
    '9:16': { w: 1080, h: 1920, name: 'Story' },
  };
  const TEMPLATES = [
    { id: 'classique', name: 'Classique' },
    { id: 'moderne', name: 'Moderne' },
    { id: 'floral', name: 'Floral' },
  ];

  const INK = '#2a1a14', BROWN = '#4a2218', GOLD = '#b08a4f', GOLD_LIGHT = '#e7c983', CREAM = '#f6ece4', IVORY = '#fbf6ee', DARK = '#1d120e';
  const SCRIPT = 'Great Vibes', SERIF = 'Playfair Display', BODY = 'Cormorant Garamond', SANS = 'Montserrat';
  // Toutes les variantes dessinées sur le canvas (chargées avant le premier rendu et avant l'export)
  const FONTS = [
    `400 40px '${SCRIPT}'`, `400 40px 'Pinyon Script'`, `400 40px '${SERIF}'`,
    `italic 500 40px '${BODY}'`, `400 40px '${SANS}'`, `500 40px '${SANS}'`, `600 40px '${SANS}'`,
  ];

  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const pad2 = n => String(n).padStart(2, '0');

  // --- Ressources (polices, fleurs, papier) ---------------------------------------
  const art = {};
  function loadImage(src) {
    return new Promise((ok, ko) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => ko(new Error('Décor illisible'));
      im.src = src;
    });
  }
  // SVG → canvas, une seule fois : les rendus suivants restent rapides sur téléphone
  async function raster(svg, w, h) {
    const sized = svg.replace(/^<svg ([^>]*)>/, (_, a) => `<svg xmlns="http://www.w3.org/2000/svg" ${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`);
    const im = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(im, 0, 0, w, h);
    return c;
  }
  let artPromise = null;
  function loadArt() {
    artPromise ||= Promise.all([
      // cadre prolongé vers le bas : les fleurs basses du bouquet ne sont pas coupées
      raster(D.bouquet().replace('0 0 230 300', '0 0 230 330'), 690, 990).then(c => { art.bouquet = c; }),
      raster(D.flourish(GOLD), 960, 120).then(c => { art.flourish = c; }),
      loadImage(D.paper()).then(im => { art.paper = im; }),
    ]).catch(e => { artPromise = null; throw e; });
    return artPromise;
  }
  async function loadFonts() {
    const faces = await Promise.all(FONTS.map(f => document.fonts.load(f, 'Éàœ&0123')));
    if (faces.some(list => !list.length)) throw new Error('Police introuvable');
    await document.fonts.ready;
  }
  const loadAssets = () => Promise.all([loadFonts(), loadArt()]);

  // --- Texte --------------------------------------------------------------------------
  const fontOf = (it, size) => `${it.italic ? 'italic ' : ''}${it.weight || 400} ${size}px '${it.font}', serif`;

  // Interlettrage dessiné à la main : ctx.letterSpacing n'existe pas sur tous les navigateurs
  function widthOf(ctx, text, ls) {
    if (!ls) return ctx.measureText(text).width;
    const chars = Array.from(text);
    return chars.reduce((w, ch) => w + ctx.measureText(ch).width + ls, -ls);
  }
  function drawLine(ctx, text, x, y, ls) {
    if (!ls) { ctx.fillText(text, x, y); return; }
    for (const ch of Array.from(text)) {
      ctx.fillText(ch, x, y);
      x += ctx.measureText(ch).width + ls;
    }
  }
  function wrap(ctx, text, maxW, ls) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && widthOf(ctx, next, ls) > maxW) { out.push(line); line = word; } else line = next;
      }
      if (line) out.push(line);
    }
    return out;
  }

  // Met en page une pile d'éléments à l'échelle k → { h, ops }
  function flow(ctx, items, maxW, k) {
    const ops = [];
    let y = 0;
    for (const it of items) {
      y += (it.gap || 0) * k;
      if (it.draw) { // ornement ou bloc date
        const box = it.measure(ctx, maxW, k);
        ops.push({ y, box, draw: it.draw });
        y += box.h;
        continue;
      }
      let size = it.size * k;
      const ls = () => (it.ls || 0) * size;
      const text = s => (it.upper ? s.toLocaleUpperCase('fr-FR') : s);
      const widest = lines => Math.max(...lines.map(l => widthOf(ctx, l, ls())));
      ctx.font = fontOf(it, size);
      let lines;
      if (it.names) {
        const [a, b] = it.names.map(text);
        lines = [`${a} & ${b}`];
        // Prénoms longs : deux lignes plutôt qu'un texte minuscule
        if (it.stack || widest(lines) > maxW * 1.45) lines = [a, `& ${b}`];
      } else {
        lines = wrap(ctx, text(it.text), maxW, ls());
      }
      if (!lines.length) continue;
      const w = widest(lines);
      if (w > maxW) { size *= maxW / w; ctx.font = fontOf(it, size); }
      const lh = size * (it.lh || 1.3);
      lines.forEach((line, i) => {
        ops.push({ y: y + lh * i + lh / 2 + size * 0.34, line, font: ctx.font, ls: ls(), color: it.color, w: widthOf(ctx, line, ls()) });
      });
      y += lh * lines.length;
    }
    return { h: y, ops };
  }
  // Réduit l'ensemble jusqu'à ce qu'il tienne dans la hauteur disponible
  function fitFlow(ctx, items, maxW, maxH, kMax = 1) {
    items = items.filter(Boolean);
    let k = kMax, f = flow(ctx, items, maxW, k);
    while (f.h > maxH && k > 0.3) { k -= 0.04; f = flow(ctx, items, maxW, k); }
    return f;
  }
  function drawFlow(ctx, f, x, y, maxW, align = 'center') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const at = w => (align === 'center' ? x + (maxW - w) / 2 : x);
    for (const op of f.ops) {
      if (op.draw) { op.draw(ctx, at(op.box.w), y + op.y, op.box); continue; }
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      drawLine(ctx, op.line, at(op.w), y + op.y, op.ls);
    }
  }

  // --- Éléments réutilisables -------------------------------------------------------------
  const flourish = (w, gap) => ({
    gap,
    measure: (_c, _m, k) => ({ w: w * k, h: (w * k) / 8 }),
    draw: (ctx, x, y, b) => ctx.drawImage(art.flourish, x, y, b.w, b.h),
  });
  const rule = (w, color, gap, thick = 3) => ({
    gap,
    measure: (_c, _m, k) => ({ w: w * k, h: thick }),
    draw: (ctx, x, y, b) => { ctx.fillStyle = color; ctx.fillRect(x, y, b.w, b.h); },
  });
  // Date en trois colonnes : SAMEDI | 12 | SEPTEMBRE, année dessous
  function dateRow(d, { size, color, line, gap }) {
    return {
      gap,
      measure(ctx, maxW, k) {
        const calc = s => {
          const small = s * 0.165, ls = small * 0.16;
          ctx.font = `400 ${s}px '${SERIF}', serif`;
          const num = ctx.measureText(String(d.day)).width;
          ctx.font = `500 ${small}px '${SANS}', sans-serif`;
          const side = Math.max(widthOf(ctx, d.dayName.toUpperCase(), ls), widthOf(ctx, d.month.toUpperCase(), ls)) + small * 1.2;
          const mid = num + s * 0.36;
          return { s, small, ls, num, side, mid, w: side * 2 + mid, h: s * 1.16 };
        };
        const b = calc(size * k);
        return b.w > maxW ? calc((size * k * maxW) / b.w) : b;
      },
      draw(ctx, x, y, b) {
        const cx = x + b.w / 2, cy = y + b.s * 0.46;
        ctx.fillStyle = color;
        ctx.font = `400 ${b.s}px '${SERIF}', serif`;
        // Chiffres elzéviriens de Playfair : centrage sur l'encre réelle, pas sur la ligne de base
        const m = ctx.measureText(String(d.day));
        ctx.fillText(String(d.day), cx - b.num / 2, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
        ctx.font = `500 ${b.small}px '${SANS}', sans-serif`;
        const put = (t, c, yy) => { t = t.toUpperCase(); drawLine(ctx, t, c - widthOf(ctx, t, b.ls) / 2, yy, b.ls); };
        put(d.dayName, cx - b.mid / 2 - b.side / 2, cy + b.small * 0.36);
        put(d.month, cx + b.mid / 2 + b.side / 2, cy + b.small * 0.36);
        put(String(d.year), cx, y + b.s * 1.1);
        ctx.fillStyle = line;
        for (const s of [-1, 1]) {
          for (const v of [-1, 1]) ctx.fillRect(s < 0 ? cx - b.mid / 2 - b.side : cx + b.mid / 2, cy + v * b.small * 1.15 - 1, b.side, 2);
        }
      },
    };
  }

  // --- Photos ---------------------------------------------------------------------------------
  function slotPath(ctx, s) {
    ctx.beginPath();
    if (s.shape === 'oval') ctx.ellipse(s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
    else if (s.shape === 'arch') {
      const r = s.w / 2;
      ctx.moveTo(s.x, s.y + s.h);
      ctx.lineTo(s.x, s.y + r);
      ctx.arc(s.x + r, s.y + r, r, Math.PI, 0);
      ctx.lineTo(s.x + s.w, s.y + s.h);
      ctx.closePath();
    } else ctx.rect(s.x, s.y, s.w, s.h);
  }
  // Position de la photo dans son cadre : elle le couvre toujours entièrement
  function placement(p, w, h) {
    const s = Math.max(w / p.w, h / p.h) * p.zoom;
    const hx = w / (2 * s * p.w), hy = h / (2 * s * p.h); // demi-fenêtre, en fraction de la photo
    const cx = Math.min(1 - hx, Math.max(hx, p.cx)), cy = Math.min(1 - hy, Math.max(hy, p.cy));
    return { s, cx, cy };
  }
  function drawPhoto(ctx, p, slot) {
    const { s, cx, cy } = placement(p, slot.w, slot.h);
    ctx.drawImage(p.img, slot.x + slot.w / 2 - cx * p.w * s, slot.y + slot.h / 2 - cy * p.h * s, p.w * s, p.h * s);
  }
  function drawSlot(ctx, p, slot, dark) {
    ctx.save();
    slotPath(ctx, slot);
    ctx.clip();
    if (p) drawPhoto(ctx, p, slot);
    else {
      ctx.fillStyle = dark ? '#5a4034' : '#e9dccf';
      ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
      ctx.fillStyle = dark ? '#d9c3b2' : '#8a7465';
      ctx.font = `500 30px '${SANS}', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Ajoutez une photo', slot.x + slot.w / 2, slot.y + slot.h / 2, slot.w * 0.85);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }
  function outline(ctx, s, off, color, width) {
    slotPath(ctx, { ...s, x: s.x - off, y: s.y - off, w: s.w + off * 2, h: s.h + off * 2 });
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Mosaïque bord à bord
  function mosaic(n, x, y, w, h, g) {
    const hw = (w - g) / 2, hh = (h - g) / 2;
    if (n === 1) return [{ x, y, w, h }];
    if (n === 2) return [{ x, y, w: hw, h }, { x: x + hw + g, y, w: hw, h }];
    if (h > w * 1.05) { // grande en haut, deux dessous
      const top = (h - g) * 0.58;
      return [{ x, y, w, h: top }, { x, y: y + top + g, w: hw, h: h - top - g }, { x: x + hw + g, y: y + top + g, w: hw, h: h - top - g }];
    }
    const big = (w - g) * 0.58;
    return [{ x, y, w: big, h }, { x: x + big + g, y, w: w - big - g, h: hh }, { x: x + big + g, y: y + hh + g, w: w - big - g, h: hh }];
  }
  // Arches (modèle classique)
  function arches(n, x, y, w, h) {
    const g = 34;
    if (n === 1) {
      const aw = Math.min(w, h * 0.78), ah = Math.min(h, aw * 1.55);
      return [{ x: x + (w - aw) / 2, y: y + (h - ah) / 2, w: aw, h: ah, shape: 'arch' }];
    }
    if (n === 2 && w > h * 0.7) {
      const aw = Math.min((w - g) / 2, h * 0.75), ah = Math.min(h, aw * 2.2), x0 = x + (w - aw * 2 - g) / 2, y0 = y + (h - ah) / 2;
      return [0, 1].map(i => ({ x: x0 + i * (aw + g), y: y0, w: aw, h: ah, shape: 'arch' }));
    }
    if (n === 3 && (w - g * 2) / 3 > h * 0.33) {
      const aw = Math.min((w - g * 2) / 3, h * 0.7), top = Math.min(h, aw * 2.3), x0 = x + (w - aw * 3 - g * 2) / 2;
      return [1, 0, 2].map((col, i) => { // la première photo prend l'arche centrale, plus haute
        const ah = i === 0 ? top : top * 0.84;
        return { x: x0 + col * (aw + g), y: y + (h + top) / 2 - ah, w: aw, h: ah, shape: 'arch' };
      });
    }
    // Colonne étroite : arche en haut, une ou deux photos dessous
    const top = (h - g) * (n === 2 ? 0.55 : 0.64), aw = Math.min(w, top * 1.1), x0 = x + (w - aw) / 2;
    const first = { x: x0, y, w: aw, h: top, shape: 'arch' };
    const by = y + top + g, bh = h - top - g;
    if (n === 2) return [first, { x: x0, y: by, w: aw, h: bh }];
    const hw = (aw - g) / 2;
    return [first, { x: x0, y: by, w: hw, h: bh }, { x: x0 + hw + g, y: by, w: hw, h: bh }];
  }
  // Médaillons (modèle floral)
  function ovals(n, x, y, w, h) {
    const oval = (cx, cy, ow, oh) => ({ x: cx - ow / 2, y: cy - oh / 2, w: ow, h: oh, shape: 'oval' });
    const cx = x + w / 2, cy = y + h / 2;
    if (n === 1) { const ow = Math.min(w, h * 0.82); return [oval(cx, cy, ow, Math.min(h, ow * 1.25))]; }
    if (n === 2 && w > h * 0.95) {
      const ow = Math.min(w * 0.51, h * 0.8), oh = Math.min(ow * 1.3, h * 0.92), dy = (h - oh) / 2;
      return [oval(cx - ow * 0.47, cy - dy, ow, oh), oval(cx + ow * 0.47, cy + dy, ow, oh)];
    }
    if (n === 2) {
      const ow = Math.min(w * 0.82, h * 0.5), oh = Math.min(ow * 1.15, h * 0.53);
      return [oval(x + w - ow / 2 - (w - ow) * 0.75, y + oh / 2, ow, oh), oval(x + ow / 2 + (w - ow) * 0.75, y + h - oh / 2, ow, oh)];
    }
    if (w > h * 0.95) {
      const ow = Math.min(w * 0.56, h * 0.8), oh = Math.min(h, ow * 1.25), d = Math.min(w * 0.33, h * 0.5);
      const dx = Math.min(w / 2 - d / 2, ow / 2 + d * 0.3);
      return [oval(cx, cy, ow, oh), oval(cx - dx, y + h - d / 2, d, d), oval(cx + dx, y + h - d / 2, d, d)];
    }
    const ow = Math.min(w, h * 0.62), oh = Math.min(h * 0.66, ow * 1.25), d = Math.min(w * 0.52, h * 0.36);
    return [oval(cx, y + oh / 2, ow, oh), oval(cx - d * 0.48, y + h - d / 2, d, d), oval(cx + d * 0.48, y + h - d / 2, d, d)];
  }

  function paperBg(ctx, W, H, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    if (!art.paper) return;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = ctx.createPattern(art.paper, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  // Fondu de la photo vers le fond sombre
  function fade(ctx, W, H, from, to, color) {
    const g = ctx.createLinearGradient(0, from, 0, to);
    const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).join(',');
    [[0, 0], [0.35, 0.42], [0.62, 0.8], [1, 1]].forEach(([p, a]) => g.addColorStop(p, `rgba(${rgb},${a})`));
    ctx.fillStyle = g;
    ctx.fillRect(0, from, W, H - from);
  }
  function bouquet(ctx, x, y, h, flipX, flipY) {
    const w = (h * 690) / 900; // h = hauteur nominale, hors débord des fleurs basses
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.drawImage(art.bouquet, 0, -h, w, h * 1.1);
    ctx.restore();
  }

  // --- Modèles d'affiche ------------------------------------------------------------------------
  const whenWhere = c => [c.time, c.place].filter(Boolean).join('  ·  ');

  function classique(ctx, W, H, c, n) {
    paperBg(ctx, W, H, IVORY);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4; ctx.strokeRect(34, 34, W - 68, H - 68);
    ctx.lineWidth = 1.5; ctx.strokeRect(50, 50, W - 100, H - 100);
    ctx.fillStyle = GOLD;
    for (const [x, y] of [[50, 50], [W - 50, 50], [50, H - 50], [W - 50, H - 50]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-11, -11, 22, 22); ctx.restore();
    }
    const items = [
      { text: 'Nous nous marions', font: SANS, weight: 500, size: 25, ls: 0.3, upper: true, color: GOLD },
      { names: c.names, font: 'Pinyon Script', size: 134, lh: 1.12, gap: 6, color: BROWN },
      flourish(380, 6),
      c.date && { text: c.dateLong, font: SERIF, size: 40, gap: 18, lh: 1.35, color: INK },
      whenWhere(c) && { text: whenWhere(c), font: SANS, weight: 500, size: 27, ls: 0.06, gap: 12, lh: 1.5, color: INK },
      c.text && { text: c.text, font: BODY, weight: 500, italic: true, size: 36, gap: 14, lh: 1.25, color: '#6d5344' },
    ];
    const P = 96;
    if (H === W) {
      const pw = 420, tx = P + pw + 44, tw = W - P - tx + 10;
      const f = fitFlow(ctx, items, tw, H - P * 2, 1);
      drawFlow(ctx, f, tx, (H - f.h) / 2, tw);
      return { slots: arches(n, P + 6, P + 6, pw, H - P * 2 - 12), frame: true };
    }
    const tw = W - 250, f = fitFlow(ctx, items, tw, H * 0.44, H > 1500 ? 1.16 : 1);
    const ty = H - P - f.h;
    drawFlow(ctx, f, 125, ty, tw);
    return { slots: arches(n, P + 14, P + 14, W - P * 2 - 28, ty - P - 14 - 44), frame: true };
  }

  function moderne(ctx, W, H, c, n) {
    ctx.fillStyle = DARK;
    ctx.fillRect(0, 0, W, H);
    const P = 76, tall = H > W;
    const items = [
      { text: 'Mariage', font: SANS, weight: 600, size: 24, ls: 0.42, upper: true, color: GOLD_LIGHT },
      { names: c.names, stack: tall, font: SERIF, size: tall ? 122 : 100, lh: 1.08, gap: 10, color: '#fff' },
      rule(110, GOLD_LIGHT, 24),
      c.date && { text: c.dateDots, font: SANS, weight: 400, size: 58, ls: 0.08, gap: 24, lh: 1.2, color: '#fff' },
      whenWhere(c) && { text: whenWhere(c), font: SANS, weight: 500, size: 28, ls: 0.03, gap: 8, lh: 1.45, color: '#f1e4d9' },
      c.text && { text: c.text, font: BODY, weight: 500, italic: true, size: 36, gap: 12, lh: 1.25, color: '#dcc6b6' },
    ];
    const f = fitFlow(ctx, items, W - P * 2, H * (tall ? 0.42 : 0.46), H > 1500 ? 1.2 : 1);
    const bottom = H > 1500 ? 120 : P, ty = H - bottom - f.h;
    // À trois photos, les plus basses s'arrêtent au-dessus des prénoms pour garder les visages visibles
    const end = ty + f.h * (n === 3 ? 0.06 : 0.42), from = ty - H * (n === 3 ? 0.06 : 0.13);
    return {
      slots: mosaic(n, 0, 0, W, end, 8),
      dark: true,
      after() {
        fade(ctx, W, H, from, end, DARK);
        drawFlow(ctx, f, P, ty, W - P * 2, 'left');
      },
    };
  }

  function floral(ctx, W, H, c, n) {
    paperBg(ctx, W, H, CREAM);
    const items = [
      { text: 'Le mariage de', font: BODY, weight: 500, italic: true, size: 42, lh: 1.1, color: '#8a5a3f' },
      { names: c.names, font: SCRIPT, size: 142, lh: 1.12, gap: 2, color: BROWN },
      c.date && dateRow(c.date, { size: 126, color: BROWN, line: '#d9a77c', gap: 16 }),
      whenWhere(c) && { text: whenWhere(c), font: SANS, weight: 500, size: 27, ls: 0.05, gap: 16, lh: 1.45, color: INK },
      c.text && { text: c.text, font: BODY, weight: 500, italic: true, size: 36, gap: 12, lh: 1.22, color: '#7b5a48' },
    ];
    if (H === W) {
      const tx = 540, tw = W - 60 - tx;
      const f = fitFlow(ctx, items, tw, 700, 1);
      return {
        slots: ovals(n, 62, 110, 440, H - 220), ring: CREAM,
        behind: n === 3,
        flowers() {
          bouquet(ctx, 0, H, 400);
          bouquet(ctx, W, 0, 250, true, true);
          bouquet(ctx, W, H, 210, true);
        },
        after() {
          drawFlow(ctx, f, tx, (H - f.h) / 2, tw);
        },
      };
    }
    const P = H > 1500 ? 120 : 64, tw = W - 200;
    const f = fitFlow(ctx, items, tw, H * 0.42, H > 1500 ? 1.16 : 1);
    const ty = H - P - f.h, bh = H > 1500 ? 520 : 400;
    return {
      slots: ovals(n, 100, P, W - 200, ty - P - 34), ring: CREAM,
      behind: n === 3, // les petits médaillons touchent les bouquets : les fleurs passent dessous
      flowers() {
        bouquet(ctx, 0, ty - 20, bh);
        bouquet(ctx, W, ty - 20, bh, true);
        bouquet(ctx, 0, 0, bh * 0.6, false, true);
        bouquet(ctx, W, 0, bh * 0.6, true, true);
      },
      after() {
        drawFlow(ctx, f, 100, ty, tw);
      },
    };
  }

  // --- Save the date -------------------------------------------------------------------------------
  function saveTheDate(ctx, W, H, c, n) {
    return n === 2 ? stdDuo(ctx, W, H, c) : stdSolo(ctx, W, H, c);
  }
  // 1 photo : plein cadre, date en très grand
  function stdSolo(ctx, W, H, c) {
    ctx.fillStyle = DARK;
    ctx.fillRect(0, 0, W, H);
    const tall = H > 1500;
    const f = fitFlow(ctx, [
      { text: 'Save the Date', font: SCRIPT, size: 132, lh: 1.05, color: GOLD_LIGHT },
      { names: c.names, font: SERIF, size: 54, lh: 1.25, gap: 6, color: '#fff' },
      c.date && dateRow(c.date, { size: 214, color: '#fff', line: GOLD_LIGHT, gap: 26 }),
      c.place && { text: c.place, font: SANS, weight: 600, size: 30, ls: 0.24, upper: true, gap: 22, lh: 1.4, color: GOLD_LIGHT },
      c.text && { text: c.text, font: BODY, weight: 500, italic: true, size: 38, gap: 10, lh: 1.25, color: '#f1e4d9' },
    ], W - 200, H * (H === W ? 0.56 : 0.48), tall ? 1.2 : 1);
    const ty = H - (tall ? 130 : 78) - f.h, end = ty + f.h * 0.4;
    return {
      slots: [{ x: 0, y: 0, w: W, h: end }], dark: true,
      after() {
        fade(ctx, W, H, ty - H * (H === W ? 0.08 : 0.13), end, DARK);
        ctx.strokeStyle = 'rgba(231,201,131,.75)';
        ctx.lineWidth = 2;
        ctx.strokeRect(36, 36, W - 72, H - 72);
        drawFlow(ctx, f, 100, ty, W - 200);
      },
    };
  }
  // 2 photos : côte à côte, date dans un médaillon à la jonction
  function stdDuo(ctx, W, H, c) {
    paperBg(ctx, W, H, CREAM);
    const tall = H > 1500, r = c.date ? (H === W ? 142 : tall ? 205 : 172) : 0, P = tall ? 110 : 56;
    const f = fitFlow(ctx, [
      { text: 'Save the Date', font: SCRIPT, size: 128, lh: 1.08, color: BROWN },
      { names: c.names, font: SERIF, size: 54, lh: 1.25, gap: 2, color: INK },
      c.place && { text: c.place, font: SANS, weight: 600, size: 28, ls: 0.24, upper: true, gap: 12, lh: 1.4, color: GOLD },
      c.text && { text: c.text, font: BODY, weight: 500, italic: true, size: 38, gap: 8, lh: 1.22, color: '#6d5344' },
    ], W - 180, H * 0.34, tall ? 1.25 : 1);
    const ty = H - P - f.h, ph = ty - (r ? r + 24 : 40);
    return {
      slots: mosaic(2, 0, 0, W, ph, 10),
      after() {
        ctx.fillStyle = GOLD;
        ctx.fillRect(0, ph, W, 4);
        if (c.date) medallion(ctx, W / 2, ph, r, c.date);
        drawFlow(ctx, f, 90, ty, W - 180);
      },
    };
  }
  function medallion(ctx, x, y, r, d) {
    const disc = (rad, fill) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
    disc(r + 12, CREAM);
    disc(r, BROWN);
    ctx.beginPath(); ctx.arc(x, y, r - 12, 0, Math.PI * 2);
    ctx.strokeStyle = GOLD_LIGHT; ctx.lineWidth = 2; ctx.stroke();
    const f = flow(ctx, [
      { text: d.dayName, font: SANS, weight: 500, size: r * 0.13, ls: 0.2, upper: true, color: GOLD_LIGHT },
      { text: pad2(d.day), font: SERIF, size: r * 0.8, lh: 1.02, color: '#fff' },
      { text: d.month, font: SANS, weight: 600, size: r * 0.15, ls: 0.16, upper: true, gap: r * 0.08, color: '#fff' },
      { text: String(d.year), font: SANS, weight: 500, size: r * 0.14, ls: 0.2, lh: 1.4, color: GOLD_LIGHT },
    ], r * 1.5, 1);
    drawFlow(ctx, f, x - r * 0.75, y - f.h / 2, r * 1.5);
  }

  // --- Point d'entrée ---------------------------------------------------------------------------------
  function content(data) {
    const t = s => String(s || '').trim();
    const c = { names: [t(data.name1) || 'Marié', t(data.name2) || 'Mariée'], place: t(data.place), text: t(data.text), date: null, time: '' };
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data.date || '');
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3]);
      c.date = { day: d.getDate(), dayName: JOURS[d.getDay()], month: MOIS[d.getMonth()], year: +m[1] };
      c.dateLong = `${c.date.dayName} ${c.date.day} ${c.date.month.toLowerCase()} ${c.date.year}`;
      c.dateDots = `${m[3]}.${m[2]}.${m[1]}`;
    }
    const h = /^(\d{2}):(\d{2})/.exec(data.time || '');
    if (h) c.time = `${+h[1]}h${h[2]}`;
    return c;
  }

  // Dessine dans un repère 1080 px de large ; renvoie les cadres des photos
  function render(ctx, { kind, format, template, photos, data }) {
    const { w: W, h: H } = FORMATS[format];
    const draw = kind === 'std' ? saveTheDate : { classique, moderne, floral }[template];
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    const L = draw(ctx, W, H, content(data), Math.max(1, photos.length));
    if (L.flowers && L.behind) L.flowers();
    L.slots.forEach((s, i) => {
      if (L.ring) { slotPath(ctx, { ...s, x: s.x - 14, y: s.y - 14, w: s.w + 28, h: s.h + 28 }); ctx.fillStyle = L.ring; ctx.fill(); }
      drawSlot(ctx, photos[i], s, L.dark);
      if (L.ring) outline(ctx, s, 7, '#d9a77c', 2);
      if (L.frame) outline(ctx, s, 10, GOLD, 2.5);
    });
    if (L.flowers && !L.behind) L.flowers();
    if (L.after) L.after();
    ctx.restore();
    return L.slots;
  }

  window.Affiche = { FORMATS, TEMPLATES, loadAssets, render, slotPath, placement, drawPhoto };
})();
