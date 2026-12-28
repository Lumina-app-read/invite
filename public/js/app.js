/* Atelier d'invitations — logique de la page */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const isTouch = window.matchMedia('(pointer: coarse)').matches;

  const MAX_PHOTOS = 6;
  const MAX_COLORS = 6;
  const CIVS = ['Mr', 'Mme', 'Mlle', 'Couple', 'Famille', 'Dr', 'Pasteur', 'Autre'];
  const ROLES = ['Couverture', 'Save the date', 'Photo de fin'];

  // Couleurs du dress code proposées par défaut (modifiables, supprimables)
  function defaultDress() {
    return [
      { id: uid(), name: 'Vert', color: '#1f4d3a' },
      { id: uid(), name: 'Blanc', color: '#f3f1ec' },
      { id: uid(), name: 'Noir', color: '#141414' },
      { id: uid(), name: 'Rose', color: '#e8a1b4' },
    ];
  }

  // Point de départ d'un nouvel espace : champs vides, textes types modifiables
  const DEFAULT_EVENT = {
    groom: { first: '', last: '' },
    bride: { first: '', last: '' },
    famGroom: '',
    famBride: '',
    date: '',
    tagline: 'Deux âmes, une seule chair.\nDeux vies, une seule destinée.',
    message: "Parce que l'amour nous unit et que nous avons choisi de marcher ensemble pour la vie, nous serons honorés de votre présence lors de nos cérémonies de mariage.",
    closing: "L'amour a écrit notre rencontre, aujourd'hui il célèbre notre union.\nEt votre présence rendra ce jour plus merveilleux !",
    programme: [
      { id: uid(), icon: 'alliances', title: 'Bénédiction nuptiale', time: '', venue: '', address: '' },
      { id: uid(), icon: 'diner', title: 'Soirée dansante & dégustation', time: '', venue: '', address: '' },
    ],
    contact1: '',
    contact2: '',
    dresscode: defaultDress(),
    dressDefaults: true,
    dressNote: '',
    waMessage: "Bonjour {invité},\n\nC'est avec une immense joie que {mariés} vous invitent à célébrer leur mariage le {date}.\n\nVous trouverez ci-joint votre invitation personnelle.\nAu plaisir de partager ce jour avec vous !",
  };

  const state = {
    event: null,
    template: 'chocolat',
    photos: [],
    guests: [],
    step: 1,
    currentGuestId: null,
    draft: { civility: 'Couple', name: '', table_name: '', seats: '', phone: '' },
    format: 'image',
  };

  // --- API -----------------------------------------------------------------------
  async function api(method, url, body, headers) {
    const opts = { method, headers: headers || {} };
    if (body instanceof Blob) opts.body = body;
    else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== '/api/state') { location.reload(); throw new Error('Session expirée'); }
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
    return data;
  }

  // --- Notifications ------------------------------------------------------------------
  let toastTimer;
  function toast(msg, type = '', ms = 3200) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast'; }, ms);
  }
  function busy(on, text) {
    $('#busy').hidden = !on;
    if (text) $('#busyText').textContent = text;
  }
  function setSaveStatus(text, ok) {
    const s = $('#saveStatus');
    s.textContent = text;
    s.classList.toggle('ok', !!ok);
  }

  // --- Lecture / écriture des champs ------------------------------------------------------
  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  function setPath(obj, path, value) {
    const keys = path.split('.');
    let o = obj;
    keys.slice(0, -1).forEach(k => { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; });
    o[keys[keys.length - 1]] = value;
  }

  let unsaved = false, saving = null;
  function saveNow() {
    unsaved = false;
    const p = putEvent().finally(() => { if (saving === p) saving = null; });
    return (saving = p);
  }
  async function putEvent() {
    try {
      await api('PUT', '/api/event', { event: state.event });
      setSaveStatus('Enregistré', true);
    } catch (e) {
      setSaveStatus('Erreur d\'enregistrement');
      unsaved = true;
      toast(e.message, 'error');
    }
  }
  const saveEvent = debounce(() => { if (unsaved) return saveNow(); }, 600);
  function eventChanged() {
    unsaved = true;
    setSaveStatus('Enregistrement…');
    saveEvent();
    schedulePreviews();
  }

  // Affiche et Save the date relisent l'événement : on enregistre la dernière saisie avant de quitter
  function bindMenu() {
    $$('.mainnav a').forEach(a => a.addEventListener('click', async e => {
      if ((!unsaved && !saving) || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      await (unsaved ? saveNow() : saving);
      if (!unsaved) location.href = a.href;
    }));
  }

  function bindFields() {
    $$('[data-field]').forEach(el => {
      el.value = getPath(state.event, el.dataset.field) ?? '';
      el.addEventListener('input', () => {
        setPath(state.event, el.dataset.field, el.value);
        eventChanged();
      });
    });
  }

  // --- Programme ---------------------------------------------------------------------------
  function renderProgramme() {
    const box = $('#programme');
    const icons = window.Decor.EVENT_ICONS;
    box.innerHTML = state.event.programme.map((e, i) => `
      <div class="ev-row" data-i="${i}">
        <div class="ev-row-top">
          <label>Pictogramme<select data-k="icon">${icons.map(([v, l]) => `<option value="${v}"${e.icon === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Intitulé<input data-k="title" value="${esc(e.title)}" placeholder="Bénédiction nuptiale"></label>
          <label>Heure<input type="time" data-k="time" value="${esc(e.time)}"></label>
          <button type="button" class="icon-btn danger" data-del title="Supprimer ce moment" aria-label="Supprimer">✕</button>
        </div>
        <div class="grid2 stack-sm">
          <label>Lieu<input data-k="venue" value="${esc(e.venue)}" placeholder="Salle de fête …"></label>
          <label>Adresse<textarea data-k="address" rows="2" placeholder="Avenue, quartier, commune, référence">${esc(e.address)}</textarea></label>
        </div>
      </div>`).join('') || '<p class="empty">Aucun moment pour l\'instant.</p>';
  }
  function bindProgramme() {
    const box = $('#programme');
    box.addEventListener('input', ev => {
      const row = ev.target.closest('.ev-row');
      if (!row || !ev.target.dataset.k) return;
      state.event.programme[row.dataset.i][ev.target.dataset.k] = ev.target.value;
      eventChanged();
    });
    box.addEventListener('click', ev => {
      if (!ev.target.closest('[data-del]')) return;
      const row = ev.target.closest('.ev-row');
      state.event.programme.splice(Number(row.dataset.i), 1);
      renderProgramme();
      eventChanged();
    });
    $('#addEventBtn').addEventListener('click', () => {
      if (state.event.programme.length >= 6) return toast('6 moments maximum');
      state.event.programme.push({ id: uid(), icon: 'coupe', title: '', time: '', venue: '', address: '' });
      renderProgramme();
      eventChanged();
      $$('#programme .ev-row').pop().querySelector('[data-k="title"]').focus();
    });
  }

  // --- Dress code -----------------------------------------------------------------------------
  function renderDress() {
    $('#dresscode').innerHTML = state.event.dresscode.map((d, i) => `
      <div class="color-row" data-i="${i}">
        <input type="color" data-k="color" value="${esc(d.color)}" aria-label="Couleur">
        <input type="text" data-k="name" value="${esc(d.name)}" placeholder="Nom" aria-label="Nom de la couleur">
        <button type="button" class="icon-btn danger" data-del aria-label="Retirer">✕</button>
      </div>`).join('');
  }
  function bindDress() {
    const box = $('#dresscode');
    box.addEventListener('input', ev => {
      const row = ev.target.closest('.color-row');
      if (!row) return;
      state.event.dresscode[row.dataset.i][ev.target.dataset.k] = ev.target.value;
      eventChanged();
    });
    box.addEventListener('click', ev => {
      if (!ev.target.closest('[data-del]')) return;
      state.event.dresscode.splice(Number(ev.target.closest('.color-row').dataset.i), 1);
      renderDress();
      eventChanged();
    });
    $('#addColorBtn').addEventListener('click', () => {
      if (state.event.dresscode.length >= MAX_COLORS) return toast(`${MAX_COLORS} couleurs maximum`);
      state.event.dresscode.push({ id: uid(), name: '', color: '#b08a4f' });
      renderDress();
      eventChanged();
    });
  }

  // --- Photos ------------------------------------------------------------------------------------
  function renderPhotos(uploading = 0) {
    const list = $('#photoList');
    list.innerHTML = state.photos.map((p, i) => {
      // position du repère de cadrage dans une vignette 4:5 en « contain »
      const ratio = (p.width && p.height) ? p.width / p.height : 0.8;
      let rw = 100, rh = 100;
      if (ratio > 0.8) rh = (0.8 / ratio) * 100; else rw = (ratio / 0.8) * 100;
      const left = (100 - rw) / 2 + (p.focus_x / 100) * rw;
      const top = (100 - rh) / 2 + (p.focus_y / 100) * rh;
      return `
      <div class="photo" data-id="${p.id}" data-i="${i}">
        <img src="${esc(p.url)}" alt="Photo ${i + 1}" draggable="false">
        <span class="focus" style="left:${left}%;top:${top}%"></span>
        <span class="role">${i + 1} · ${ROLES[i] || 'Galerie'}</span>
        <div class="tools">
          <span>
            <button type="button" data-move="-1" title="Avancer" aria-label="Avancer"${i === 0 ? ' disabled' : ''}>←</button>
            <button type="button" data-move="1" title="Reculer" aria-label="Reculer"${i === state.photos.length - 1 ? ' disabled' : ''}>→</button>
          </span>
          <button type="button" data-remove title="Supprimer" aria-label="Supprimer">🗑</button>
        </div>
      </div>`;
    }).join('') + Array.from({ length: uploading }, () => '<div class="photo uploading">Envoi…</div>').join('');
  }

  async function resizeImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const max = 1800;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
      return { blob, w, h };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function uploadFiles(files) {
    files = Array.from(files).filter(f => f.type.startsWith('image/'));
    const room = MAX_PHOTOS - state.photos.length;
    if (!files.length) return;
    if (room <= 0) return toast(`${MAX_PHOTOS} photos maximum`);
    files = files.slice(0, room);
    let pending = files.length;
    renderPhotos(pending);
    for (const f of files) {
      try {
        const { blob, w, h } = await resizeImage(f);
        const photo = await api('POST', `/api/photos?w=${w}&h=${h}`, blob, { 'Content-Type': 'image/jpeg' });
        state.photos.push(photo);
      } catch (e) {
        toast(`Photo « ${f.name} » illisible par ce navigateur`, 'error', 4500);
      }
      renderPhotos(--pending);
    }
    setSaveStatus('Enregistré', true);
    schedulePreviews();
  }

  function bindPhotos() {
    const dz = $('#dropzone');
    $('#photoInput').addEventListener('change', e => { uploadFiles(e.target.files); e.target.value = ''; });
    ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => uploadFiles(e.dataTransfer.files));

    $('#photoList').addEventListener('click', async ev => {
      const tile = ev.target.closest('.photo[data-id]');
      if (!tile) return;
      const i = Number(tile.dataset.i);
      const photo = state.photos[i];
      const moveBtn = ev.target.closest('[data-move]');
      if (moveBtn) {
        const j = i + Number(moveBtn.dataset.move);
        if (j < 0 || j >= state.photos.length) return;
        [state.photos[i], state.photos[j]] = [state.photos[j], state.photos[i]];
        renderPhotos();
        schedulePreviews();
        await api('PUT', '/api/photos/order', { ids: state.photos.map(p => p.id) });
        return;
      }
      if (ev.target.closest('[data-remove]')) {
        if (!confirm('Supprimer cette photo ?')) return;
        await api('DELETE', `/api/photos/${photo.id}`);
        state.photos.splice(i, 1);
        renderPhotos();
        schedulePreviews();
        return;
      }
      if (ev.target.tagName === 'IMG') {
        // Point de cadrage : coordonnées dans l'image affichée en « contain »
        const r = ev.target.getBoundingClientRect();
        const ratio = (photo.width && photo.height) ? photo.width / photo.height : r.width / r.height;
        let rw = r.width, rh = r.height;
        if (ratio > r.width / r.height) rh = r.width / ratio; else rw = r.height * ratio;
        const ox = (r.width - rw) / 2, oy = (r.height - rh) / 2;
        const fx = Math.max(0, Math.min(100, ((ev.clientX - r.left - ox) / rw) * 100));
        const fy = Math.max(0, Math.min(100, ((ev.clientY - r.top - oy) / rh) * 100));
        photo.focus_x = Math.round(fx);
        photo.focus_y = Math.round(fy);
        renderPhotos();
        schedulePreviews();
        await api('PATCH', `/api/photos/${photo.id}`, { focus_x: photo.focus_x, focus_y: photo.focus_y });
      }
    });
  }

  // --- Aperçus ---------------------------------------------------------------------------------------
  const observers = new WeakMap();
  // Monte un rendu 600 px mis à l'échelle de son conteneur
  function mount(container, html, widthOverride) {
    let box = container.querySelector(':scope > .scale-box');
    if (!box) {
      box = document.createElement('div');
      box.className = 'scale-box';
      box.innerHTML = '<div class="scale-inner"></div>';
      container.appendChild(box);
    }
    const inner = box.firstElementChild;
    inner.innerHTML = html;
    const update = () => {
      const s = (widthOverride || container.clientWidth) / 600;
      box.dataset.scale = s;
      inner.style.transform = `scale(${s})`;
      box.style.height = `${inner.offsetHeight * s}px`;
    };
    update();
    if (!observers.has(inner)) {
      const ro = new ResizeObserver(() => update());
      ro.observe(inner);
      ro.observe(container);
      observers.set(inner, ro);
    }
    return box;
  }

  function draftGuest() {
    const d = state.draft;
    return d.name.trim() ? { ...d, name: d.name.trim(), seats: Number(d.seats) || null } : null;
  }
  function renderPreview1() {
    if (state.step !== 1) return;
    mount($('#preview1'), Templates.render(state.template, state.event, state.photos, null));
  }
  function renderPreview3() {
    if (state.step !== 3) return;
    mount($('#preview3'), Templates.render(state.template, state.event, state.photos, draftGuest()));
  }
  const schedulePreviews = debounce(() => { renderPreview1(); renderPreview3(); }, 120);

  function fillTemplateSelects() {
    $$('#previewTpl1, #previewTpl3').forEach(sel => {
      sel.innerHTML = Templates.list.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
      sel.value = state.template;
      sel.addEventListener('change', () => setTemplate(sel.value));
    });
  }
  async function setTemplate(id) {
    state.template = id;
    $$('#previewTpl1, #previewTpl3').forEach(s => { s.value = id; });
    $$('.tpl').forEach(c => c.classList.toggle('selected', c.dataset.id === id));
    renderPreview1();
    renderPreview3();
    try { await api('PUT', '/api/template', { template: id }); } catch (e) { toast(e.message, 'error'); }
  }

  // --- Galerie des modèles -----------------------------------------------------------------------------
  function renderGallery() {
    const g = $('#gallery');
    g.innerHTML = Templates.list.map(t => `
      <article class="tpl${t.id === state.template ? ' selected' : ''}" data-id="${t.id}">
        <div class="tpl-window" title="Choisir ce modèle">${t.id === state.template ? '<span class="tpl-badge">Sélectionné</span>' : ''}</div>
        <div class="tpl-body">
          <h3>${esc(t.name)}<span class="tpl-dots">${t.swatch.map(c => `<i style="background:${c}"></i>`).join('')}</span></h3>
          <p>${esc(t.desc)}</p>
          <button type="button" class="btn-primary" data-use>Utiliser ce modèle →</button>
        </div>
      </article>`).join('');
    $$('.tpl', g).forEach(card => {
      const win = $('.tpl-window', card);
      const box = mount(win, Templates.render(card.dataset.id, state.event, state.photos, null));
      const inner = box.firstElementChild;
      requestAnimationFrame(() => requestAnimationFrame(() => win.classList.add('anim')));
      card.addEventListener('mouseenter', () => {
        const s = Number(box.dataset.scale);
        const travel = Math.max(0, inner.offsetHeight - win.clientHeight / s);
        inner.style.transform = `scale(${s}) translateY(-${travel}px)`;
      });
      card.addEventListener('mouseleave', () => { inner.style.transform = `scale(${box.dataset.scale})`; });
    });
  }
  function bindGallery() {
    $('#gallery').addEventListener('click', async ev => {
      const card = ev.target.closest('.tpl');
      if (!card) return;
      if (ev.target.closest('[data-use]') || ev.target.closest('.tpl-window')) {
        await setTemplate(card.dataset.id);
        showStep(3);
      }
    });
  }

  // --- Étapes ----------------------------------------------------------------------------------------------
  function showStep(n) {
    if (n > 1 && !(state.event.groom.first && state.event.bride.first)) {
      toast('Indiquez d\'abord les prénoms des mariés');
      n = 1;
    }
    state.step = n;
    localStorage.setItem(stepKey(), n);
    $$('.step').forEach(s => { s.hidden = s.id !== `step-${n}`; });
    $$('.stepper button').forEach(b => {
      const k = Number(b.dataset.step);
      b.classList.toggle('on', k === n);
      b.classList.toggle('done', k < n);
    });
    if (n === 1) renderPreview1();
    if (n === 2) renderGallery();
    if (n === 3) { renderPreview3(); renderGuests(); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Invités -------------------------------------------------------------------------------------------------
  function renderChips() {
    $('#civilityChips').innerHTML = CIVS.map(c =>
      `<button type="button" role="radio" aria-checked="${state.draft.civility === c}" class="${state.draft.civility === c ? 'on' : ''}" data-civ="${c}">${c}</button>`).join('');
  }
  function loadDraft(g) {
    state.currentGuestId = g ? g.id : null;
    state.draft = g
      ? { civility: g.civility, name: g.name, table_name: g.table_name || '', seats: g.seats || '', phone: g.phone || '' }
      : { civility: state.draft.civility, name: '', table_name: '', seats: '', phone: '' };
    $('#gName').value = state.draft.name;
    $('#gTable').value = state.draft.table_name;
    $('#gSeats').value = state.draft.seats;
    $('#gPhone').value = state.draft.phone;
    $('#guestFormTitle').textContent = g ? 'Modifier l\'invité' : 'Nouvel invité';
    $('#newGuestBtn').hidden = !g;
    $('#saveGuestBtn').textContent = g ? 'Mettre à jour' : 'Enregistrer l\'invité';
    $('#guestHint').textContent = '';
    renderChips();
    renderGuests();
    renderPreview3();
  }
  function guestLabel(g) {
    const civ = Templates.CIVILITES[g.civility] ?? '';
    return `${civ} ${g.name}`.trim();
  }
  function renderGuests() {
    const q = ($('#guestSearch').value || '').toLowerCase().trim();
    const list = state.guests.filter(g => !q || `${g.civility} ${g.name} ${g.table_name || ''}`.toLowerCase().includes(q));
    $('#guestCount').textContent = state.guests.length;
    $('#guestList').innerHTML = list.map(g => `
      <li data-id="${g.id}" class="${g.id === state.currentGuestId ? 'active' : ''}">
        <span class="avatar">${esc((g.name || '?').charAt(0).toUpperCase())}</span>
        <span class="info"><strong>${esc(g.civility)} ${esc(g.name)}</strong><small>${g.table_name ? `Table ${esc(g.table_name)}` : 'Sans table'}${g.seats ? ` · ${g.seats} pl.` : ''}${g.phone ? ` · ${esc(g.phone)}` : ''}</small></span>
        <span class="badge ${g.status === 'partagée' ? 'sent' : ''}">${g.status === 'partagée' ? 'Envoyée' : 'Créée'}</span>
        <span class="actions">
          <button type="button" class="icon-btn wa" data-share title="Partager sur WhatsApp" aria-label="Partager">
            <svg viewBox="0 0 32 32" width="16" height="16" fill="currentColor"><path d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.4.7 4.7 1.9 6.6L3 29l7-2.2c1.8 1 3.9 1.6 6 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3z"/></svg>
          </button>
          <button type="button" class="icon-btn danger" data-delete title="Supprimer" aria-label="Supprimer">✕</button>
        </span>
      </li>`).join('') || `<li class="empty">${state.guests.length ? 'Aucun résultat' : 'Aucun invité pour l\'instant. Saisissez le premier ci-dessus.'}</li>`;
  }

  async function saveDraft({ silent = false } = {}) {
    const d = state.draft;
    if (!d.name.trim()) {
      if (!silent) { toast('Saisissez le nom de l\'invité'); $('#gName').focus(); }
      return null;
    }
    const body = { civility: d.civility, name: d.name.trim(), table_name: d.table_name, seats: d.seats, phone: d.phone };
    const saved = state.currentGuestId
      ? await api('PUT', `/api/guests/${state.currentGuestId}`, body)
      : await api('POST', '/api/guests', body);
    const idx = state.guests.findIndex(g => g.id === saved.id);
    if (idx >= 0) state.guests[idx] = saved; else state.guests.unshift(saved);
    state.currentGuestId = saved.id;
    $('#guestFormTitle').textContent = 'Modifier l\'invité';
    $('#newGuestBtn').hidden = false;
    $('#saveGuestBtn').textContent = 'Mettre à jour';
    $('#guestHint').textContent = '✓ Enregistré';
    renderGuests();
    return saved;
  }

  function parseBulk(text) {
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
      const parts = line.split(/\s*[;\t]\s*/);
      let civility = 'Autre', name;
      if (CIVS.some(c => c.toLowerCase() === parts[0].toLowerCase()) && parts.length > 1) {
        civility = CIVS.find(c => c.toLowerCase() === parts[0].toLowerCase());
        parts.shift();
      } else {
        const first = parts[0].split(/\s+/)[0].replace(/\.$/, '');
        const hit = CIVS.find(c => c.toLowerCase() === first.toLowerCase()) || (first.toLowerCase() === 'm' ? 'Mr' : null);
        if (hit) { civility = hit; parts[0] = parts[0].slice(parts[0].indexOf(' ') + 1); }
      }
      name = parts[0];
      return { civility, name, table_name: parts[1] || '', seats: parts[2] || '', phone: parts[3] || '' };
    }).filter(g => g.name);
  }

  function bindGuests() {
    renderChips();
    $('#civilityChips').addEventListener('click', ev => {
      const b = ev.target.closest('[data-civ]');
      if (!b) return;
      state.draft.civility = b.dataset.civ;
      renderChips();
      schedulePreviews();
    });
    const map = { gName: 'name', gTable: 'table_name', gSeats: 'seats', gPhone: 'phone' };
    Object.entries(map).forEach(([id, key]) => {
      $(`#${id}`).addEventListener('input', e => {
        state.draft[key] = e.target.value;
        $('#guestHint').textContent = state.currentGuestId ? 'Modifications non enregistrées' : '';
        schedulePreviews();
      });
    });
    $('#gName').addEventListener('keydown', e => { if (e.key === 'Enter') $('#saveGuestBtn').click(); });
    $('#saveGuestBtn').addEventListener('click', async () => {
      try { if (await saveDraft()) toast('Invité enregistré'); } catch (e) { toast(e.message, 'error'); }
    });
    $('#newGuestBtn').addEventListener('click', () => { loadDraft(null); $('#gName').focus(); });
    $('#guestSearch').addEventListener('input', renderGuests);

    $('#guestList').addEventListener('click', async ev => {
      const li = ev.target.closest('li[data-id]');
      if (!li) return;
      const g = state.guests.find(x => x.id === Number(li.dataset.id));
      if (!g) return;
      if (ev.target.closest('[data-delete]')) {
        if (!confirm(`Supprimer l'invitation de ${g.civility} ${g.name} ?`)) return;
        await api('DELETE', `/api/guests/${g.id}`);
        state.guests = state.guests.filter(x => x.id !== g.id);
        if (state.currentGuestId === g.id) loadDraft(null); else renderGuests();
        return;
      }
      loadDraft(g);
      if (ev.target.closest('[data-share]')) shareGuest(g);
      else if (window.innerWidth <= 1100) $('#preview3').scrollIntoView({ behavior: 'smooth' });
    });

    $('#bulkBtn').addEventListener('click', async () => {
      const guests = parseBulk($('#bulkInput').value);
      if (!guests.length) return toast('Aucune ligne valide à importer');
      try {
        const res = await api('POST', '/api/guests/bulk', { guests });
        state.guests = res.guests;
        $('#bulkInput').value = '';
        renderGuests();
        toast(`${res.count} invité${res.count > 1 ? 's' : ''} importé${res.count > 1 ? 's' : ''}`);
      } catch (e) { toast(e.message, 'error'); }
    });

    $$('.seg button').forEach(b => b.addEventListener('click', () => {
      state.format = b.dataset.format;
      localStorage.setItem('atelier.format', state.format);
      $$('.seg button').forEach(x => x.classList.toggle('on', x === b));
    }));

    $('#downloadBtn').addEventListener('click', async () => {
      try {
        const g = await saveDraft();
        if (!g) return;
        const file = await withBusy(() => generateFile(g, state.format));
        downloadFile(file);
        toast('Invitation téléchargée');
      } catch (e) { toast(e.message || 'Échec de la génération', 'error'); }
    });
    $('#shareBtn').addEventListener('click', async () => {
      try {
        const g = await saveDraft();
        if (g) shareGuest(g);
      } catch (e) { toast(e.message, 'error'); }
    });
  }

  // --- Export image / PDF ---------------------------------------------------------------------------------------
  async function withBusy(fn, text = 'Préparation de l\'invitation…') {
    busy(true, text);
    try { return await fn(); } finally { busy(false); }
  }

  function fileName(g, ext) {
    const base = `Invitation ${g.civility || ''} ${g.name}`.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
    return `${base}.${ext}`;
  }

  async function generateFile(guest, format) {
    const host = $('#exportHost');
    host.innerHTML = Templates.render(state.template, state.event, state.photos, guest);
    const node = host.firstElementChild;
    try {
      void node.offsetHeight; // déclenche la mise en page et le chargement des polices
      await document.fonts.ready;
      await Promise.all($$('img', node).map(img => (img.complete ? img.decode().catch(() => {}) : new Promise(r => { img.onload = img.onerror = r; }))));
      const width = 600, height = node.offsetHeight;
      // Le fond est repris du modèle lui-même (sinon la librairie le remplace par la couleur imposée)
      const bg = getComputedStyle(node).backgroundColor;
      const canvas = await modernScreenshot.domToCanvas(node, { width, height, scale: 2, backgroundColor: bg });
      if (format === 'pdf') {
        const { jsPDF } = window.jspdf;
        const w = width * 0.75, h = height * 0.75; // px → pt
        const pdf = new jsPDF({ unit: 'pt', format: [w, h], orientation: 'portrait', compress: true });
        pdf.setProperties({ title: fileName(guest, 'pdf').replace(/\.pdf$/, ''), creator: 'Atelier d\'invitations' });
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h, undefined, 'FAST');
        return new File([pdf.output('blob')], fileName(guest, 'pdf'), { type: 'application/pdf' });
      }
      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
      return new File([blob], fileName(guest, 'jpg'), { type: 'image/jpeg' });
    } finally {
      host.innerHTML = '';
    }
  }

  function downloadFile(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // --- WhatsApp ----------------------------------------------------------------------------------------------------
  function waText(g) {
    const ev = state.event;
    const d = ev.date ? new Date(`${ev.date}T12:00:00`) : null;
    const date = d ? d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
    return (ev.waMessage || DEFAULT_EVENT.waMessage)
      .replaceAll('{invité}', guestLabel(g))
      .replaceAll('{mariés}', `${ev.groom.first} & ${ev.bride.first}`)
      .replaceAll('{date}', date)
      .replaceAll('{table}', g.table_name || '');
  }
  function waPhone(raw) {
    if (!raw) return '';
    const plus = raw.trim().startsWith('+');
    let d = raw.replace(/\D/g, '');
    if (!plus) {
      if (d.startsWith('00')) d = d.slice(2);
      else if (d.startsWith('0')) d = `243${d.slice(1)}`; // numéro local RDC
    }
    return d.length >= 8 ? d : '';
  }
  async function markShared(g) {
    try {
      const saved = await api('PUT', `/api/guests/${g.id}`, { status: 'partagée' });
      const i = state.guests.findIndex(x => x.id === g.id);
      if (i >= 0) state.guests[i] = saved;
      renderGuests();
    } catch { /* sans gravité */ }
  }

  let pendingShare = null;
  async function shareGuest(g) {
    let file;
    try {
      file = await withBusy(() => generateFile(g, state.format));
    } catch (e) {
      console.error(e);
      return toast('Impossible de générer l\'invitation', 'error');
    }
    const text = waText(g);
    const canShareFile = isTouch && navigator.canShare && navigator.canShare({ files: [file] });
    if (canShareFile) {
      try {
        await navigator.share({ files: [file], text });
        markShared(g);
        toast('Invitation partagée');
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
        // Le délai de génération a fait expirer le geste : on redemande un clic
      }
    } else {
      downloadFile(file);
    }
    pendingShare = { file, g, text, canShareFile };
    const fmt = state.format === 'pdf' ? 'PDF' : 'image';
    $('#readyText').innerHTML = canShareFile
      ? `L'invitation de <b>${esc(guestLabel(g))}</b> (${fmt}) est prête. Touchez le bouton puis choisissez WhatsApp.`
      : `L'invitation de <b>${esc(guestLabel(g))}</b> a été téléchargée (${fmt} : <b>${esc(file.name)}</b>).<br><br>WhatsApp va s'ouvrir avec le message pré-rempli${waPhone(g.phone) ? ' dans la conversation de l\'invité' : ''} : joignez-y le fichier avec le trombone 📎.`;
    $('#readyShare').textContent = canShareFile ? 'Envoyer sur WhatsApp' : 'Ouvrir WhatsApp';
    $('#readyModal').hidden = false;
  }
  function bindReadyModal() {
    $('#readyClose').addEventListener('click', () => { $('#readyModal').hidden = true; pendingShare = null; });
    $('#readyShare').addEventListener('click', async () => {
      const p = pendingShare;
      $('#readyModal').hidden = true;
      if (!p) return;
      if (p.canShareFile) {
        try { await navigator.share({ files: [p.file], text: p.text }); markShared(p.g); toast('Invitation partagée'); return; }
        catch (e) { if (e.name === 'AbortError') return; downloadFile(p.file); }
      }
      const phone = waPhone(p.g.phone);
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(p.text)}`, '_blank', 'noopener');
      markShared(p.g);
      pendingShare = null;
    });
  }

  // --- Connexion par numéro -------------------------------------------------------------------------------------------
  const stepKey = () => `atelier.step.${state.phone || ''}`;
  const formatPhone = d => (d && d.startsWith('243') && d.length === 12)
    ? `+243 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}`
    : `+${d}`;

  function showLogin() {
    document.body.classList.add('logged-out');
    $('#login').hidden = false;
    $('#app').hidden = true;
    const input = $('#loginPhone');
    input.value = localStorage.getItem('atelier.lastPhone') || '';
    input.focus();
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('#loginBtn');
      $('#loginError').textContent = '';
      btn.disabled = true;
      try {
        const res = await api('POST', '/api/login', { phone: input.value });
        localStorage.setItem('atelier.lastPhone', formatPhone(res.phone));
        location.reload();
      } catch (err) {
        $('#loginError').textContent = err.message === 'Numéro de téléphone invalide'
          ? 'Numéro invalide : saisissez au moins 8 chiffres (ex. 0812345678 ou +243812345678).'
          : err.message;
        btn.disabled = false;
      }
    });
  }

  function bindAccount() {
    $('#accountPhone').textContent = formatPhone(state.phone);
    $('#accountMenuPhone').textContent = formatPhone(state.phone);
    const menu = $('#accountMenu'), btn = $('#accountBtn');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      btn.setAttribute('aria-expanded', String(!menu.hidden));
    });
    document.addEventListener('click', () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); });
    $('#logoutBtn').addEventListener('click', async () => {
      await api('POST', '/api/logout').catch(() => {});
      location.reload();
    });
    $('#resetBtn').addEventListener('click', async () => {
      if (!confirm(`Effacer toutes les données du numéro ${formatPhone(state.phone)} (informations, photos et invités) ? Cette action est définitive.`)) return;
      await api('POST', '/api/reset');
      localStorage.removeItem(stepKey());
      location.reload();
    });
  }

  // --- Démarrage ------------------------------------------------------------------------------------------------------
  async function init() {
    window.Decor.paper(); // pré-calcul de la texture
    let res;
    try {
      res = await fetch('/api/state');
    } catch (e) {
      toast('Serveur injoignable — lancez « npm start »', 'error', 10000);
      return;
    }
    if (res.status === 401) return showLogin();
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      document.body.classList.add('logged-out');
      toast(data.error || `Erreur serveur (${res.status})`, 'error', 60000);
      return;
    }
    state.phone = data.account.phone;
    $('#login').hidden = true;
    $('#app').hidden = false;
    document.body.classList.remove('logged-out');

    const fresh = !data.event;
    state.event = Object.assign(structuredClone(DEFAULT_EVENT), data.event || {});
    state.event.groom = Object.assign({ first: '', last: '' }, state.event.groom);
    state.event.bride = Object.assign({ first: '', last: '' }, state.event.bride);
    state.event.programme = state.event.programme || [];
    state.event.dresscode = state.event.dresscode || [];
    // Espaces créés avant l'ajout des couleurs par défaut : on les propose une fois
    let upgraded = false;
    if (!state.event.dressDefaults) {
      if (!state.event.dresscode.length) state.event.dresscode = defaultDress();
      state.event.dressDefaults = true;
      upgraded = true;
    }
    state.template = Templates.list.some(t => t.id === data.template) ? data.template : 'chocolat';
    state.photos = data.photos || [];
    state.guests = data.guests || [];
    state.format = localStorage.getItem('atelier.format') === 'pdf' ? 'pdf' : 'image';
    $$('.seg button').forEach(x => x.classList.toggle('on', x.dataset.format === state.format));
    if (fresh || upgraded) await api('PUT', '/api/event', { event: state.event });
    setSaveStatus(fresh ? 'Nouvel espace' : 'Données restaurées', true);

    bindAccount();
    bindMenu();
    bindFields();
    renderProgramme(); bindProgramme();
    renderDress(); bindDress();
    renderPhotos(); bindPhotos();
    fillTemplateSelects();
    bindGallery();
    bindGuests();
    bindReadyModal();

    $$('.stepper button, [data-goto]').forEach(b => b.addEventListener('click', () => showStep(Number(b.dataset.step || b.dataset.goto))));

    document.fonts.ready.then(() => schedulePreviews());
    showStep(fresh ? 1 : (Number(localStorage.getItem(stepKey())) || 1));
  }

  init();
})();
