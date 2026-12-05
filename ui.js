/* SESOVA CircuitLab — small UI toolkit: icons, toasts, modals, downloads. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICONS = {
    play: '<polygon points="7 4 20 12 7 20 7 4"/>', pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    step: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
    zin: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16" y2="16"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
    zout: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16" y2="16"/><line x1="8" y1="11" x2="14" y2="11"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', pointer: '<path d="M5 3l14 8-6 2-2 6z"/>',
    hand: '<path d="M8 13V6.5a1.5 1.5 0 013 0V11m0-1V4.5a1.5 1.5 0 013 0V11m0-4.5a1.5 1.5 0 013 0V14a6 6 0 01-6 6h-1a6 6 0 01-5-3l-2-4a1.5 1.5 0 012.5-1.5L8 14"/>',
    rotate: '<path d="M20 11a8 8 0 10-2.3 5.7"/><polyline points="20 4 20 11 13 11"/>', trash: '<polyline points="4 7 20 7"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>', save: '<path d="M5 4h11l3 3v13H5z"/><rect x="8" y="4" width="7" height="5"/><rect x="8" y="13" width="8" height="7"/>',
    menu: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
    parts: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    insp: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>', plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    folder: '<path d="M3 6a2 2 0 012-2h4l2 3h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>', share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
    check: '<polyline points="5 12 10 17 19 7"/>', x: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>', warn: '<path d="M12 3l10 18H2z"/><line x1="12" y1="10" x2="12" y2="15"/><line x1="12" y1="18" x2="12" y2="18.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="12" y1="7.5" x2="12" y2="8"/>', chev: '<polyline points="6 9 12 15 18 9"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/>', chip: '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
    wave: '<polyline points="2 14 6 14 6 8 11 8 11 16 16 16 16 8 22 8"/>', code: '<polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/>', book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', mem: '<rect x="3" y="7" width="18" height="10" rx="1"/><path d="M7 7v10M11 7v10M15 7v10"/>',
    cpu: '<rect x="7" y="7" width="10" height="10" rx="1"/><rect x="10" y="10" width="4" height="4"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    flip: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 15l3-2-3-2"/>', gate: '<path d="M4 5h8a7 7 0 010 14H4z"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="15" x2="4" y2="15"/><line x1="19" y1="12" x2="23" y2="12"/>',
    alu: '<path d="M3 4h7l2 4 2-4h7l-4 16H7z"/>', search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16" y2="16"/>', grid: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/>', flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3"/>',
    gauge: '<path d="M4 18a8 8 0 1116 0"/><line x1="12" y1="18" x2="16" y2="10"/>', dash: '<rect x="3" y="3" width="8" height="10" rx="1"/><rect x="13" y="3" width="8" height="6" rx="1"/><rect x="13" y="11" width="8" height="10" rx="1"/><rect x="3" y="15" width="8" height="6" rx="1"/>'
  };
  function icon(n, sz) { return `<svg class="ico" width="${sz || 18}" height="${sz || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`; }

  function toast(msg, kind, ms) {
    const host = $('#toast-host'); if (!host) return;
    const t = document.createElement('div'); t.className = 'toast ' + (kind || 'info'); t.setAttribute('role', 'status');
    t.innerHTML = icon(kind === 'warn' ? 'warn' : kind === 'ok' ? 'check' : 'info', 16) + '<span>' + esc(msg) + '</span>';
    host.appendChild(t); while (host.children.length > 3) host.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, ms || 3400);
  }

  function modal(opts) {
    return new Promise(resolve => {
      const host = $('#modal-host'), ov = document.createElement('div'); ov.className = 'modal-ov';
      ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}"><div class="modal-h"><h3>${esc(opts.title)}</h3><button class="icon-btn m-x" aria-label="Close">${icon('x')}</button></div><div class="modal-b">${opts.body || ''}</div><div class="modal-f"></div></div>`;
      const f = $('.modal-f', ov);
      const close = v => { ov.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') close(null); };
      (opts.buttons || [{ label: 'Close', value: true, primary: true }]).forEach(b => {
        const el = document.createElement('button'); el.className = 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''); el.textContent = b.label;
        el.onclick = () => close(opts.collect && b.value !== null ? { value: b.value, data: opts.collect(ov) } : b.value); f.appendChild(el);
      });
      $('.m-x', ov).onclick = () => close(null); ov.addEventListener('pointerdown', e => { if (e.target === ov) close(null); });
      document.addEventListener('keydown', onKey); host.appendChild(ov);
      const first = $('input,textarea,select', ov) || $('.btn.primary', ov); if (first) first.focus();
      if (opts.onOpen) opts.onOpen(ov, close);
    });
  }
  function ask(title, label, value, opts) {
    opts = opts || {};
    return modal({
      title, body: `<label class="field"><span>${esc(label)}</span>${opts.multiline ? `<textarea rows="4" id="ask-in">${esc(value || '')}</textarea>` : `<input id="ask-in" type="text" value="${esc(value || '')}" maxlength="80" autocomplete="off">`}</label>`,
      buttons: [{ label: 'Cancel', value: null }, { label: opts.ok || 'OK', value: 'ok', primary: true }],
      onOpen: (ov, close) => { const i = $('#ask-in', ov); if (i && !opts.multiline) i.addEventListener('keydown', e => { if (e.key === 'Enter') close($('#ask-in', ov).value); }); },
      collect: ov => $('#ask-in', ov).value
    }).then(r => (r && r.value === 'ok') ? r.data : (typeof r === 'string' ? r : null));
  }
  function confirmBox(title, msg, okLabel, danger) {
    return modal({ title, body: `<p>${esc(msg)}</p>`, buttons: [{ label: 'Cancel', value: false }, { label: okLabel || 'OK', value: true, primary: !danger, danger: !!danger }] }).then(v => v === true);
  }
  function download(name, text, mime) {
    const blob = text instanceof Blob ? text : new Blob([text], { type: mime || 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const slug = s => String(s || 'circuit').replace(/[^A-Za-z0-9 ._-]+/g, '').trim().replace(/\s+/g, '_') || 'circuit';
  const fmtDate = iso => { try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
  const chip = v => `<span class="chip v${v === 2 ? 'x' : v}">${v === 2 ? 'X' : v}</span>`;

  S.UI = { $, $$, esc, icon, toast, modal, ask, confirmBox, download, slug, fmtDate, chip };
})(window);
