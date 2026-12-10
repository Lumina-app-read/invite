/* Modèles d'invitation. Chaque modèle reçoit le même contexte et renvoie du HTML (largeur fixe 600 px). */
(function () {
  'use strict';
  const D = window.Decor;

  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const CIVILITES = {
    Mr: 'Monsieur', Mme: 'Madame', Mlle: 'Mademoiselle', Couple: 'Couple',
    Famille: 'Famille', Dr: 'Docteur', Pasteur: 'Pasteur', Autre: '',
  };

  // --- Utilitaires --------------------------------------------------------------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nl2br = s => esc(s).replace(/\n/g, '<br>');
  const up = s => String(s || '').toLocaleUpperCase('fr-FR');
  const pad = n => String(n).padStart(2, '0');
  // Réduit la taille de police quand le texte est long
  const fit = (text, base, ideal) => {
    const len = String(text || '').length || 1;
    return Math.round(len <= ideal ? base : Math.max(base * 0.5, (base * ideal) / len));
  };
  const time = t => {
    if (!t) return '';
    const [h, m] = String(t).split(':');
    return `${Number(h)}h${m && m !== '00' ? m : '00'}`;
  };

  function buildContext(ev, photos, guest) {
    ev = ev || {};
    // Tant que les prénoms ne sont pas saisis, l'aperçu affiche des intitulés neutres
    const groom = { last: '', ...(ev.groom || {}) }, bride = { last: '', ...(ev.bride || {}) };
    groom.first = (groom.first || '').trim() || 'Marié';
    bride.first = (bride.first || '').trim() || 'Mariée';
    let date = null;
    if (ev.date && /^\d{4}-\d{2}-\d{2}$/.test(ev.date)) {
      const [y, m, d] = ev.date.split('-').map(Number);
      date = new Date(y, m - 1, d);
    }
    const week = [];
    if (date) {
      const monday = new Date(date);
      monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        week.push({ n: d.getDate(), sel: d.getTime() === date.getTime() });
      }
    }
    const ph = (photos || []).map(p => ({ url: p.url, fx: p.focus_x ?? 50, fy: p.focus_y ?? 30 }));
    const P = i => ph[i] || ph[i - 1] || ph[0] || null;

    const g = guest && guest.name ? guest : null;
    const civ = g ? (CIVILITES[g.civility] ?? g.civility ?? '') : '';
    return {
      ev, groom, bride, date, week, P,
      gi: (groom.first || 'L').trim().charAt(0).toUpperCase(),
      bi: (bride.first || 'A').trim().charAt(0).toUpperCase(),
      dayName: date ? JOURS[date.getDay()] : '',
      day: date ? date.getDate() : '',
      month: date ? MOIS[date.getMonth()] : '',
      year: date ? date.getFullYear() : '',
      dateShort: date ? `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}` : '',
      dateLong: date ? `${JOURS[date.getDay()]} ${date.getDate()} ${MOIS[date.getMonth()].toLowerCase()} ${date.getFullYear()}` : '',
      events: (ev.programme || []).filter(e => e && (e.title || e.time || e.venue)),
      dress: (ev.dresscode || []).filter(d => d && d.color),
      contacts: [ev.contact1, ev.contact2].filter(Boolean),
      guest: g,
      guestCiv: civ,
      guestName: g ? g.name : '',
      table: g ? g.table_name : '',
      seats: g && g.seats ? `Valable pour ${g.seats} personne${g.seats > 1 ? 's' : ''}` : '',
    };
  }

  function img(p, cls) {
    if (!p) return `<div class="${cls} ph-empty"><span>Ajoutez une photo</span></div>`;
    return `<img class="${cls}" src="${esc(p.url)}" alt="" style="object-position:${p.fx}% ${p.fy}%" crossorigin="anonymous">`;
  }
  const icon = name => D.ICONS[name] || D.ICONS.alliances;

  // Ligne « invité » (avec un exemple grisé tant qu'aucun invité n'est saisi)
  function guestLine(c, cls) {
    if (!c.guest) return `<div class="${cls} is-placeholder"><small>Mlle, Mme, Mr, Couple</small><strong>Nom de l'invité</strong></div>`;
    const em = Math.max(0.55, Math.min(1, 18 / (c.guestName.length || 1))).toFixed(2);
    return `<div class="${cls}">${c.guestCiv ? `<small>${esc(c.guestCiv)}</small>` : ''}<strong style="font-size:${em}em">${esc(c.guestName)}</strong></div>`;
  }

  // ===========================================================================
  // 1. CHOCOLAT FLORAL — fidèle à l'esprit du modèle commandé, en plus raffiné
  // ===========================================================================
  function chocolat(c) {
    const cream = '#f6ece4';
    const brown = '#4a2218';
    const { groom: g, bride: b, ev } = c;
    const evs = c.events.map(e => `
      <div class="c-ev">
        <div class="c-ev-ico">${icon(e.icon)}</div>
        <h3>${esc(e.title)}</h3>
        ${e.time ? `<div class="c-ev-clock">${D.ICONS.horloge}</div><div class="c-ev-time">${esc(time(e.time))}</div>` : ''}
        ${e.venue ? `<div class="c-ev-venue">${nl2br(e.venue)}</div>` : ''}
        ${e.address ? `<div class="c-ev-addr"><i>${D.ICONS.lieuCoeur}</i><span>${nl2br(e.address)}</span></div>` : ''}
      </div>`).join('');

    return `
    <div class="inv t-choco">
      <section class="c-hero">
        ${img(c.P(0), 'c-hero-img')}
        <div class="c-hero-fade"></div>
        <div class="c-bq c-bq-l">${D.bouquet({ scale: 0.95 })}</div>
        <div class="c-bq c-bq-r">${D.bouquet({ mirror: true, scale: 0.95 })}</div>
        <div class="c-mono">${D.monogramRing(brown)}
          <div class="c-mono-txt"><span>${esc(c.gi)}</span><i>&amp;</i><span>${esc(c.bi)}</span></div>
        </div>
      </section>

      <section class="c-paper paper c-intro">
        ${ev.tagline ? `<p class="c-tagline">${nl2br(ev.tagline)}</p>` : ''}
        <div class="c-divider"><span></span><i>${D.heart(brown)}</i><span></span></div>
        <div class="c-guest-label">Invitation spéciale adressée à</div>
        ${guestLine(c, 'c-guest')}
        <div class="c-rule"></div>
        ${ev.message ? `<p class="c-msg">${nl2br(ev.message)}</p>` : ''}
        <div class="c-names">
          <div class="c-name"><span class="c-script" style="font-size:${fit(g.first, 92, 7)}px">${esc(g.first)}</span><span class="c-last">${esc(up(g.last))}</span></div>
          <span class="c-amp">&amp;</span>
          <div class="c-name"><span class="c-script" style="font-size:${fit(b.first, 92, 7)}px">${esc(b.first)}</span><span class="c-last">${esc(up(b.last))}</span></div>
        </div>
        <div class="c-divider wide"><span></span><i>${D.heart(brown)}</i><span></span></div>
        ${ev.famGroom || ev.famBride ? `<p class="c-families">Avec la bénédiction des familles<br><b>${esc(up(ev.famGroom))}</b>${ev.famGroom && ev.famBride ? ' &amp; ' : ''}<b>${esc(up(ev.famBride))}</b></p>` : ''}
        ${D.tear({ color: cream, core: '#fffaf6', seed: 11, side: 'bottom' })}
      </section>

      <section class="c-std">
        ${img(c.P(1), 'c-std-img')}
        <div class="c-std-shade"></div>
        <div class="c-std-title">Save the Date</div>
        ${c.date ? `
        <div class="c-cal">
          <div class="c-cal-month">${esc(c.month)} ${esc(c.year)}</div>
          <div class="c-cal-row c-cal-head">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
          <div class="c-cal-row">${c.week.map(d => `<span class="${d.sel ? 'sel' : ''}">${d.sel ? `<i>${D.heart('#fff', true)}</i>` : ''}<b>${pad(d.n)}</b></span>`).join('')}</div>
        </div>` : ''}
      </section>

      <section class="c-paper paper c-prog">
        ${D.tear({ color: cream, core: '#fffaf6', seed: 23, side: 'top' })}
        ${c.dateLong ? `<div class="c-datelong">${esc(c.dateLong)}</div>` : ''}
        <div class="c-events n${c.events.length}">${evs}</div>
        ${c.contacts.length ? `<div class="c-contact">${c.contacts.map(p => `<span><i>${D.ICONS.whatsapp}</i>${esc(p)}</span>`).join('')}</div>` : ''}
        ${c.dress.length ? `
        <div class="c-dress">
          <div class="c-dress-title"><span>DRESS</span><em>Code</em></div>
          <div class="c-swatches">${c.dress.map(d => `<div class="c-sw"><i style="--c:${esc(d.color)}"></i><span>${esc(d.name)}</span></div>`).join('')}</div>
          ${ev.dressNote ? `<p class="c-dress-note">${esc(ev.dressNote)}</p>` : ''}
        </div>` : ''}
        ${c.guest && !c.table && !c.seats ? '' : `
        <div class="c-table">
          <span class="c-table-label">Votre table</span>
          <strong class="${c.guest ? '' : 'is-placeholder'}">${esc(c.guest ? (c.table || '—') : 'N° / Nom')}</strong>
          ${c.seats ? `<small>${esc(c.seats)}</small>` : ''}
        </div>`}
        ${D.tear({ color: cream, core: '#fffaf6', seed: 37, side: 'bottom' })}
      </section>

      <section class="c-final">
        ${img(c.P(2), 'c-final-img')}
        <div class="c-final-shade"></div>
        ${ev.closing ? `<div class="c-closing"><span class="c-closing-line"></span><p>${nl2br(ev.closing)}</p><i>${D.heart('#fff', true)}</i></div>` : ''}
        <div class="c-foot"><span>${esc(g.first)} &amp; ${esc(b.first)}</span><b>${esc(c.dateShort)}</b></div>
      </section>
    </div>`;
  }

  // ===========================================================================
  // 2. IVOIRE & OR — classique, élégant, cadre doré
  // ===========================================================================
  function ivoire(c) {
    const gold = '#b08a4f';
    const { groom: g, bride: b, ev } = c;
    return `
    <div class="inv t-ivoire paper">
      <div class="i-frame"></div><div class="i-frame i-frame-in"></div>
      <section class="i-top">
        <div class="i-kicker">Nous nous marions</div>
        ${D.flourish(gold, 220)}
        <div class="i-arch">
          <div class="i-arch-line"></div>
          <div class="i-arch-photo">${img(c.P(0), 'i-arch-img')}</div>
        </div>
        <div class="i-names">
          <span class="i-script" style="font-size:${fit(g.first, 84, 7)}px">${esc(g.first)}</span>
          <span class="i-amp">&amp;</span>
          <span class="i-script" style="font-size:${fit(b.first, 84, 7)}px">${esc(b.first)}</span>
        </div>
        ${g.last || b.last ? `<div class="i-lasts">${esc(up(g.last))} <i>·</i> ${esc(up(b.last))}</div>` : ''}
      </section>

      ${ev.famGroom || ev.famBride ? `
      <p class="i-families">Les familles <b>${esc(up(ev.famGroom))}</b>${ev.famGroom && ev.famBride ? ' et ' : ''}<b>${esc(up(ev.famBride))}</b><br>ont la joie de vous annoncer le mariage de leurs enfants</p>` : ''}

      ${c.date ? `
      <div class="i-date">
        <div class="i-date-side">${esc(up(c.dayName))}</div>
        <div class="i-date-mid"><small>${esc(up(c.month))}</small><strong>${esc(c.day)}</strong></div>
        <div class="i-date-side">${esc(c.year)}</div>
      </div>` : ''}

      <section class="i-guest">
        <div class="i-guest-label">Nous avons l'honneur de convier</div>
        ${guestLine(c, 'i-guest-name')}
        ${D.flourish(gold, 200)}
      </section>

      ${ev.message ? `<p class="i-msg">${nl2br(ev.message)}</p>` : ''}
      ${ev.tagline ? `<p class="i-tagline">${nl2br(ev.tagline)}</p>` : ''}

      <section class="i-prog">
        <h2 class="i-h2">Le programme</h2>
        <div class="i-timeline">
          ${c.events.map(e => `
          <div class="i-ev">
            <div class="i-ev-dot">${icon(e.icon)}</div>
            ${e.time ? `<div class="i-ev-time">${esc(time(e.time))}</div>` : ''}
            <h3>${esc(e.title)}</h3>
            ${e.venue ? `<div class="i-ev-venue">${nl2br(e.venue)}</div>` : ''}
            ${e.address ? `<div class="i-ev-addr">${nl2br(e.address)}</div>` : ''}
          </div>`).join('')}
        </div>
      </section>

      <section class="i-duo">
        <div class="i-duo-a">${img(c.P(1), 'i-duo-img')}</div>
        <div class="i-duo-b">${img(c.P(2), 'i-duo-img')}</div>
      </section>

      ${c.dress.length ? `
      <section class="i-dress">
        <h2 class="i-h2">Dress code</h2>
        <div class="i-swatches">${c.dress.map(d => `<div><i style="--c:${esc(d.color)}"></i><span>${esc(d.name)}</span></div>`).join('')}</div>
        ${ev.dressNote ? `<p class="i-note">${esc(ev.dressNote)}</p>` : ''}
      </section>` : ''}

      ${c.guest && !c.table && !c.seats ? '' : `
      <section class="i-table">
        <span>Votre table</span>
        <strong class="${c.guest ? '' : 'is-placeholder'}">${esc(c.guest ? (c.table || '—') : 'N° / Nom')}</strong>
        ${c.seats ? `<small>${esc(c.seats)}</small>` : ''}
      </section>`}

      ${c.contacts.length ? `<div class="i-contact"><span>Renseignements &amp; confirmation</span>${c.contacts.map(p => `<b>${esc(p)}</b>`).join('<i>·</i>')}</div>` : ''}
      ${ev.closing ? `<p class="i-closing">${nl2br(ev.closing)}</p>` : ''}
      <div class="i-foot">
        <div class="i-mono">${esc(c.gi)}<i>&amp;</i>${esc(c.bi)}</div>
        <span>${esc(c.dateShort)}</span>
      </div>
    </div>`;
  }

  // ===========================================================================
  // 3. ÉMERAUDE ROYALE — gala art déco, vert profond et or
  // ===========================================================================
  function emeraude(c) {
    const gold = '#d8b66e';
    const { groom: g, bride: b, ev } = c;
    return `
    <div class="inv t-emeraude">
      <div class="e-border"></div>
      <section class="e-top">
        ${D.decoFan(gold, 300)}
        <div class="e-kicker">Save the date</div>
        <div class="e-names">
          <span style="font-size:${fit(g.first, 86, 7)}px">${esc(g.first)}</span>
          <i>&amp;</i>
          <span style="font-size:${fit(b.first, 86, 7)}px">${esc(b.first)}</span>
        </div>
        ${g.last || b.last ? `<div class="e-lasts">${esc(up(g.last))} <b>◆</b> ${esc(up(b.last))}</div>` : ''}
        <div class="e-photo">
          <div class="e-photo-in">${img(c.P(0), 'e-photo-img')}</div>
          <svg class="e-photo-frame" viewBox="0 0 440 560" preserveAspectRatio="none"><path d="M40 4 H400 L436 40 V520 L400 556 H40 L4 520 V40 Z" fill="none" stroke="${gold}" stroke-width="2"/><path d="M48 14 H392 L426 48 V512 L392 546 H48 L14 512 V48 Z" fill="none" stroke="${gold}" stroke-width=".8"/></svg>
        </div>
        ${c.date ? `
        <div class="e-date">
          <div><small>${esc(up(c.dayName))}</small></div>
          <div class="e-date-n"><b>${pad(c.day)}</b><i>◆</i><b>${pad(c.date.getMonth() + 1)}</b><i>◆</i><b>${esc(c.year)}</b></div>
          <div><small>${esc(up(c.month))}</small></div>
        </div>` : ''}
      </section>

      <section class="e-guest">
        <div class="e-ticket">
          <span class="e-ticket-label">Invitation personnelle</span>
          ${guestLine(c, 'e-guest-name')}
        </div>
      </section>

      ${ev.tagline ? `<p class="e-tagline">${nl2br(ev.tagline)}</p>` : ''}
      ${ev.message ? `<p class="e-msg">${nl2br(ev.message)}</p>` : ''}
      ${ev.famGroom || ev.famBride ? `<p class="e-families">Familles <b>${esc(up(ev.famGroom))}</b>${ev.famGroom && ev.famBride ? ' &amp; ' : ''}<b>${esc(up(ev.famBride))}</b></p>` : ''}

      <section class="e-prog n${c.events.length}">
        ${c.events.map(e => `
        <div class="e-ev">
          <div class="e-ev-ico">${icon(e.icon)}</div>
          <h3>${esc(e.title)}</h3>
          ${e.time ? `<div class="e-ev-time">${esc(time(e.time))}</div>` : ''}
          ${e.venue ? `<div class="e-ev-venue">${nl2br(e.venue)}</div>` : ''}
          ${e.address ? `<div class="e-ev-addr">${nl2br(e.address)}</div>` : ''}
        </div>`).join('')}
      </section>

      <section class="e-wide">
        ${img(c.P(1), 'e-wide-img')}
        <div class="e-wide-shade"></div>
        ${ev.closing ? `<p class="e-closing">${nl2br(ev.closing)}</p>` : ''}
      </section>

      <section class="e-bottom">
        ${c.dress.length ? `
        <div class="e-dress">
          <h2>Dress code</h2>
          <div class="e-swatches">${c.dress.map(d => `<div><i style="--c:${esc(d.color)}"></i><span>${esc(d.name)}</span></div>`).join('')}</div>
          ${ev.dressNote ? `<p>${esc(ev.dressNote)}</p>` : ''}
        </div>` : ''}
        ${c.guest && !c.table && !c.seats ? '' : `
        <div class="e-table">
          <span>Votre table</span>
          <strong class="${c.guest ? '' : 'is-placeholder'}">${esc(c.guest ? (c.table || '—') : 'N° / Nom')}</strong>
          ${c.seats ? `<small>${esc(c.seats)}</small>` : ''}
        </div>`}
        ${c.contacts.length ? `<div class="e-contact">${c.contacts.map(p => `<span><i>${D.ICONS.whatsapp}</i>${esc(p)}</span>`).join('')}</div>` : ''}
        ${D.decoFan(gold, 220, true)}
        <div class="e-foot">${esc(c.gi)} <i>&amp;</i> ${esc(c.bi)}</div>
      </section>
    </div>`;
  }

  // ===========================================================================
  // 4. MODERNE ÉDITORIAL — esprit magazine, noir & blanc chaleureux
  // ===========================================================================
  function moderne(c) {
    const { groom: g, bride: b, ev } = c;
    return `
    <div class="inv t-moderne">
      <section class="m-cover">
        ${img(c.P(0), 'm-cover-img')}
        <div class="m-cover-shade"></div>
        <div class="m-cover-top"><span>Le mariage de</span><span>${esc(c.dateShort)}</span></div>
        <div class="m-cover-names">
          <span style="font-size:${fit(g.first, 92, 7)}px">${esc(g.first)}</span>
          <span style="font-size:${fit(b.first, 92, 7)}px"><i>&amp;</i> ${esc(b.first)}</span>
        </div>
      </section>

      <section class="m-guest">
        <div class="m-label">Pour</div>
        ${guestLine(c, 'm-guest-name')}
      </section>

      ${ev.message ? `<p class="m-msg">${nl2br(ev.message)}</p>` : ''}
      ${ev.famGroom || ev.famBride ? `<p class="m-families">Familles ${esc(up(ev.famGroom))}${ev.famGroom && ev.famBride ? ' &amp; ' : ''}${esc(up(ev.famBride))}</p>` : ''}

      ${c.date ? `
      <section class="m-date">
        <strong>${pad(c.day)}</strong>
        <div><span>${esc(up(c.month))}</span><span>${esc(c.year)}</span><em>${esc(c.dayName)}</em></div>
      </section>` : ''}

      <section class="m-prog">
        ${c.events.map((e, i) => `
        <div class="m-ev">
          <div class="m-ev-n">${pad(i + 1)}</div>
          <div class="m-ev-body">
            <h3>${esc(e.title)}</h3>
            ${e.venue ? `<div class="m-ev-venue">${nl2br(e.venue)}</div>` : ''}
            ${e.address ? `<div class="m-ev-addr">${nl2br(e.address)}</div>` : ''}
          </div>
          <div class="m-ev-time">${esc(time(e.time))}</div>
        </div>`).join('')}
      </section>

      <section class="m-duo">
        <div>${img(c.P(1), 'm-duo-img')}</div>
        <div>${img(c.P(2), 'm-duo-img')}</div>
        ${ev.tagline ? `<p class="m-tagline">${nl2br(ev.tagline)}</p>` : ''}
      </section>

      <section class="m-info">
        ${c.dress.length ? `
        <div class="m-dress">
          <div class="m-label">Dress code</div>
          <div class="m-swatches">${c.dress.map(d => `<div><i style="--c:${esc(d.color)}"></i><span>${esc(d.name)}</span></div>`).join('')}</div>
          ${ev.dressNote ? `<p>${esc(ev.dressNote)}</p>` : ''}
        </div>` : ''}
        ${c.guest && !c.table && !c.seats ? '' : `
        <div class="m-table">
          <span>Table</span>
          <strong class="${c.guest ? '' : 'is-placeholder'}" style="font-size:${fit(c.guest ? (c.table || '—') : 'N°', 64, 6)}px">${esc(c.guest ? (c.table || '—') : 'N°')}</strong>
          ${c.seats ? `<small>${esc(c.seats)}</small>` : ''}
        </div>`}
      </section>

      ${ev.closing ? `<p class="m-closing">${nl2br(ev.closing)}</p>` : ''}
      <footer class="m-foot">
        <span>${esc(c.gi)} &amp; ${esc(c.bi)}</span>
        ${c.contacts.length ? `<span>RSVP ${c.contacts.map(esc).join(' / ')}</span>` : ''}
      </footer>
    </div>`;
  }

  const TEMPLATES = [
    { id: 'chocolat', name: 'Chocolat Floral', desc: 'Chaleureux, fleurs et papier déchiré — dans l\'esprit de votre modèle', render: chocolat, swatch: ['#4a2218', '#f6ece4', '#e9a45b'] },
    { id: 'ivoire', name: 'Ivoire & Or', desc: 'Classique et raffiné, arche photo et cadre doré', render: ivoire, swatch: ['#fbf6ec', '#b08a4f', '#2f2a24'] },
    { id: 'emeraude', name: 'Émeraude Royale', desc: 'Gala art déco, vert profond et or', render: emeraude, swatch: ['#0d3a2b', '#d8b66e', '#f3ead8'] },
    { id: 'moderne', name: 'Moderne Éditorial', desc: 'Esprit magazine, typographie forte, épuré', render: moderne, swatch: ['#faf7f2', '#141414', '#a7835f'] },
  ];

  function render(templateId, ev, photos, guest) {
    D.paper();
    const t = TEMPLATES.find(x => x.id === templateId) || TEMPLATES[0];
    return t.render(buildContext(ev, photos, guest));
  }

  window.Templates = { list: TEMPLATES, render, CIVILITES };
})();
