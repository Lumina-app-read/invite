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
  const SCRIPT = 'Great Vibes', SERIF = 'Playfair Display', BODY = 'Cormorant Garamond', SANS = 'Montserrat';
  // Toutes les variantes dessinées sur le canvas (chargées avant le premier rendu et avant l'export)
  const FONTS = [
    `400 40px '${SCRIPT}'`, `400 40px 'Pinyon Script'`, `400 40px 'Allura'`, `400 40px '${SERIF}'`,
    `400 40px 'Cinzel'`, `500 40px 'Cinzel'`, `400 40px 'Italiana'`, `400 40px 'Bodoni Moda'`,
    `italic 500 40px '${BODY}'`, `400 40px '${SANS}'`, `500 40px '${SANS}'`, `600 40px '${SANS}'`,
  ];

  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const pad2 = n => String(n).padStart(2, '0');

  // --- Ressources (polices, papier) -------------------------------------------------
  const art = {};
  let artPromise = null;
  function loadArt() {
    artPromise ||= new Promise((ok, ko) => {
      const im = new Image();
      im.onload = () => { art.paper = im; ok(); };
      im.onerror = () => ko(new Error('Papier illisible'));
      im.src = D.paper();
    }).catch(e => { artPromise = null; throw e; });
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
        lines = it.one ? [text(it.text)] : wrap(ctx, text(it.text), maxW, ls()); // one : réduire plutôt que couper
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
  const FLOURISH = new Path2D('M120 15 C105 2 92 2 86 10 C81 17 90 23 96 17 C100 12 94 8 90 12 M120 15 C135 2 148 2 154 10 C159 17 150 23 144 17 C140 12 146 8 150 12 M86 15 H10 M154 15 H230');
  const flourish = (w, gap, color) => ({
    gap,
    measure: (_c, _m, k) => ({ w: w * k, h: (w * k) / 8 }),
    draw(ctx, x, y, b) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(b.w / 240, b.w / 240);
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.stroke(FLOURISH);
      for (const [cx, r] of [[6, 2], [120, 3.4], [234, 2]]) { ctx.beginPath(); ctx.arc(cx, 15, r, 0, 7); ctx.fill(); }
      ctx.restore();
    },
  });
  const rule = (w, color, gap, thick = 3) => ({
    gap,
    measure: (_c, _m, k) => ({ w: w * k, h: thick }),
    draw: (ctx, x, y, b) => { ctx.fillStyle = color; ctx.fillRect(x, y, b.w, b.h); },
  });
  // Date en trois colonnes : SAMEDI | 12 | SEPTEMBRE, année dessous
  function dateRow(d, { size, color, line, gap, font = SERIF, side: sideColor = color }) {
    return {
      gap,
      measure(ctx, maxW, k) {
        const calc = s => {
          const small = s * 0.165, ls = small * 0.16;
          ctx.font = `400 ${s}px '${font}', serif`;
          const m = ctx.measureText(String(d.day)), num = m.width, tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
          ctx.font = `500 ${small}px '${SANS}', sans-serif`;
          const side = Math.max(widthOf(ctx, d.dayName.toUpperCase(), ls), widthOf(ctx, d.month.toUpperCase(), ls)) + small * 1.2;
          const mid = num + s * 0.36;
          return { s, small, ls, num, side, mid, w: side * 2 + mid, tall, h: tall + small * 2.3 };
        };
        const b = calc(size * k);
        return b.w > maxW ? calc((size * k * maxW) / b.w) : b;
      },
      draw(ctx, x, y, b) {
        const cx = x + b.w / 2, cy = y + b.tall / 2;
        ctx.fillStyle = color;
        ctx.font = `400 ${b.s}px '${font}', serif`;
        // Chiffres elzéviriens de Playfair : centrage sur l'encre réelle, pas sur la ligne de base
        const m = ctx.measureText(String(d.day));
        ctx.fillText(String(d.day), cx - b.num / 2, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
        ctx.fillStyle = sideColor;
        ctx.font = `500 ${b.small}px '${SANS}', sans-serif`;
        const put = (t, c, yy) => { t = t.toUpperCase(); drawLine(ctx, t, c - widthOf(ctx, t, b.ls) / 2, yy, b.ls); };
        put(d.dayName, cx - b.mid / 2 - b.side / 2, cy + b.small * 0.36);
        put(d.month, cx + b.mid / 2 + b.side / 2, cy + b.small * 0.36);
        put(String(d.year), cx, y + b.tall + b.small * 2);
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
    } else if (s.shape === 'archL' || s.shape === 'archR') { // demi-arches : deux photos sous une même voûte
      const left = s.shape === 'archL', r = s.w, out = left ? s.x : s.x + s.w, mid = left ? s.x + s.w : s.x;
      ctx.moveTo(out, s.y + s.h);
      ctx.lineTo(out, s.y + r);
      if (left) ctx.arc(mid, s.y + r, r, Math.PI, Math.PI * 1.5); else ctx.arc(mid, s.y + r, r, 0, Math.PI * 1.5, true);
      ctx.lineTo(mid, s.y + s.h);
      ctx.closePath();
    } else if (s.shape === 'octo') { // angles coupés, façon art déco
      const c = Math.min(s.w, s.h) * 0.13, X = s.x + s.w, Y = s.y + s.h;
      [[s.x + c, s.y], [X - c, s.y], [X, s.y + c], [X, Y - c], [X - c, Y], [s.x + c, Y], [s.x, Y - c], [s.x, s.y + c]].forEach(([x, y]) => ctx.lineTo(x, y));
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
  function drawSlot(ctx, p, slot, pal) {
    ctx.save();
    slotPath(ctx, slot);
    ctx.clip();
    if (p) drawPhoto(ctx, p, slot);
    else {
      ctx.fillStyle = pal.empty;
      ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
      ctx.fillStyle = pal.soft;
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

  const model = id => Affiche.MODELS.find(m => m.id === id);
  const paletteOf = (m, id) => Affiche.PALETTES.find(p => p.id === (id === 'auto' ? m.palette : id));

  // Dessine dans un repère 1080 px de large ; renvoie les cadres des photos
  function render(ctx, { kind, format, template, palette, photos, data }) {
    const { w: W, h: H } = FORMATS[format], m = model(template), p = paletteOf(m, palette);
    const c = content(data);
    c.std = kind === 'std';
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    const L = m.draw(ctx, W, H, c, Math.max(1, photos.length), p);
    L.slots.forEach((s, i) => {
      ctx.save();
      if (s.rot) { // photo posée de biais (le cadrage, lui, se fait à plat)
        ctx.translate(s.x + s.w / 2, s.y + s.h / 2); ctx.rotate(s.rot); ctx.translate(-s.x - s.w / 2, -s.y - s.h / 2);
      }
      if (L.under) L.under(s, i);
      drawSlot(ctx, photos[i], s, p);
      if (L.over) L.over(s, i);
      ctx.restore();
    });
    if (L.after) L.after();
    ctx.restore();
    return L.slots;
  }

  const Affiche = window.Affiche = {
    FORMATS, MODELS: [], PALETTES: [], loadAssets, render, slotPath, placement, drawPhoto,
    // Outils de dessin pour affiche-modeles.js
    kit: { SCRIPT, SERIF, BODY, SANS, pad2, flow, fitFlow, drawFlow, flourish, rule, dateRow, slotPath, outline, mosaic, arches, ovals, paperBg, fade },
  };
})();
