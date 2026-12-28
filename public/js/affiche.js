/* Pages « Affiche de mariage » et « Save the date » : saisie, cadrage des photos, export.
   Les photos ne quittent jamais le navigateur : aucune requête ne les transporte. */
(function () {
  'use strict';
  const A = window.Affiche;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const KIND = document.body.dataset.kind; // 'affiche' ou 'std'
  const MAX_PHOTOS = KIND === 'std' ? 2 : 3;
  const MAX_ZOOM = 4;
  const MAX_SIDE = 2600; // au-delà, la mémoire des téléphones souffre sans gain visible

  const MODELS = A.MODELS.filter(m => !m.only || m.only === KIND);

  const state = {
    kind: KIND, format: '4:5', template: MODELS[0].id, palette: 'auto', photos: [],
    data: { name1: '', name2: '', date: '', time: '', place: '', text: '' },
  };
  const canvas = $('#canvas');
  let slots = [];
  let revision = 0; // change à chaque modification : évite de partager une image périmée
  let ready = false;

  let toastTimer;
  function toast(msg, type = '', ms = 3600) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast'; }, ms);
  }

  // --- Rendu -------------------------------------------------------------------------
  function paint(target, opts, scale = 1) {
    const f = A.FORMATS[opts.format], w = Math.round(f.w * scale), h = Math.round(f.h * scale);
    if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
    const ctx = target.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return A.render(ctx, opts);
  }
  let frame = 0, thumbTimer = 0, thumbRun = 0;
  function changed() {
    revision++;
    if (!ready) return;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(drawModels, 250);
  }
  function draw() {
    slots = paint(canvas, state);
    $$('.crop').forEach((el, i) => drawCrop($('canvas', el), i));
  }
  // Vignettes : une par image affichée et avec des photos réduites, pour ne pas figer la saisie
  function drawModels() {
    const run = ++thumbRun, buttons = $$('#models button');
    const photos = state.photos.map(p => ({ ...p, img: p.small }));
    (function next() {
      const b = buttons.shift();
      if (!b || run !== thumbRun) return;
      paint($('canvas', b), { ...state, photos, template: b.dataset.id }, 0.28);
      requestAnimationFrame(next);
    })();
  }

  // --- Format et modèle -----------------------------------------------------------------
  function buildChoices() {
    $('#formats').innerHTML = Object.entries(A.FORMATS).map(([id, f]) =>
      `<button type="button" data-id="${id}"><i style="aspect-ratio:${f.w}/${f.h}"></i>${f.name} ${id}<small>${f.w}×${f.h}</small></button>`).join('');
    const models = $('#models'), palettes = $('#palettes');
    models.innerHTML = MODELS.map(t => `<button type="button" data-id="${t.id}"><canvas></canvas>${t.name}</button>`).join('');
    const dots = p => [p.main, p.metal, p.petal2, p.paper].map(c => `<i style="background:${c}"></i>`).join('');
    palettes.innerHTML = `<button type="button" data-id="auto"><span id="autoDots"></span>Du modèle</button>${
      A.PALETTES.map(p => `<button type="button" data-id="${p.id}"><span>${dots(p)}</span>${p.name}</button>`).join('')}`;
    for (const [box, key] of [[$('#formats'), 'format'], [models, 'template'], [palettes, 'palette']]) {
      box.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        state[key] = b.dataset.id;
        syncChoices();
        changed();
      });
    }
    syncChoices = () => {
      markChoices();
      $('#autoDots').innerHTML = dots(A.PALETTES.find(p => p.id === MODELS.find(m => m.id === state.template).palette));
    };
    syncChoices();
  }
  let syncChoices;
  function markChoices() {
    const mark = (sel, value) => $$(sel).forEach(b => {
      b.classList.toggle('on', b.dataset.id === value);
      b.setAttribute('aria-pressed', String(b.dataset.id === value));
    });
    mark('#formats button', state.format);
    mark('#models button', state.template);
    mark('#palettes button', state.palette);
    const f = A.FORMATS[state.format];
    $('#sizeLabel').textContent = `${f.w} × ${f.h}`;
  }

  // --- Photos ------------------------------------------------------------------------------
  async function readPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k));
      c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, 0, 0, c.width, c.height);
      const small = document.createElement('canvas'), q = Math.min(1, 520 / Math.max(c.width, c.height));
      small.width = Math.max(1, Math.round(c.width * q));
      small.height = Math.max(1, Math.round(c.height * q));
      small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);
      return { img: c, small, w: c.width, h: c.height, cx: 0.5, cy: 0.42, zoom: 1 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function addPhotos(files) {
    const list = Array.from(files).filter(f => !f.type || f.type.startsWith('image/'));
    if (!list.length) return;
    let skipped = 0;
    for (const file of list) {
      if (state.photos.length >= MAX_PHOTOS) { skipped++; continue; }
      try {
        const p = await readPhoto(file);
        if (state.photos.length < MAX_PHOTOS) state.photos.push(p); else skipped++;
      } catch {
        toast(`Photo « ${file.name} » illisible par ce navigateur. Essayez en JPG ou PNG.`, 'error', 5000);
      }
    }
    if (skipped) toast(`${MAX_PHOTOS} photos maximum`);
    renderCrops();
    changed();
  }

  function renderCrops() {
    const n = state.photos.length;
    $('#dropzone').hidden = n >= MAX_PHOTOS;
    $('#cropHint').hidden = !n;
    $('#crops').innerHTML = state.photos.map((p, i) => `
      <div class="crop" data-i="${i}">
        <div class="crop-frame"><canvas tabindex="0" role="img" aria-label="Cadrage de la photo ${i + 1} : flèches pour déplacer, + et − pour zoomer"></canvas></div>
        <label class="crop-zoom">Zoom<input type="range" min="1" max="${MAX_ZOOM}" step="0.01" value="${p.zoom}"></label>
        <div class="crop-tools">Photo ${i + 1}<span>
          ${n > 1 ? `<button type="button" class="icon-btn" data-move="-1" aria-label="Avancer la photo ${i + 1}"${i ? '' : ' disabled'}>←</button>
          <button type="button" class="icon-btn" data-move="1" aria-label="Reculer la photo ${i + 1}"${i < n - 1 ? '' : ' disabled'}>→</button>` : ''}
          <button type="button" class="icon-btn danger" data-remove aria-label="Retirer la photo ${i + 1}">✕</button>
        </span></div>
      </div>`).join('');
  }

  // Cadre de recadrage : même forme et mêmes proportions que dans l'image finale
  function drawCrop(cv, i) {
    const slot = slots[i], p = state.photos[i];
    if (!slot || !p) return;
    const maxW = cv.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(cv.parentElement).paddingLeft);
    const k = Math.min(maxW / slot.w, 230 / slot.h), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(slot.w * k), h = Math.round(slot.h * k);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    }
    const ctx = cv.getContext('2d'), box = { x: 0, y: 0, w, h, shape: slot.shape };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.3; // ce qui dépasse de l'arche ou du médaillon reste visible, estompé
    A.drawPhoto(ctx, p, box);
    ctx.globalAlpha = 1;
    ctx.save();
    A.slotPath(ctx, box);
    ctx.clip();
    A.drawPhoto(ctx, p, box);
    ctx.restore();
  }

  // Déplace la photo de (dx, dy), exprimés dans un cadre de largeur w × h
  function pan(p, dx, dy, w, h) {
    const { s, cx, cy } = A.placement(p, w, h);
    p.cx = cx - dx / (s * p.w);
    p.cy = cy - dy / (s * p.h);
    Object.assign(p, (({ cx: x, cy: y }) => ({ cx: x, cy: y }))(A.placement(p, w, h)));
    changed();
  }
  function setZoom(i, z) {
    const p = state.photos[i];
    p.zoom = Math.min(MAX_ZOOM, Math.max(1, z));
    const range = $(`.crop[data-i="${i}"] input[type="range"]`);
    if (range && Number(range.value) !== p.zoom) range.value = p.zoom;
    changed();
  }

  function bindCrops() {
    const box = $('#crops');
    const indexOf = el => Number(el.closest('.crop').dataset.i);
    const pointers = new Map(); // un doigt déplace, deux doigts zooment
    let active = null, pinch = 0;
    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

    box.addEventListener('pointerdown', e => {
      if (e.target.tagName !== 'CANVAS' || (active && active !== e.target)) return;
      active = e.target;
      active.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) pinch = spread();
    });
    box.addEventListener('pointermove', e => {
      const prev = pointers.get(e.pointerId);
      if (!prev || !active || !active.isConnected) return;
      const i = indexOf(active), p = state.photos[i];
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // À deux doigts, chaque doigt compte pour moitié : la photo suit leur milieu
      const share = 1 / pointers.size;
      pan(p, (e.clientX - prev.x) * share, (e.clientY - prev.y) * share, active.clientWidth, active.clientHeight);
      if (pointers.size === 2) {
        const d = spread();
        if (pinch > 0) setZoom(i, p.zoom * (d / pinch));
        pinch = d;
      }
    });
    const release = e => { pointers.delete(e.pointerId); if (!pointers.size) active = null; };
    box.addEventListener('pointerup', release);
    box.addEventListener('pointercancel', release);

    box.addEventListener('wheel', e => {
      if (e.target.tagName !== 'CANVAS') return;
      e.preventDefault();
      const i = indexOf(e.target);
      setZoom(i, state.photos[i].zoom * Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    box.addEventListener('keydown', e => {
      if (e.target.tagName !== 'CANVAS') return;
      const i = indexOf(e.target), p = state.photos[i];
      const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
      if (move) pan(p, ...move, e.target.clientWidth, e.target.clientHeight);
      else if (e.key === '+' || e.key === '=') setZoom(i, p.zoom * 1.1);
      else if (e.key === '-') setZoom(i, p.zoom / 1.1);
      else return;
      e.preventDefault();
    });
    box.addEventListener('input', e => setZoom(indexOf(e.target), Number(e.target.value)));
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const i = indexOf(b), P = state.photos;
      if (b.dataset.move) { const j = i + Number(b.dataset.move); [P[i], P[j]] = [P[j], P[i]]; } else P.splice(i, 1);
      renderCrops();
      changed();
    });

    const dz = $('#dropzone');
    $('#photoInput').addEventListener('change', e => {
      const files = Array.from(e.target.files); // copie : vider le champ vide aussi la liste
      e.target.value = '';
      addPhotos(files);
    });
    ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => addPhotos(e.dataTransfer.files));
    window.addEventListener('resize', () => { if (ready) draw(); });
  }

  // --- Textes et préremplissage ----------------------------------------------------------------
  const touched = new Set();
  function bindFields() {
    $$('[data-k]').forEach(el => {
      state.data[el.dataset.k] = el.value; // valeurs restaurées par le navigateur (retour arrière)
      if (el.value) touched.add(el.dataset.k);
      el.addEventListener('input', () => { touched.add(el.dataset.k); state.data[el.dataset.k] = el.value; changed(); });
    });
  }
  const CITIES = ['Kinshasa', 'Lubumbashi', 'Mbuji-Mayi', 'Kananga', 'Kisangani', 'Goma', 'Bukavu', 'Likasi', 'Kolwezi', 'Tshikapa', 'Matadi', 'Boma', 'Kikwit', 'Mbandaka', 'Bunia', 'Uvira', 'Kalemie', 'Kindu', 'Beni', 'Butembo', 'Brazzaville', 'Pointe-Noire', 'Paris', 'Bruxelles'];
  async function prefill() {
    let ev;
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return; // pas connecté : la page fonctionne quand même, champs vides
      ev = (await res.json()).event;
    } catch { return; }
    if (!ev) return;
    const oneLine = s => String(s || '').trim().replace(/\s*\n\s*/g, ', ');
    const moments = (ev.programme || []).filter(Boolean);
    const main = moments.find(m => m.venue || m.address) || moments.find(m => m.time) || {};
    let place = oneLine(main.venue) || oneLine(main.address);
    if (KIND === 'std') {
      const where = moments.map(m => `${m.venue || ''} ${m.address || ''}`).join(' ').toLowerCase();
      place = CITIES.find(c => new RegExp(`(^|[^\\p{L}])${c.toLowerCase()}([^\\p{L}]|$)`, 'u').test(where)) || place;
    }
    const values = { name1: ev.groom && ev.groom.first, name2: ev.bride && ev.bride.first, date: ev.date, time: main.time, place };
    let any = false;
    for (const [k, raw] of Object.entries(values)) {
      const el = $(`[data-k="${k}"]`), v = String(raw || '').trim();
      if (!el || !v || touched.has(k)) continue;
      el.value = el.maxLength > 0 ? v.slice(0, el.maxLength) : v;
      state.data[k] = el.value;
      any = any || !!el.value;
    }
    $('#prefilled').hidden = !any;
    changed();
  }

  // --- Export ---------------------------------------------------------------------------------------
  function missing() {
    if (!state.photos.length) return ['Ajoutez au moins une photo', '#photoInput'];
    for (const k of ['name1', 'name2']) if (!state.data[k].trim()) return ['Indiquez les prénoms des mariés', `[data-k="${k}"]`];
    if (KIND === 'std' && !state.data.date) return ['Indiquez la date du mariage', '[data-k="date"]'];
    return null;
  }
  let cache = null;
  async function makeFile() {
    if (cache && cache.revision === revision) return cache.file;
    $('#busy').hidden = false;
    try {
      await A.loadAssets(); // polices et décors chargés, sinon on n'exporte pas
      const rev = revision, out = document.createElement('canvas');
      paint(out, state);
      const blob = await new Promise(r => out.toBlob(r, 'image/png'));
      if (!blob) throw new Error('Image vide');
      const names = `${state.data.name1} & ${state.data.name2}`.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
      const file = new File([blob], `${KIND === 'std' ? 'Save the date' : 'Affiche'} ${names} ${state.format.replace(':', 'x')}.png`, { type: 'image/png' });
      cache = { revision: rev, file };
      return file;
    } finally {
      $('#busy').hidden = true;
    }
  }
  function download(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function withFile(fn) {
    const m = missing();
    if (m) {
      toast(m[0]);
      const el = $(m[1]);
      el.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
      return;
    }
    let file;
    try { file = await makeFile(); } catch (e) {
      console.error(e);
      toast('Image non générée. Vérifiez votre connexion et réessayez.', 'error', 5000);
      return;
    }
    await fn(file);
  }
  function bindExport() {
    $('#downloadBtn').addEventListener('click', () => withFile(f => { download(f); toast('Image téléchargée'); }));
    $('#shareBtn').addEventListener('click', () => withFile(async file => {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) {
          if (e.name === 'AbortError') return;
          // La génération a dépassé le délai accordé au geste : l'image est prête, un second appui suffit
          if (e.name === 'NotAllowedError') return toast('Image prête : touchez de nouveau « Partager »', '', 5000);
        }
      }
      download(file);
      toast('Partage direct indisponible ici : image téléchargée, joignez-la dans WhatsApp.', '', 6000);
    }));
    // Sur téléphone, l'aperçu est réduit : un appui l'agrandit
    const stage = $('#stage');
    stage.addEventListener('click', () => {
      if (stage.classList.contains('zoomed') || window.innerWidth <= 1100) stage.classList.toggle('zoomed');
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') stage.classList.remove('zoomed'); });
  }

  // --- Démarrage ---------------------------------------------------------------------------------------
  async function init() {
    buildChoices();
    bindFields();
    bindCrops();
    bindExport();
    prefill();
    try { await A.loadAssets(); } catch (e) {
      console.error(e);
      toast('Polices non chargées. Vérifiez votre connexion et rechargez la page.', 'error', 10000);
      return;
    }
    ready = true;
    draw();
    drawModels();
  }
  init();
})();
