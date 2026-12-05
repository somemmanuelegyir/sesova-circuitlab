/* SESOVA CircuitLab — Local persistence (projects, settings, activity stats) and share links.
   Uses localStorage; falls back to memory if the browser blocks storage. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  if (typeof require !== 'undefined' && !S.LIB) require('./model.js');

  const KEY_INDEX = 'sesova.cl.index', KEY_PRJ = 'sesova.cl.prj.', KEY_SET = 'sesova.cl.settings', KEY_STAT = 'sesova.cl.stats', KEY_LAST = 'sesova.cl.last';
  let backend = null, persistent = false;

  function init(b) {
    if (b) { backend = b; persistent = true; return; }
    try {
      const t = root.localStorage; t.setItem('__t', '1'); t.removeItem('__t'); backend = t; persistent = true;
    } catch (e) {
      const m = new Map();
      backend = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
      persistent = false;
    }
  }
  function get(k, d) { try { const v = backend.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { backend.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  function listProjects() { return get(KEY_INDEX, []).sort((a, b) => (b.modified || '').localeCompare(a.modified || '')); }
  function loadProject(id) {
    const txt = backend.getItem(KEY_PRJ + id); if (!txt) return null;
    const r = S.deserialize(txt); return r.ok ? r.project : null;
  }
  function saveProject(proj) {
    proj.project.modified = new Date().toISOString();
    const ok = (() => { try { backend.setItem(KEY_PRJ + proj.project.id, S.serialize(proj)); return true; } catch (e) { return false; } })();
    if (!ok) return false;
    const idx = get(KEY_INDEX, []).filter(p => p.id !== proj.project.id);
    idx.push(Object.assign({}, proj.project, { components: proj.circuit.components.length, wires: proj.circuit.wires.length, versions: (proj.versions || []).length }));
    set(KEY_INDEX, idx); set(KEY_LAST, proj.project.id);
    return true;
  }
  function deleteProject(id) {
    try { backend.removeItem(KEY_PRJ + id); } catch (e) { /* ignore */ }
    set(KEY_INDEX, get(KEY_INDEX, []).filter(p => p.id !== id));
    if (get(KEY_LAST, null) === id) set(KEY_LAST, null);
  }
  function duplicateProject(id) {
    const p = loadProject(id); if (!p) return null;
    const c = S.clone(p); c.project.id = S.uid('prj'); c.project.name = p.project.name + ' (copy)';
    c.project.created = new Date().toISOString(); saveProject(c); return c;
  }
  function lastProjectId() { return get(KEY_LAST, null); }

  const DEFAULT_SETTINGS = { theme: 'dark', snap: true, grid: true, speed: 'normal', pinValues: true, folders: [] };
  function settings() { return Object.assign({}, DEFAULT_SETTINGS, get(KEY_SET, {})); }
  function saveSettings(s) { set(KEY_SET, s); }

  const DEFAULT_STATS = { ticks: 0, runs: 0, circuitsBuilt: 0, lessons: {} };
  function stats() { return Object.assign({}, DEFAULT_STATS, get(KEY_STAT, {})); }
  function bump(field, n) { const s = stats(); s[field] = (s[field] || 0) + (n || 1); set(KEY_STAT, s); }
  function setLesson(id, done) { const s = stats(); s.lessons = s.lessons || {}; s.lessons[id] = done; set(KEY_STAT, s); }

  function wipe() { backend.removeItem(KEY_INDEX); backend.removeItem(KEY_SET); backend.removeItem(KEY_STAT); backend.removeItem(KEY_LAST); }

  /* Share link: circuit (no version history) encoded in the URL fragment. */
  function shareCode(proj) {
    const slim = { format: S.FORMAT, version: S.VERSION, project: proj.project, circuit: proj.circuit, versions: [] };
    const json = JSON.stringify(slim);
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromShareCode(code) {
    try {
      const b64 = code.replace(/-/g, '+').replace(/_/g, '/'); const pad = b64 + '==='.slice((b64.length + 3) % 4);
      return S.deserialize(decodeURIComponent(escape(atob(pad))));
    } catch (e) { return { ok: false, errors: ['Share link is damaged.'], warnings: [] }; }
  }

  S.Storage = { init, listProjects, loadProject, saveProject, deleteProject, duplicateProject, lastProjectId, settings, saveSettings, stats, bump, setLesson, wipe, shareCode, fromShareCode, isPersistent: () => persistent };
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
