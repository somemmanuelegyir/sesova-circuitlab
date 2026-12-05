/* SESOVA CircuitLab — application shell: navigation, project lifecycle, Circuit Designer page,
   dashboard, projects, settings. Developed by Som Emmanuel Egyir. A Sesovatech Engineering Product. */
(function () {
  'use strict';
  const S = window.SESOVA, UI = S.UI, { $, $$, esc, icon, toast } = UI, LIB = S.LIB;

  const NAV = [
    { id: 'dashboard', name: 'Dashboard', icon: 'dash', tag: 'live' },
    { id: 'designer', name: 'Circuit Designer', icon: 'chip', tag: 'live', full: true },
    { id: 'logic', name: 'Logic Laboratory', icon: 'gate', tag: 'live' },
    { id: 'alu', name: 'ALU Laboratory', icon: 'alu', tag: 'v1.5' },
    { id: 'seq', name: 'Sequential Logic', icon: 'flip', tag: 'basic' },
    { id: 'memory', name: 'Memory Design', icon: 'mem', tag: 'v2.5' },
    { id: 'cpu', name: 'CPU Architecture', icon: 'cpu', tag: 'v2.5' },
    { id: 'waveform', name: 'Waveform Analyzer', icon: 'wave', tag: 'basic' },
    { id: 'hdl', name: 'HDL Laboratory', icon: 'code', tag: 'v3.0' },
    { id: 'analysis', name: 'Engineering Analysis', icon: 'gauge', tag: 'live' },
    { id: 'projects', name: 'My Projects', icon: 'folder', tag: 'live' },
    { id: 'academy', name: 'Engineering Academy', icon: 'book', tag: 'basic' },
    { id: 'settings', name: 'Settings', icon: 'cog', tag: '' }
  ];
  const CATEGORIES = ['Digital Logic', 'Arithmetic Circuits', 'Sequential Logic', 'Memory Design', 'Processor Architecture', 'HDL Projects', 'Custom Chip Projects'];

  const App = S.App = { project: null, designer: null, page: null, settings: null, bottomTab: 'sim', saveTimer: null, issues: [], lastSaved: null };

  /* ================= boot ================= */
  App.init = function () {
    S.Storage.init();
    App.settings = S.Storage.settings(); App.applyTheme();
    $('#nav-toggle').innerHTML = icon('menu', 22);
    $('#nav-toggle').onclick = () => document.body.classList.toggle('nav-open');
    $('#scrim').onclick = () => document.body.classList.remove('nav-open');
    $('#nav').innerHTML = `<div class="brand"><div class="brand-mark">${icon('chip', 20)}</div><div><b>SESOVA CircuitLab</b><span>Design. Visualize. Simulate. Engineer.</span></div></div>
      <div class="nav-list">${NAV.map(n => `<button class="nav-item" data-page="${n.id}">${icon(n.icon)}<span>${n.name}</span>${n.tag ? `<span class="tag ${n.tag === 'live' ? 'live' : n.tag === 'basic' ? 'basic' : ''}">${n.tag === 'live' ? 'LIVE' : n.tag === 'basic' ? 'BASIC' : n.tag}</span>` : ''}</button>`).join('')}</div>
      <div class="nav-foot"><b>Developed by Som Emmanuel Egyir.</b><br>A Sesovatech Engineering Product.<br><span>Knowledge. Skill. Faith.</span></div>`;
    $$('.nav-item').forEach(b => b.onclick = () => App.go(b.dataset.page));
    $('#main').innerHTML = NAV.map(n => `<section class="page${n.full ? ' full' : ''}" id="page-${n.id}" aria-label="${n.name}"></section>`).join('');
    buildDesigner();
    // project: shared link > last opened > new
    let proj = null;
    const m = location.hash.match(/^#share=(.+)$/);
    if (m) {
      const r = S.Storage.fromShareCode(m[1]);
      if (r.ok) { r.project.project.id = S.uid('prj'); r.project.project.name = (r.project.project.name || 'Shared circuit') + ' (shared)'; S.Storage.saveProject(r.project); proj = r.project; toast('Shared circuit imported as a new project.', 'ok'); }
      else toast('Could not open the share link: ' + r.errors.join(' '), 'warn');
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (!proj && S.Storage.lastProjectId()) proj = S.Storage.loadProject(S.Storage.lastProjectId());
    if (!proj) { proj = S.newProject('My First Circuit'); S.Storage.saveProject(proj); }
    App.loadProject(proj, true);
    window.addEventListener('beforeunload', () => App.saveNow());
    document.addEventListener('visibilitychange', () => { if (document.hidden) App.saveNow(); });
    App.go(m && proj ? 'designer' : 'dashboard');
    if (!S.Storage.isPersistent()) toast('Browser storage is blocked: projects will not survive a refresh. Use Export to keep your work.', 'warn', 8000);
  };
  App.applyTheme = function () {
    const t = App.settings.theme, dark = t === 'system' ? !(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) : t === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  };
  App.go = function (id) {
    if (!NAV.some(n => n.id === id)) id = 'dashboard';
    if (App.page === 'designer' && id !== 'designer') { App.designer.active = false; App.designer.pause(); App.designer.flushTicks(); App.saveNow(); }
    if (App.page === 'waveform' && id !== 'waveform') { App.designer.pause(); App.waveHook = null; App.designer.flushTicks(); }
    App.page = id; document.body.classList.remove('nav-open');
    $$('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + id));
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === id));
    const host = $('#page-' + id);
    if (id === 'designer') { App.designer.active = true; requestAnimationFrame(() => { if (!App._fitted) { App.designer.fit(); App._fitted = true; } App.designer.render(); App.refreshAll(); }); return; }
    const renderers = { dashboard: renderDashboard, projects: renderProjects, settings: renderSettings };
    if (renderers[id]) renderers[id](host);
    else if (S.Pages && S.Pages[id]) S.Pages[id](host, App);
    host.scrollTop = 0;
  };

  /* ================= project lifecycle ================= */
  App.loadProject = function (proj, silent) {
    App.project = proj; App.designer.setCircuit(proj.circuit); App._fitted = false;
    $('#pname').value = proj.project.name; App.refreshAll(); App.runValidation();
    if (!silent) toast('Opened "' + proj.project.name + '".', 'ok');
  };
  App.saveNow = function (explicit) {
    if (!App.project) return;
    clearTimeout(App.saveTimer); App.saveTimer = null;
    App.project.circuit = App.designer.circuit;
    const ok = S.Storage.saveProject(App.project);
    App.lastSaved = new Date(); const el = $('#save-ind'); if (el) el.textContent = ok ? 'Saved ' + App.lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not saved!';
    if (explicit) toast(ok ? 'Project saved.' : 'Could not save (storage full or blocked). Use Export.', ok ? 'ok' : 'warn');
    return ok;
  };
  App.queueSave = function () { const el = $('#save-ind'); if (el) el.textContent = 'Unsaved…'; clearTimeout(App.saveTimer); App.saveTimer = setTimeout(() => App.saveNow(), 500); };
  App.newProject = function (name, category, circuit, description) {
    App.saveNow(); const p = S.newProject(name || 'Untitled Circuit'); if (category) p.project.category = category; if (circuit) p.circuit = circuit; if (description) p.project.description = description;
    S.Storage.saveProject(p); S.Storage.bump('circuitsBuilt'); App.loadProject(p, true); App.go('designer'); return p;
  };
  App.openExample = function (id) {
    const ex = S.Examples.find(e => e.id === id); if (!ex) return; const p = ex.build();
    App.saveNow(); S.Storage.saveProject(p); S.Storage.bump('circuitsBuilt'); App.loadProject(p, true); App.go('designer');
    toast('Example opened. It is a normal editable circuit.', 'ok');
  };
  App.openById = function (id) { const p = S.Storage.loadProject(id); if (!p) { toast('That project could not be loaded.', 'warn'); return; } App.saveNow(); App.loadProject(p, true); App.go('designer'); };
  App.getCircuit = function () { return App.designer.circuit; };

  /* ================= designer page ================= */
  function buildDesigner() {
    const b = (id, ic, title, extra) => `<button class="icon-btn" id="${id}" title="${title}" aria-label="${title}"${extra || ''}>${icon(ic)}</button>`;
    $('#page-designer').innerHTML = `<div class="ds">
      <div class="ds-toolbar" role="toolbar" aria-label="Circuit toolbar">
        <button class="icon-btn m-only" id="tb-lib" title="Components" aria-label="Components">${icon('parts')}</button>
        <input class="pname" id="pname" type="text" aria-label="Project name" maxlength="60" autocomplete="off">
        <span class="small dim mono" id="save-ind" style="flex:none;min-width:74px"></span>
        ${b('tb-save', 'save', 'Save (Ctrl+S)')}${b('tb-open', 'folder', 'My projects')}${b('tb-export', 'download', 'Export / share')}
        <span class="sep"></span>${b('tb-undo', 'undo', 'Undo (Ctrl+Z)')}${b('tb-redo', 'redo', 'Redo (Ctrl+Y)')}
        <span class="sep"></span>${b('tb-zout', 'zout', 'Zoom out')}<span class="small mono dim" id="zoom-ind" style="width:38px;text-align:center;flex:none">100%</span>${b('tb-zin', 'zin', 'Zoom in')}${b('tb-fit', 'fit', 'Fit circuit')}
        ${b('tb-select', 'pointer', 'Select tool')}${b('tb-pan', 'hand', 'Pan tool')}
        <span class="sep"></span>${b('tb-rot', 'rotate', 'Rotate selection (R)')}${b('tb-dup', 'copy', 'Duplicate (Ctrl+D)')}${b('tb-del', 'trash', 'Delete selection (Del)')}
        <span class="sep"></span><div class="seg" id="tb-mode" role="group" aria-label="Diagram level"><button data-m="block" class="on" title="Block diagram view">Block</button><button data-m="gate" title="Gate-level view">Gate</button></div>
        <span class="sep"></span>
        <button class="btn runbtn sm" id="tb-run" title="Run / pause simulation">${icon('play', 16)}<span>Run</span></button>${b('tb-step', 'step', 'Step one time unit')}${b('tb-reset', 'stop', 'Stop and reset')}
        <select id="tb-speed" aria-label="Simulation speed"><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option><option value="turbo">Turbo</option></select>
        <span class="state" id="tb-state">STOPPED</span>
        <button class="icon-btn m-only" id="tb-insp" title="Inspector" aria-label="Inspector">${icon('insp')}</button>
      </div>
      <div class="ds-body" id="ds-body">
        <aside class="ds-lib" id="ds-lib" aria-label="Component library"></aside>
        <div class="cv-wrap" id="cv-wrap"><div class="cv-hint" id="cv-hint"><b>Empty circuit</b>Add parts from the component library, then drag from one pin to another to wire them. Tap a pin, then another pin, on touch screens.</div>
          <div class="cv-badge"><span class="tag" id="cv-mode">BLOCK VIEW</span><span class="tag" id="cv-count"></span></div></div>
        <aside class="ds-insp" id="ds-insp" aria-label="Inspector"></aside>
      </div>
      <section class="ds-bottom" id="ds-bottom">
        <div class="bp-tabs" role="tablist"><button class="bp-tab on" data-t="sim" role="tab">Simulation</button><button class="bp-tab" data-t="wave" role="tab">Waveform</button><button class="bp-tab" data-t="issues" role="tab">Issues <span class="n ok" id="issue-n">0</span></button><span style="flex:1"></span><button class="icon-btn" id="bp-min" title="Collapse panel">${icon('chev')}</button></div>
        <div class="bp-body" id="bp-body"></div>
      </section></div>`;
    const D = App.designer = new S.Designer($('#cv-wrap'), {
      onChange: k => App.onChange(k), onSelect: () => App.refreshInspector(), onState: () => App.updateRunUI(), onTick: () => App.scheduleTick(),
      onMessage: (k, t) => toast(t, k === 'warn' ? 'warn' : 'info'), onMode: m => { $$('#tb-mode button').forEach(x => x.classList.toggle('on', x.dataset.m === m)); $('#cv-mode').textContent = m === 'gate' ? 'GATE-LEVEL VIEW' : 'BLOCK VIEW'; },
      onTool: t => { $('#tb-select').classList.toggle('on', t === 'select'); $('#tb-pan').classList.toggle('on', t === 'pan'); }, onView: v => { const z = $('#zoom-ind'); if (z) z.textContent = Math.round(v.k * 100) + '%'; },
      onSaveRequest: () => App.saveNow(true)
    });
    D.setSnap = on => { D.snapOn = on; };
    D.snapOn = App.settings.snap; D.setGrid(App.settings.grid); D.showPinVals = App.settings.pinValues; D.setSpeed(App.settings.speed); $('#tb-speed').value = App.settings.speed;
    D.setTool('select');
    buildLibrary();
    // toolbar wiring
    $('#tb-save').onclick = () => App.saveNow(true); $('#tb-open').onclick = () => App.go('projects'); $('#tb-export').onclick = exportDialog;
    $('#tb-undo').onclick = () => D.undo(); $('#tb-redo').onclick = () => D.redo();
    $('#tb-zin').onclick = () => D.zoomAt(1.25); $('#tb-zout').onclick = () => D.zoomAt(0.8); $('#tb-fit').onclick = () => D.fit();
    $('#tb-select').onclick = () => D.setTool('select'); $('#tb-pan').onclick = () => D.setTool('pan');
    $('#tb-rot').onclick = () => D.rotateSelection(90); $('#tb-dup').onclick = () => D.duplicate(); $('#tb-del').onclick = () => D.deleteSelection();
    $$('#tb-mode button').forEach(x => x.onclick = () => D.setMode(x.dataset.m));
    $('#tb-run').onclick = () => D.state === 'running' ? D.pause() : D.run();
    $('#tb-step').onclick = () => D.stepOnce(); $('#tb-reset').onclick = () => D.reset(); $('#tb-speed').onchange = e => D.setSpeed(e.target.value);
    $('#pname').onchange = e => { App.project.project.name = e.target.value.trim() || 'Untitled Circuit'; e.target.value = App.project.project.name; App.queueSave(); };
    $('#tb-lib').onclick = () => { $('#ds-body').classList.toggle('show-lib'); $('#ds-body').classList.remove('show-insp'); };
    $('#tb-insp').onclick = () => { $('#ds-body').classList.toggle('show-insp'); $('#ds-body').classList.remove('show-lib'); };
    $$('.bp-tab').forEach(t => t.onclick = () => { App.bottomTab = t.dataset.t; $('#ds-bottom').classList.remove('min'); App.renderBottom(true); });
    $('#bp-min').onclick = () => $('#ds-bottom').classList.toggle('min');
    $('#ds-insp').addEventListener('change', onInspChange); $('#ds-insp').addEventListener('click', onInspClick);
    new ResizeObserver(() => { if (App.page === 'designer' && App.wave) App.wave.draw(); }).observe($('#ds-bottom'));
  }

  function libPreview(type) {
    const d = LIB[type], comp = { id: 'p', type, x: 0, y: 0, rot: 0, label: '', props: Object.assign({}, d.defaults) }, s = S.sizeOf(comp);
    return `<svg viewBox="-10 -8 ${s.w + 20} ${s.h + 16}" preserveAspectRatio="xMidYMid meet">${S.Sym.drawComp(comp, { mode: d.kind === 'composite' ? 'block' : 'gate', nl: null, sel: null })}</svg>`;
  }
  function buildLibrary() {
    const cats = ['Input / Output', 'Logic Gates', 'Arithmetic', 'Data Path', 'Sequential'], lib = $('#ds-lib');
    lib.innerHTML = `<div class="lib-search"><input type="text" id="lib-q" placeholder="Search components…" aria-label="Search components"></div>` +
      cats.map(c => `<div class="lib-cat">${c}</div><div class="lib-grid" data-cat="${c}">${Object.keys(LIB).filter(t => LIB[t].cat === c).map(t => `<div class="lib-item" data-type="${t}" title="${esc(LIB[t].name)}: drag onto the canvas, or tap to add">${libPreview(t)}<span>${esc(LIB[t].name)}</span></div>`).join('')}</div>`).join('') +
      `<div class="lib-cat">Planned</div><p class="small dim" style="padding:2px 12px 14px;margin:0">Decoders, comparators, registers, counters, memory and ALU blocks arrive in v1.5 to v2.5. Today you can build them from the gates and blocks above.</p>`;
    $('#lib-q').oninput = e => { const q = e.target.value.toLowerCase(); $$('.lib-item', lib).forEach(i => i.style.display = (i.dataset.type + ' ' + i.title).toLowerCase().includes(q) ? '' : 'none'); };
    $$('.lib-item', lib).forEach(el => {
      let st = null, ghost = null;
      el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; st = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointermove', e => {
        if (!st) return; if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6) { st.moved = true; ghost = el.cloneNode(true); ghost.className = 'ghost lib-item'; document.body.appendChild(ghost); }
        if (ghost) { ghost.style.left = e.clientX - 35 + 'px'; ghost.style.top = e.clientY - 25 + 'px'; }
      });
      el.addEventListener('pointerup', e => {
        if (!st) return; const moved = st.moved; st = null; if (ghost) { ghost.remove(); ghost = null; }
        if (moved) { const r = $('.canvas').getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { const w = App.designer.clientToWorld(e.clientX, e.clientY); App.designer.addAt(el.dataset.type, w.x, w.y); } }
        else addFromLibrary(el.dataset.type);
      });
      el.addEventListener('click', e => { if (e.detail === 0 || e.pointerType === 'touch') addFromLibrary(el.dataset.type); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter') addFromLibrary(el.dataset.type); });
      el.tabIndex = 0;
    });
  }
  function addFromLibrary(type) { App.designer.addAtCenter(type); $('#ds-body').classList.remove('show-lib'); }

  /* ----- state refresh ----- */
  App.onChange = function (kind) {
    if (App.designer.state === 'stopped' || kind !== 'switch') App.queueSave(); else App.queueSave();
    clearTimeout(App._vt); App._vt = setTimeout(() => { App.runValidation(); }, 120);
    if (kind !== 'switch' && kind !== 'move') App.refreshInspector();
    App.updateCanvasMeta(); App.updateUndoUI();
  };
  App.refreshAll = function () { App.refreshInspector(); App.updateRunUI(); App.updateCanvasMeta(); App.updateUndoUI(); App.renderBottom(true); };
  App.updateCanvasMeta = function () {
    const c = App.designer.circuit, h = $('#cv-hint'); if (h) h.style.display = c.components.length ? 'none' : '';
    const n = $('#cv-count'); if (n) n.textContent = c.components.length + ' parts · ' + c.wires.length + ' wires';
  };
  App.updateUndoUI = function () { const D = App.designer; $('#tb-undo').disabled = !D.canUndo(); $('#tb-redo').disabled = !D.canRedo(); };
  App.updateRunUI = function () {
    const st = App.designer.state, run = $('#tb-run');
    run.innerHTML = st === 'running' ? icon('pause', 16) + '<span>Pause</span>' : icon('play', 16) + '<span>' + (st === 'paused' ? 'Resume' : 'Run') + '</span>';
    const s = $('#tb-state'); s.textContent = st.toUpperCase(); s.className = 'state ' + st; $('#tb-reset').disabled = st === 'stopped';
  };
  App.runValidation = function () {
    App.issues = S.validate(App.designer.circuit);
    const e = App.issues.filter(i => i.severity === 'error').length, w = App.issues.filter(i => i.severity === 'warning').length, n = $('#issue-n');
    if (n) { n.textContent = e + w; n.className = 'n' + (e ? '' : w ? ' w' : ' ok'); }
    if (App.bottomTab === 'issues') App.renderBottom(true);
  };
  App.scheduleTick = function () { if (App._tk) return; App._tk = setTimeout(() => { App._tk = 0; App.tickNow(); }, 50); };
  App.tickNow = function () {
    if (App.page === 'waveform' && App.waveHook) { App.waveHook(); return; }
    if (App.page !== 'designer') return;
    App.updateInspectorLive(); App.renderBottom(false); App.updateUndoUI();
  };

  /* ----- bottom panel ----- */
  App.renderBottom = function (full) {
    const body = $('#bp-body'); if (!body) return; const D = App.designer, sim = D.sim;
    $$('.bp-tab').forEach(t => t.classList.toggle('on', t.dataset.t === App.bottomTab));
    if (App.bottomTab === 'sim') {
      App.wave = null; body.classList.remove('wave');
      const sigs = sim.netlist.signals, powered = D.state !== 'stopped';
      const errs = sim.errors.map(e => `<div class="issue error">${icon('x', 16)}<span>${esc(e.msg)}</span></div>`).join('');
      body.innerHTML = `<div class="row small mono dim" style="margin-bottom:8px"><span>State: <b style="color:var(--text)">${D.state.toUpperCase()}</b></span><span>t = <b style="color:var(--text)">${sim.time}</b> t.u.</span><span>transitions: ${sim.transitions}</span><span>components: ${D.circuit.components.length}</span>${sim.netlist.hasClock ? '<span>clock: running</span>' : ''}</div>${errs}` +
        (sigs.length ? `<div class="sigs">${sigs.map(s => { const v = powered ? sim.net(s.net) : -1; return `<div class="sig ${s.role === 'output' ? 'out' : ''}"><span>${esc(s.name)}</span>${v === -1 ? '<span class="dim">–</span>' : UI.chip(v)}</div>`; }).join('')}</div>` : '<p class="dim">No signals yet. Add switches, gates and an LED, then press Run.</p>') +
        (!powered && sigs.length ? '<p class="small dim">The circuit is not powered. Press Run to start the simulation: values appear as signals propagate.</p>' : '');
    } else if (App.bottomTab === 'wave') {
      if (full || !App.wave) {
        body.classList.add('wave');
        body.innerHTML = `<div class="wave-tools"><button class="btn sm" id="w-zin">${icon('zin', 15)}</button><button class="btn sm" id="w-zout">${icon('zout', 15)}</button><label class="switch small"><input type="checkbox" id="w-follow" checked> Follow</label><button class="btn sm" id="w-sig">Signals</button><span style="flex:1"></span><button class="btn sm" id="w-csv">CSV</button><button class="btn sm" id="w-vcd">VCD</button><button class="btn sm" id="w-png">PNG</button></div><div id="w-host"></div>`;
        App.wave = new S.Wave.Viewer($('#w-host'));
        $('#w-zin').onclick = () => App.wave.zoom(1.4); $('#w-zout').onclick = () => App.wave.zoom(0.7);
        $('#w-follow').onchange = e => { App.wave.follow = e.target.checked; App.wave.draw(); };
        $('#w-sig').onclick = () => signalPicker(App.wave); $('#w-csv').onclick = () => UI.download(UI.slug(App.project.project.name) + '_waveform.csv', S.Wave.exportCSV(D.sim), 'text/csv');
        $('#w-vcd').onclick = () => UI.download(UI.slug(App.project.project.name) + '_waveform.vcd', S.Wave.exportVCD(D.sim), 'text/plain');
        $('#w-png').onclick = () => { const a = App.wave.png(); fetch(a).then(r => r.blob()).then(b => UI.download(UI.slug(App.project.project.name) + '_waveform.png', b)); };
      }
      App.wave.setSim(sim); App.wave.draw();
    } else {
      App.wave = null; body.classList.remove('wave');
      const list = App.issues.concat(sim.errors.map(e => ({ severity: 'error', msg: e.msg })));
      body.innerHTML = list.length ? list.map((i, k) => `<div class="issue ${i.severity}" data-i="${k}">${icon(i.severity === 'error' ? 'x' : i.severity === 'warning' ? 'warn' : 'info', 16)}<span><b class="small mono">${i.severity.toUpperCase()}</b> ${esc(i.msg)}</span></div>`).join('') : `<p class="dim">${icon('check', 16)} No issues found. The circuit is structurally valid.</p>`;
      $$('.issue[data-i]', body).forEach(el => el.onclick = () => { const i = list[+el.dataset.i]; if (i.comp) { D.select([i.comp]); } else if (i.wire) D.select([], [i.wire]); });
    }
  };
  function signalPicker(wave) {
    const names = Object.keys(wave.sim.trace);
    UI.modal({ title: 'Visible signals', body: names.map(n => `<label class="switch" style="display:flex;margin:6px 0"><input type="checkbox" value="${esc(n)}" ${wave.hidden.has(n) ? '' : 'checked'}> <span class="mono">${esc(n)}</span></label>`).join('') || '<p class="dim">No signals.</p>', buttons: [{ label: 'Apply', value: 'ok', primary: true }], collect: ov => $$('input', ov).filter(i => !i.checked).map(i => i.value) })
      .then(r => { if (r && r.data) { wave.hidden = new Set(r.data); wave.draw(); } });
  }

  /* ----- inspector ----- */
  function truthHTML(type, props) {
    const key = type + JSON.stringify(props); App._ttc = App._ttc || new Map();
    if (!App._ttc.has(key)) App._ttc.set(key, S.Analysis.componentTable(type, props));
    const t = App._ttc.get(key);
    return `<table class="tt" data-tt><tr>${t.inputs.map(i => `<th>${i}</th>`).join('')}${t.outputs.map(o => `<th>${o}</th>`).join('')}</tr>${t.rows.map(r => `<tr data-in="${r.in.join(',')}">${r.in.map(v => `<td>${v}</td>`).join('')}${r.out.map(v => `<td class="o">${v === 2 ? 'X' : v}</td>`).join('')}</tr>`).join('')}</table>`;
  }
  function projectPanel() {
    const p = App.project.project, c = App.designer.circuit, st = S.Analysis.stats(c);
    const folders = Array.from(new Set(S.Storage.listProjects().map(x => x.folder).filter(Boolean).concat(App.settings.folders || [])));
    return `<h2>Project</h2>
      <label class="field"><span>Description</span><textarea rows="3" data-proj="description" placeholder="What does this circuit do?">${esc(p.description || '')}</textarea></label>
      <label class="field"><span>Category</span><select data-proj="category">${CATEGORIES.map(k => `<option ${k === p.category ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="field"><span>Folder</span><select data-proj="folder"><option value="">(none)</option>${folders.map(f => `<option ${f === p.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
      <div class="insp-sec">Circuit</div><div class="small mono dim">${c.components.length} components · ${c.wires.length} wires · ${st.gates} gates · depth ${st.depth}</div>
      <div class="insp-sec">Versions</div><button class="btn sm" data-act="save-version">${icon('plus', 15)} Save version</button>
      <div style="margin-top:8px">${(App.project.versions || []).slice().reverse().map(v => `<div class="pin-row"><span style="font-family:var(--sans)">${esc(v.name)}<br><span class="dim small">${UI.fmtDate(v.savedAt)}</span></span><span><button class="btn sm" data-act="restore" data-v="${v.id}">Restore</button> <button class="icon-btn" data-act="del-version" data-v="${v.id}" title="Delete version">${icon('trash', 15)}</button></span></div>`).join('') || '<p class="small dim">No saved versions yet.</p>'}</div>
      <p class="small dim" style="margin-top:14px">Select a component to inspect it. Click a switch to toggle it.</p>`;
  }
  function compPanel(c) {
    const d = LIB[c.type], pins = S.pinsOf(c), nl = App.designer.sim.netlist, circ = App.designer.circuit;
    let h = `<h2>${esc(c.label)} <span class="tag">${esc(d.name)}</span></h2><label class="field"><span>Label</span><input type="text" data-prop="label" value="${esc(c.label)}" maxlength="16"></label>`;
    if (d.kind === 'gate' && !d.fixedIn) h += `<label class="field"><span>Inputs</span><select data-prop="inputs">${[2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === S.nIn(c) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    if (d.kind === 'gate') h += `<label class="field"><span>Propagation delay (t.u.)</span><input type="number" data-prop="delay" min="1" max="20" value="${c.props.delay || 1}"></label>`;
    if (c.type === 'CLOCK') h += `<label class="field"><span>Period (t.u., even)</span><input type="number" data-prop="period" min="2" max="200" step="2" value="${c.props.period || 10}"></label>`;
    if (c.type === 'DFF') h += `<label class="field"><span>Power-up state</span><select data-prop="init">${['0', '1', 'X'].map(v => `<option ${String(c.props.init) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label><p class="small dim">Real flip-flops power up unpredictably. 0/1 are conveniences for simulation; X shows the undefined state.</p>`;
    if (c.type === 'SWITCH') h += `<button class="btn sm" data-act="toggle">Toggle (now ${c.props.value ? 'HIGH' : 'LOW'})</button>`;
    h += `<div class="row" style="margin-top:10px"><button class="icon-btn" data-act="rotate" title="Rotate (R)">${icon('rotate')}</button><button class="icon-btn" data-act="dup" title="Duplicate">${icon('copy')}</button><button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button></div>`;
    h += `<div class="insp-sec">Pins (live)</div>` + pins.map(p => {
      let info;
      if (p.dir === 'in') { const w = circ.wires.find(w => w.to.c === c.id && w.to.p === p.name), src = w && S.findComp(circ, w.from.c); info = src ? '← ' + esc(src.label + '.' + w.from.p) : '<span style="color:var(--warn)">not connected</span>'; }
      else { const n = circ.wires.filter(w => w.from.c === c.id && w.from.p === p.name).length; info = '→ ' + n + ' wire' + (n === 1 ? '' : 's'); }
      return `<div class="pin-row"><span>${p.name} <span class="dim small">${p.dir === 'in' ? 'in' : 'out'}</span></span><span class="small dim">${info}</span><span data-lp="${c.id}:${p.name}">${UI.chip(2)}</span></div>`;
    }).join('');
    if (d.kind === 'gate' || d.kind === 'composite') {
      h += `<div class="insp-sec">Truth table <span class="dim">(current row highlighted)</span></div>` + truthHTML(c.type, c.props);
      if (d.kind === 'gate') h += `<div class="insp-sec">Boolean expression</div><div class="expr">${esc(S.gateExpression(c.type, d.fixedIn || S.nIn(c)))}</div><div class="insp-sec">How it works</div><p class="small">${esc(S.GATE_INFO[c.type].desc)}</p>`;
      else h += `<div class="insp-sec">Gate-level implementation</div><p class="small">Switch the toolbar to <b>Gate</b> to see this block expanded into the ${d.template.nodes.length} gates it simulates as.</p>`;
    } else if (c.type === 'DFF') h += `<div class="insp-sec">Behaviour</div><p class="small">On each rising edge of CLK, Q takes the value D had just before the edge. Q is held otherwise. QN is the inverse.</p>`;
    else if (c.type === 'LED') h += `<p class="small dim">Lights when its input is HIGH. Amber means undefined (X).</p>`;
    return h;
  }
  App.refreshInspector = function () {
    const D = App.designer, el = $('#ds-insp'); if (!el) return; const sel = D.sel; let h;
    if (!sel.c.size && !sel.w.size) h = projectPanel();
    else if (sel.c.size === 1 && !sel.w.size) h = compPanel(S.findComp(D.circuit, Array.from(sel.c)[0]));
    else if (sel.w.size === 1 && !sel.c.size) {
      const w = D.circuit.wires.find(x => x.id === Array.from(sel.w)[0]), a = S.findComp(D.circuit, w.from.c), b = S.findComp(D.circuit, w.to.c);
      h = `<h2>Wire</h2><p class="mono">${esc(a.label + '.' + w.from.p)} → ${esc(b.label + '.' + w.to.p)}</p><div class="pin-row"><span>Signal</span><span data-lpw="${w.id}">${UI.chip(2)}</span></div><button class="btn danger sm" data-act="del" style="margin-top:10px">${icon('trash', 15)} Delete wire</button>`;
    } else h = `<h2>${sel.c.size} components selected</h2><div class="row"><button class="btn sm" data-act="rotate">${icon('rotate', 15)} Rotate</button><button class="btn sm" data-act="dup">${icon('copy', 15)} Duplicate</button><button class="btn danger sm" data-act="del">${icon('trash', 15)} Delete</button></div><p class="small dim">Drag to move all. Shift-click to add or remove from the selection.</p>`;
    el.innerHTML = h; App.updateInspectorLive();
  };
  App.updateInspectorLive = function () {
    const D = App.designer, sim = D.sim, powered = D.state !== 'stopped', el = $('#ds-insp'); if (!el) return;
    $$('[data-lp]', el).forEach(n => { const [c, p] = n.dataset.lp.split(':'), v = sim.pin(c, p); n.innerHTML = powered ? UI.chip(v) : '<span class="dim">–</span>'; });
    $$('[data-lpw]', el).forEach(n => { const w = D.circuit.wires.find(x => x.id === n.dataset.lpw); n.innerHTML = w ? (powered ? UI.chip(sim.wire(w)) : '<span class="dim">–</span>') : ''; });
    const tt = $('[data-tt]', el);
    if (tt && D.sel.c.size === 1) {
      const c = S.findComp(D.circuit, Array.from(D.sel.c)[0]), ins = c ? S.pinsOf(c).filter(p => p.dir === 'in').map(p => sim.pin(c.id, p.name)) : [];
      $$('tr[data-in]', tt).forEach(tr => tr.classList.toggle('cur', powered && tr.dataset.in === ins.join(',')));
    }
  };
  function onInspChange(e) {
    const D = App.designer, t = e.target, sel = Array.from(D.sel.c);
    if (t.dataset.prop && sel.length === 1) { let v = t.value; if (t.type === 'number') v = Math.max(+t.min, Math.min(+t.max, parseInt(v, 10) || +t.min)); else if (t.dataset.prop === 'inputs') v = parseInt(v, 10); D.setProp(sel[0], t.dataset.prop, v); }
    else if (t.dataset.proj) { App.project.project[t.dataset.proj] = t.value; App.queueSave(); }
  }
  function onInspClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return; const D = App.designer, a = b.dataset.act, sel = Array.from(D.sel.c);
    if (a === 'toggle' && sel[0]) { D.toggleSwitch(sel[0]); App.refreshInspector(); }
    else if (a === 'rotate') D.rotateSelection(90); else if (a === 'dup') D.duplicate(); else if (a === 'del') D.deleteSelection();
    else if (a === 'save-version') UI.ask('Save version', 'Version name', 'Version ' + ((App.project.versions || []).length + 1)).then(n => {
      if (n === null) return; App.project.versions = App.project.versions || []; App.project.versions.push({ id: S.uid('v'), name: n.trim() || 'Version', savedAt: new Date().toISOString(), circuit: S.clone(D.circuit) });
      App.saveNow(); App.refreshInspector(); toast('Version saved.', 'ok');
    });
    else if (a === 'restore') { const v = App.project.versions.find(x => x.id === b.dataset.v); if (v) UI.confirmBox('Restore version', 'Replace the current circuit with "' + v.name + '"? Undo (Ctrl+Z) can bring the current one back.', 'Restore').then(ok => { if (ok) { D.pushUndo(); D.circuit = S.clone(v.circuit); D.sel = { c: new Set(), w: new Set() }; D.changed('structure'); App.refreshInspector(); } }); }
    else if (a === 'del-version') { App.project.versions = App.project.versions.filter(x => x.id !== b.dataset.v); App.saveNow(); App.refreshInspector(); }
  }

  /* ----- export / share ----- */
  function exportDialog() {
    App.saveNow(); const name = UI.slug(App.project.project.name);
    UI.modal({
      title: 'Export and share', body: `<div class="grid" style="gap:8px"><button class="btn" data-x="json">${icon('download', 16)} Project file (.json) — full circuit, reopenable</button><button class="btn" data-x="svg">${icon('download', 16)} Diagram as SVG (vector)</button><button class="btn" data-x="png">${icon('download', 16)} Diagram as PNG</button><button class="btn" data-x="share">${icon('share', 16)} Share link (circuit encoded in the URL)</button></div><p class="small dim">Project files follow the documented format in docs/PROJECT_FORMAT.md. Import them from My Projects.</p>`,
      buttons: [{ label: 'Close', value: null }],
      onOpen: (ov, close) => $$('[data-x]', ov).forEach(b => b.onclick = () => { close(null); const x = b.dataset.x, D = App.designer;
        if (x === 'json') UI.download(name + '.sesova.json', S.serialize(App.project), 'application/json');
        else if (x === 'svg' || x === 'png') {
          const svg = D.exportSVG(); if (!svg) { toast('Nothing to export: the circuit is empty.', 'warn'); return; }
          if (x === 'svg') UI.download(name + '.svg', svg, 'image/svg+xml');
          else { const img = new Image(); img.onload = () => { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; cv.getContext('2d').drawImage(img, 0, 0); cv.toBlob(b2 => UI.download(name + '.png', b2)); }; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
        } else shareDialog(App.project);
      })
    });
  }
  function shareDialog(proj) {
    const url = location.href.split('#')[0] + '#share=' + S.Storage.shareCode(proj);
    UI.modal({ title: 'Share this circuit', body: `<p class="small dim">Anyone who opens this link gets their own editable copy. Version history is not included.${url.length > 6000 ? ' <b>This link is long; some apps may truncate it. Prefer sharing the project file.</b>' : ''}</p><textarea rows="5" readonly id="share-url" class="mono small">${esc(url)}</textarea>`, buttons: [{ label: 'Close', value: null }, { label: 'Copy link', value: 'copy', primary: true }] })
      .then(v => { if (v === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Link copied.', 'ok'), () => toast('Copy failed: select the text and copy it manually.', 'warn')); } });
  }
  App.exportProject = p => UI.download(UI.slug(p.project.name) + '.sesova.json', S.serialize(p), 'application/json');
  App.shareProject = shareDialog;

  /* ================= dashboard ================= */
  function renderDashboard(host) {
    const projs = S.Storage.listProjects(), st = S.Storage.stats(), lessons = (S.Lessons || []).length, done = Object.keys(st.lessons || {}).filter(k => st.lessons[k]).length;
    const comps = projs.reduce((a, p) => a + (p.components || 0), 0), wires = projs.reduce((a, p) => a + (p.wires || 0), 0);
    const counts = {}; projs.forEach(p => counts[p.category] = (counts[p.category] || 0) + 1);
    const labs = NAV.filter(n => !['dashboard', 'designer', 'projects', 'settings'].includes(n.id));
    host.innerHTML = `
      <div class="hero"><h1>Welcome to SESOVA CircuitLab</h1><p class="dim" style="max-width:60ch;margin:0 0 14px">Design digital circuits gate by gate, wire them, and simulate the actual circuit. Every signal you see comes from the simulation engine.</p>
        <div class="row"><button class="btn primary" id="d-new">${icon('plus', 16)} New Circuit</button><button class="btn" id="d-open">${icon('folder', 16)} Open Project</button><button class="btn" id="d-cont">${icon('chip', 16)} Continue "${esc(App.project.project.name)}"</button></div>
        <div class="flow"><b>BUILD</b> → <b>CONNECT</b> → <b>VISUALIZE</b> → <b>SIMULATE</b> → <b>ANALYZE</b> → <b>OPTIMIZE</b> → <b>ENGINEER</b></div></div>
      <div class="grid g4" style="margin-bottom:18px">
        <div class="card stat"><b>${projs.length}</b><span>Projects</span></div><div class="card stat"><b>${comps}</b><span>Components placed</span></div><div class="card stat"><b>${wires}</b><span>Wires routed</span></div>
        <div class="card stat"><b>${st.runs}</b><span>Simulation runs</span></div><div class="card stat"><b>${st.ticks.toLocaleString()}</b><span>Time units simulated</span></div>
        <div class="card stat"><b>${done}/${lessons}</b><span>Lessons completed</span><div class="bar" style="margin-top:8px"><i style="width:${lessons ? done / lessons * 100 : 0}%"></i></div></div></div>
      <h2>Quick-start tutorials</h2><div class="grid g3" style="margin-bottom:18px">
        <div class="card"><h3>1. Build your first AND circuit</h3><p class="small dim">Guided lesson: place the parts, wire them and verify the truth table. The lesson checks your real circuit.</p><button class="btn sm primary" data-go="academy">Start lesson</button></div>
        <div class="card"><h3>2. Explore a gate</h3><p class="small dim">Flip inputs on any of the eight gates and watch output, truth table and Boolean expression update.</p><button class="btn sm" data-go="logic">Open Logic Laboratory</button></div>
        <div class="card"><h3>3. Open the 4-bit adder</h3><p class="small dim">Four full-adder blocks chained by carry. Switch to Gate view to see the logic inside.</p><button class="btn sm" data-ex="adder4">Open example</button></div></div>
      <h2>Recent projects</h2>${projs.length ? `<div class="grid g3" style="margin-bottom:18px">${projs.slice(0, 6).map(p => projectCard(p, false)).join('')}</div>` : '<p class="dim">No projects yet.</p>'}
      <h2>Project categories</h2><div class="chips" style="margin-bottom:18px">${CATEGORIES.map(c => `<span class="cat" data-cat="${c}">${c}<b>${counts[c] || 0}</b></span>`).join('')}</div>
      <h2>Engineering laboratories</h2><div class="grid g3" style="margin-bottom:18px">${labs.map(l => `<div class="card" style="cursor:pointer" data-go="${l.id}"><div class="row" style="justify-content:space-between"><b>${icon(l.icon)} ${l.name}</b><span class="tag ${l.tag === 'live' ? 'live' : l.tag === 'basic' ? 'basic' : ''}">${l.tag === 'live' ? 'LIVE' : l.tag === 'basic' ? 'BASIC' : 'PLANNED ' + l.tag}</span></div></div>`).join('')}</div>
      <h2>Example circuits</h2><div class="grid g3" style="margin-bottom:18px">${S.Examples.map(e => `<div class="card"><h3>${esc(e.name)}</h3><p class="small dim">${esc(e.desc)}</p><button class="btn sm" data-ex="${e.id}">Open</button></div>`).join('')}</div>
      <h2>Engineering announcements</h2><div class="card"><b>v1.0: Core CircuitLab</b><ul class="small dim" style="margin:6px 0 0;padding-left:18px"><li>Circuit canvas with real wires, a netlist compiler and a 3-valued, delay-aware simulation engine.</li><li>Block and gate-level diagrams drawn from the same model; live HIGH/LOW signal animation.</li><li>Also working today: adders, 2:1 mux, D flip-flop, clock, waveform capture, truth tables, Boolean simplification, K-maps.</li><li>Not yet available: ALU lab, memory, CPU, HDL tooling and chip-design workflows. They are marked as planned, and nothing in them is simulated.</li></ul></div>
      <p class="small dim" style="margin-top:24px">Developed by Som Emmanuel Egyir. A Sesovatech Engineering Product.</p>`;
    $('#d-new', host).onclick = () => newProjectDialog(); $('#d-open', host).onclick = () => App.go('projects'); $('#d-cont', host).onclick = () => App.go('designer');
    wireCommon(host);
  }
  function wireCommon(host) {
    $$('[data-go]', host).forEach(b => b.onclick = () => App.go(b.dataset.go)); $$('[data-ex]', host).forEach(b => b.onclick = () => App.openExample(b.dataset.ex));
    $$('[data-open]', host).forEach(b => b.onclick = e => { if (e.target.closest('[data-pa]')) return; App.openById(b.dataset.open); });
  }
  function newProjectDialog() {
    UI.modal({ title: 'New circuit', body: `<label class="field"><span>Name</span><input type="text" id="np-n" value="Untitled Circuit" maxlength="60"></label><label class="field"><span>Category</span><select id="np-c">${CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></label>`, buttons: [{ label: 'Cancel', value: null }, { label: 'Create', value: 'ok', primary: true }], collect: ov => ({ n: $('#np-n', ov).value.trim(), c: $('#np-c', ov).value }) })
      .then(r => { if (r && r.value === 'ok') App.newProject(r.data.n || 'Untitled Circuit', r.data.c); });
  }
  function projectCard(p, actions) {
    const full = S.Storage.loadProject(p.id), thumb = full ? S.Sym.thumbnail(full.circuit, 260, 110) : '';
    return `<div class="card proj-card" data-open="${p.id}"><div class="thumb-wrap">${thumb}</div><div class="pc-b"><h3>${esc(p.name)}</h3><div class="small dim">${esc(p.category)}${p.folder ? ' · ' + esc(p.folder) : ''} · ${p.components || 0} parts</div><div class="small dim">${UI.fmtDate(p.modified)}</div>${p.description ? `<div class="small" style="margin-top:4px">${esc(p.description.slice(0, 90))}</div>` : ''}
      ${actions ? `<div class="row" style="margin-top:8px" data-pa><button class="btn sm" data-a="open" data-id="${p.id}">Open</button><button class="btn sm" data-a="rename" data-id="${p.id}">Rename</button><button class="btn sm" data-a="dup" data-id="${p.id}">Duplicate</button><button class="btn sm" data-a="move" data-id="${p.id}">Move</button><button class="btn sm" data-a="export" data-id="${p.id}">Export</button><button class="btn sm" data-a="share" data-id="${p.id}">Share</button><button class="btn sm danger" data-a="delete" data-id="${p.id}">Delete</button></div>` : ''}</div></div>`;
  }

  /* ================= projects ================= */
  function renderProjects(host) {
    App.saveNow(); const q = (App._pq || '').toLowerCase(), cat = App._pcat || '', fol = App._pfol || '';
    const all = S.Storage.listProjects(), folders = Array.from(new Set(all.map(p => p.folder).filter(Boolean).concat(App.settings.folders || [])));
    const list = all.filter(p => (!q || (p.name + ' ' + (p.description || '')).toLowerCase().includes(q)) && (!cat || p.category === cat) && (!fol || (fol === '__none' ? !p.folder : p.folder === fol)));
    host.innerHTML = `<div class="page-h"><div><h1>My Projects</h1><p>Projects are saved automatically in this browser. Export a project file to back it up or move it to another device.</p></div>
      <div class="row"><button class="btn primary" id="p-new">${icon('plus', 16)} New project</button><button class="btn" id="p-imp">${icon('upload', 16)} Import file</button><button class="btn" id="p-fold">${icon('folder', 16)} New folder</button><input type="file" id="p-file" accept=".json,application/json" hidden></div></div>
      <div class="row" style="margin-bottom:14px"><input type="text" id="p-q" placeholder="Search projects…" value="${esc(App._pq || '')}" style="max-width:240px"><select id="p-cat" style="max-width:210px"><option value="">All categories</option>${CATEGORIES.map(c => `<option ${c === cat ? 'selected' : ''}>${c}</option>`).join('')}</select><select id="p-fol" style="max-width:190px"><option value="">All folders</option><option value="__none" ${fol === '__none' ? 'selected' : ''}>(no folder)</option>${folders.map(f => `<option ${f === fol ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></div>
      ${list.length ? `<div class="grid g3">${list.map(p => projectCard(p, true)).join('')}</div>` : '<div class="card dim">No projects match.</div>'}`;
    $('#p-new', host).onclick = newProjectDialog; $('#p-imp', host).onclick = () => $('#p-file', host).click();
    $('#p-file', host).onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => {
      const r = S.deserialize(t); if (!r.ok) { UI.modal({ title: 'Import failed', body: '<ul>' + r.errors.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' }); return; }
      r.project.project.id = S.uid('prj'); S.Storage.saveProject(r.project); renderProjects(host);
      toast('Imported "' + r.project.project.name + '"' + (r.warnings.length ? ' with ' + r.warnings.length + ' warning(s): ' + r.warnings[0] : '.'), r.warnings.length ? 'warn' : 'ok', 5000);
    }); e.target.value = ''; };
    $('#p-fold', host).onclick = () => UI.ask('New folder', 'Folder name', '').then(n => { n = n && n.trim(); if (!n) return; App.settings.folders = Array.from(new Set((App.settings.folders || []).concat(n))); S.Storage.saveSettings(App.settings); renderProjects(host); });
    $('#p-q', host).oninput = e => { App._pq = e.target.value; clearTimeout(App._pqt); App._pqt = setTimeout(() => { renderProjects(host); const i = $('#p-q', host); i.focus(); i.setSelectionRange(99, 99); }, 250); };
    $('#p-cat', host).onchange = e => { App._pcat = e.target.value; renderProjects(host); }; $('#p-fol', host).onchange = e => { App._pfol = e.target.value; renderProjects(host); };
    wireCommon(host);
    $$('[data-a]', host).forEach(b => b.onclick = e => { e.stopPropagation(); projectAction(b.dataset.a, b.dataset.id, host, folders); });
  }
  function projectAction(a, id, host, folders) {
    const meta = S.Storage.listProjects().find(p => p.id === id); if (!meta) return;
    if (a === 'open') App.openById(id);
    else if (a === 'rename') UI.ask('Rename project', 'Name', meta.name).then(n => { if (n === null) return; const p = S.Storage.loadProject(id); p.project.name = n.trim() || meta.name; S.Storage.saveProject(p); if (App.project.project.id === id) { App.project.project.name = p.project.name; $('#pname').value = p.project.name; } renderProjects(host); });
    else if (a === 'dup') { S.Storage.duplicateProject(id); renderProjects(host); toast('Project duplicated.', 'ok'); }
    else if (a === 'export') App.exportProject(S.Storage.loadProject(id));
    else if (a === 'share') shareDialog(S.Storage.loadProject(id));
    else if (a === 'move') UI.modal({ title: 'Move to folder', body: `<label class="field"><span>Folder</span><select id="mv-f"><option value="">(none)</option>${folders.map(f => `<option ${f === meta.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>`, buttons: [{ label: 'Cancel', value: null }, { label: 'Move', value: 'ok', primary: true }], collect: ov => $('#mv-f', ov).value })
      .then(r => { if (r && r.value === 'ok') { const p = S.Storage.loadProject(id); p.project.folder = r.data; S.Storage.saveProject(p); if (App.project.project.id === id) App.project.project.folder = r.data; renderProjects(host); } });
    else if (a === 'delete') UI.confirmBox('Delete project', 'Delete "' + meta.name + '" permanently? This cannot be undone.', 'Delete', true).then(ok => {
      if (!ok) return; S.Storage.deleteProject(id);
      if (App.project.project.id === id) { const rest = S.Storage.listProjects(); const next = rest.length ? S.Storage.loadProject(rest[0].id) : S.newProject('My First Circuit'); if (!rest.length) S.Storage.saveProject(next); App.loadProject(next, true); }
      renderProjects(host); toast('Project deleted.', 'ok');
    });
  }

  /* ================= settings ================= */
  function renderSettings(host) {
    const s = App.settings;
    host.innerHTML = `<div class="page-h"><div><h1>Settings</h1><p>Preferences are stored in this browser.</p></div></div>
      <div class="grid g2"><div class="card"><h2>Appearance</h2><div class="seg" id="s-theme">${['dark', 'light', 'system'].map(t => `<button data-t="${t}" class="${s.theme === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
      <div class="card"><h2>Circuit Designer</h2><label class="switch"><input type="checkbox" id="s-snap" ${s.snap ? 'checked' : ''}> Snap to grid</label><br><br><label class="switch"><input type="checkbox" id="s-grid" ${s.grid ? 'checked' : ''}> Show grid</label><br><br><label class="switch"><input type="checkbox" id="s-pv" ${s.pinValues ? 'checked' : ''}> Show pin values on selected / hovered parts</label>
        <label class="field" style="margin-top:14px"><span>Default simulation speed</span><select id="s-speed">${['slow', 'normal', 'fast', 'turbo'].map(v => `<option ${s.speed === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div class="card"><h2>Storage</h2><p class="small dim">${S.Storage.isPersistent() ? 'Projects persist in this browser (localStorage).' : '<b style="color:var(--warn)">Storage is blocked. Work is kept in memory only.</b>'} Clearing site data deletes saved projects; export important work.</p><button class="btn danger" id="s-wipe">Delete all projects and statistics</button></div>
      <div class="card"><h2>About</h2><p><b>SESOVA CircuitLab</b> v${S.VERSION}<br><span class="dim">Design. Visualize. Simulate. Engineer.</span></p><p class="small">Developed by Som Emmanuel Egyir.<br>A Sesovatech Engineering Product.<br><span class="dim">Knowledge. Skill. Faith.</span></p><p class="small dim">Simulation: 3-valued (0, 1, X) event-driven digital logic with propagation delay. Timing figures are model estimates, not results from external EDA tools.</p></div></div>`;
    const save = () => S.Storage.saveSettings(App.settings);
    $$('#s-theme button', host).forEach(b => b.onclick = () => { s.theme = b.dataset.t; save(); App.applyTheme(); renderSettings(host); });
    $('#s-snap', host).onchange = e => { s.snap = e.target.checked; App.designer.snapOn = s.snap; save(); }; $('#s-grid', host).onchange = e => { s.grid = e.target.checked; App.designer.setGrid(s.grid); save(); };
    $('#s-pv', host).onchange = e => { s.pinValues = e.target.checked; App.designer.showPinVals = s.pinValues; save(); }; $('#s-speed', host).onchange = e => { s.speed = e.target.value; App.designer.setSpeed(s.speed); $('#tb-speed').value = s.speed; save(); };
    $('#s-wipe', host).onclick = () => UI.confirmBox('Delete everything', 'This deletes all projects and statistics in this browser.', 'Delete all', true).then(ok => {
      if (!ok) return; S.Storage.listProjects().forEach(p => S.Storage.deleteProject(p.id)); S.Storage.wipe(); App.settings = S.Storage.settings();
      const p = S.newProject('My First Circuit'); S.Storage.saveProject(p); App.loadProject(p, true); renderSettings(host); toast('All data deleted.', 'ok');
    });
  }

  document.addEventListener('DOMContentLoaded', App.init);
})();
