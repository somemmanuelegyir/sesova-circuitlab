/* SESOVA CircuitLab — Interactive circuit canvas (Visual Circuit Design Studio).
   Owns: the circuit being edited, selection, undo/redo, wiring, pan/zoom and the
   simulation run-loop that drives the live visual layer. Rendering is delegated to symbols.js. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  const { Sym } = S;
  const NS = 'http://www.w3.org/2000/svg';
  const SPEEDS = { slow: { ms: 450, n: 1 }, normal: { ms: 160, n: 1 }, fast: { ms: 40, n: 1 }, turbo: { ms: 30, n: 8 } };

  const EXPORT_CSS = `
  .wire{fill:none;stroke:#64748b;stroke-width:2;stroke-linejoin:round}.wire.v1{stroke:#16a34a}.wire.v0{stroke:#2563eb}.wire.vx{stroke:#d97706;stroke-dasharray:5 4}
  .wire-hit,.hit,.pin-hit{fill:none;stroke:none}.wire-arrow{fill:#64748b}.wire-arrow.v1{fill:#16a34a}.wire-arrow.v0{fill:#2563eb}
  .gate-body,.blk{fill:#f8fafc;stroke:#0f172a;stroke-width:2}.gate-body.v1,.blk.v1{fill:#dcfce7}.gate-extra{fill:none;stroke:#0f172a;stroke-width:2}.gate-bubble{fill:#f8fafc;stroke:#0f172a;stroke-width:2}
  .stub{stroke:#0f172a;stroke-width:2}.pin{fill:#0f172a}.junction{fill:#0f172a}.mwire{stroke-width:1.5}.mini{stroke-width:3}
  text{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10px;fill:#0f172a}.blk-title{font-size:12px;font-weight:700;text-anchor:middle}.comp-label{fill:#475569}.pin-name{fill:#475569;font-size:9px}.val{font-size:11px;font-weight:700;text-anchor:end}
  .led{fill:#e2e8f0;stroke:#0f172a;stroke-width:2}.led.v1{fill:#22c55e}.led.v0{fill:#cbd5e1}.led-shine{fill:#fff;opacity:.5}.sw-track{fill:#cbd5e1}.sw-track.on{fill:#22c55e}.sw-knob{fill:#fff;stroke:#0f172a}.clk-icon{stroke:#0f172a;stroke-width:1.5}.clk-tri{fill:none;stroke:#0f172a}
  .sel-box,.grid-bg{display:none}`;

  function Designer(host, cb) {
    this.cb = cb || {};
    this.circuit = S.newCircuit();
    this.sel = { c: new Set(), w: new Set() };
    this.view = { x: 60, y: 60, k: 1 };
    this.mode = 'block'; this.tool = 'select'; this.speed = 'normal'; this.state = 'stopped';
    this.undoStack = []; this.redoStack = []; this.clip = null; this.pasteN = 0;
    this.pointers = new Map(); this.drag = null; this.pendingPin = null; this.hover = null; this.hoverPin = null;
    this.snapOn = true; this.showGrid = true; this.showPinVals = true; this.active = false; this._tickDebt = 0;

    const svg = this.svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'canvas'); svg.setAttribute('tabindex', '0');
    svg.innerHTML = `<defs><pattern id="gp-minor" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" class="grid-dot"/></pattern>
      <pattern id="gp-major" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" class="grid-line" fill="none"/></pattern></defs>
      <g class="vp"><rect class="grid-bg" x="-20000" y="-20000" width="40000" height="40000" fill="url(#gp-minor)"/><rect class="grid-bg major" x="-20000" y="-20000" width="40000" height="40000" fill="url(#gp-major)"/>
      <g class="g-wires"></g><g class="g-junc"></g><g class="g-comps"></g><g class="g-over"></g></g>`;
    host.appendChild(svg);
    this.vp = svg.querySelector('.vp'); this.gW = svg.querySelector('.g-wires'); this.gJ = svg.querySelector('.g-junc');
    this.gC = svg.querySelector('.g-comps'); this.gO = svg.querySelector('.g-over'); this.gridEls = svg.querySelectorAll('.grid-bg');

    this.recompile();
    this._bind();
    this.render();
  }
  const P = Designer.prototype;

  P.emit = function (name /*, ...args */) { const f = this.cb[name]; if (f) f.apply(null, Array.prototype.slice.call(arguments, 1)); };
  P.clientToWorld = function (cx, cy) { const r = this.svg.getBoundingClientRect(); return { x: (cx - r.left - this.view.x) / this.view.k, y: (cy - r.top - this.view.y) / this.view.k }; };
  P.snap = function (v) { return this.snapOn ? Math.round(v / 10) * 10 : Math.round(v); };
  P.msg = function (kind, text) { this.emit('onMessage', kind, text); };

  /* ---------- circuit / simulator lifecycle ---------- */
  P.setCircuit = function (circ, opts) {
    this.stopTimer(); this.flushTicks();
    this.circuit = circ; this.undoStack = []; this.redoStack = []; this.sel = { c: new Set(), w: new Set() };
    this.state = 'stopped'; this.pendingPin = null; this.recompile();
    if (!opts || opts.fit !== false) this.fit(); else this.applyView();
    this.render(); this.emit('onState', this.state); this.emit('onSelect', this.sel); this.emit('onTick');
  };
  P.recompile = function () {
    this.sim = new S.Simulator(this.circuit);
    this._lastTicks = 0;
  };
  P.changed = function (kind) {
    S.pruneWires(this.circuit);
    this.recompile(); this.render();
    this.emit('onChange', kind || 'structure'); this.emit('onTick');
  };
  P.pushUndo = function () {
    this.undoStack.push(JSON.stringify(this.circuit)); if (this.undoStack.length > 100) this.undoStack.shift(); this.redoStack = [];
  };
  P._restore = function (json) {
    this.circuit = JSON.parse(json);
    const ids = new Set(this.circuit.components.map(c => c.id)), wids = new Set(this.circuit.wires.map(w => w.id));
    this.sel.c.forEach(i => { if (!ids.has(i)) this.sel.c.delete(i); }); this.sel.w.forEach(i => { if (!wids.has(i)) this.sel.w.delete(i); });
    this.changed('structure'); this.emit('onSelect', this.sel);
  };
  P.undo = function () { if (!this.undoStack.length) return; this.redoStack.push(JSON.stringify(this.circuit)); this._restore(this.undoStack.pop()); };
  P.redo = function () { if (!this.redoStack.length) return; this.undoStack.push(JSON.stringify(this.circuit)); this._restore(this.redoStack.pop()); };
  P.canUndo = function () { return this.undoStack.length > 0; };
  P.canRedo = function () { return this.redoStack.length > 0; };

  /* ---------- editing operations ---------- */
  P.addAt = function (type, wx, wy, props) {
    this.pushUndo();
    const s = S.sizeOf({ type, props: Object.assign({}, S.LIB[type].defaults, props || {}) });
    let x = this.snap(wx - s.w / 2), y = this.snap(wy - s.h / 2);
    const c = S.addComponent(this.circuit, type, x, y, props);
    this.sel = { c: new Set([c.id]), w: new Set() };
    this.changed('structure'); this.emit('onSelect', this.sel);
    return c;
  };
  P.addAtCenter = function (type) {
    const r = this.svg.getBoundingClientRect();
    let p = this.clientToWorld(r.left + r.width / 2, r.top + r.height / 2);
    const taken = (x, y) => this.circuit.components.some(c => { const b = S.bbox(c); return Math.abs(b.x - x) < 40 && Math.abs(b.y - y) < 30; });
    let n = 0; while (taken(this.snap(p.x - 30), this.snap(p.y - 20)) && n++ < 40) { p = { x: p.x + 30, y: p.y + 30 }; }
    return this.addAt(type, p.x, p.y);
  };
  P.deleteSelection = function () {
    if (!this.sel.c.size && !this.sel.w.size) return;
    this.pushUndo();
    S.removeComponents(this.circuit, Array.from(this.sel.c));
    S.removeWires(this.circuit, w => this.sel.w.has(w.id));
    this.sel = { c: new Set(), w: new Set() };
    this.changed('structure'); this.emit('onSelect', this.sel);
  };
  P.rotateSelection = function (dir) {
    if (!this.sel.c.size) return; this.pushUndo();
    this.sel.c.forEach(id => { const c = S.findComp(this.circuit, id); c.rot = (((c.rot || 0) + (dir || 90)) % 360 + 360) % 360; });
    this.changed('structure');
  };
  P.copy = function () {
    if (!this.sel.c.size) return false;
    const comps = this.circuit.components.filter(c => this.sel.c.has(c.id)).map(c => S.clone(c));
    const wires = this.circuit.wires.filter(w => this.sel.c.has(w.from.c) && this.sel.c.has(w.to.c)).map(w => S.clone(w));
    this.clip = { comps, wires }; this.pasteN = 0; return true;
  };
  P.paste = function () {
    if (!this.clip) return; this.pushUndo(); this.pasteN++;
    const map = {}, off = 20 * this.pasteN, newSel = new Set();
    this.clip.comps.forEach(c => {
      const n = S.addComponent(this.circuit, c.type, c.x + off, c.y + off, S.clone(c.props)); n.rot = c.rot || 0; map[c.id] = n.id; newSel.add(n.id);
    });
    this.clip.wires.forEach(w => { S.addWire(this.circuit, { c: map[w.from.c], p: w.from.p }, { c: map[w.to.c], p: w.to.p }); });
    this.sel = { c: newSel, w: new Set() }; this.changed('structure'); this.emit('onSelect', this.sel);
  };
  P.duplicate = function () { const keep = this.clip, n = this.pasteN; if (this.copy()) { this.pasteN = 0; this.paste(); } if (keep) { this.clip = keep; this.pasteN = n; } };
  P.selectAll = function () { this.sel = { c: new Set(this.circuit.components.map(c => c.id)), w: new Set(this.circuit.wires.map(w => w.id)) }; this.render(); this.emit('onSelect', this.sel); };
  P.select = function (cids, wids) { this.sel = { c: new Set(cids || []), w: new Set(wids || []) }; this.render(); this.emit('onSelect', this.sel); };
  P.nudge = function (dx, dy) {
    if (!this.sel.c.size) return; this.pushUndo();
    this.sel.c.forEach(id => { const c = S.findComp(this.circuit, id); c.x += dx; c.y += dy; });
    this.render(); this.emit('onChange', 'move');
  };
  P.setProp = function (id, key, val) {
    const c = S.findComp(this.circuit, id); if (!c) return; this.pushUndo();
    if (key === 'label') c.label = String(val).slice(0, 16) || c.label; else c.props[key] = val;
    this.changed('props');
  };
  P.toggleSwitch = function (id) {
    const c = S.findComp(this.circuit, id); if (!c || c.type !== 'SWITCH') return;
    c.props.value = c.props.value ? 0 : 1;
    if (this.state !== 'stopped') this.sim.setSource(id, c.props.value);
    this.render(); this.emit('onChange', 'switch'); this.emit('onTick');
  };
  P.canConnect = function (a, b) {
    const ca = S.findComp(this.circuit, a.c), cb = S.findComp(this.circuit, b.c); if (!ca || !cb) return { ok: false, error: 'Invalid pin.' };
    const pa = S.pinsOf(ca).find(p => p.name === a.p), pb = S.pinsOf(cb).find(p => p.name === b.p);
    if (!pa || !pb) return { ok: false, error: 'Invalid pin.' };
    if (pa.dir === pb.dir) return { ok: false, error: pa.dir === 'out' ? 'Cannot connect two outputs together (driver conflict).' : 'Cannot connect two inputs together.' };
    const to = pa.dir === 'in' ? a : b;
    if (this.circuit.wires.some(w => w.to.c === to.c && w.to.p === to.p)) return { ok: false, error: 'That input is already driven. Delete the existing wire first.' };
    return { ok: true };
  };
  P.connect = function (a, b) {
    const chk = this.canConnect(a, b);
    if (!chk.ok) { this.msg('warn', chk.error); return false; }
    this.pushUndo(); const r = S.addWire(this.circuit, a, b);
    if (!r.ok) { this.undoStack.pop(); this.msg('warn', r.error); return false; }
    this.sel = { c: new Set(), w: new Set([r.wire.id]) }; this.changed('structure'); this.emit('onSelect', this.sel);
    return true;
  };

  /* ---------- view ---------- */
  P.applyView = function () { this.vp.setAttribute('transform', `translate(${this.view.x},${this.view.y}) scale(${this.view.k})`); this.emit('onView', this.view); };
  P.zoomAt = function (f, cx, cy) {
    const r = this.svg.getBoundingClientRect(); cx = cx === undefined ? r.width / 2 : cx - r.left; cy = cy === undefined ? r.height / 2 : cy - r.top;
    const k = Math.min(3, Math.max(0.2, this.view.k * f)), s = k / this.view.k;
    this.view.x = cx - (cx - this.view.x) * s; this.view.y = cy - (cy - this.view.y) * s; this.view.k = k; this.applyView();
  };
  P.fit = function () {
    const r = this.svg.getBoundingClientRect(), cs = this.circuit.components;
    if (!cs.length || r.width < 10) { this.view = { x: 60, y: 60, k: 1 }; this.applyView(); return; }
    const bs = cs.map(c => S.bbox(c)), x0 = Math.min(...bs.map(b => b.x)) - 40, y0 = Math.min(...bs.map(b => b.y)) - 50;
    const x1 = Math.max(...bs.map(b => b.x + b.w)) + 40, y1 = Math.max(...bs.map(b => b.y + b.h)) + 50;
    const k = Math.min(1.5, Math.max(0.3, Math.min(r.width / (x1 - x0), r.height / (y1 - y0))));
    this.view = { k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: (r.height - (y1 - y0) * k) / 2 - y0 * k }; this.applyView();
  };
  P.setMode = function (m) { this.mode = m; this.render(); this.emit('onMode', m); };
  P.setTool = function (t) { this.tool = t; this.svg.classList.toggle('tool-pan', t === 'pan'); this.emit('onTool', t); };
  P.setGrid = function (on) { this.showGrid = on; this.gridEls.forEach(e => e.style.display = on ? '' : 'none'); };

  /* ---------- rendering ---------- */
  P.render = function () {
    const ctx = { mode: this.mode, nl: this.sim.netlist, sel: this.sel, showPinVals: this.showPinVals, hover: this.hover, sim: this.sim };
    this.gW.innerHTML = this.circuit.wires.map(w => Sym.drawWire(this.circuit, w, ctx)).join('');
    this.gJ.innerHTML = Sym.junctions(this.circuit);
    this.gC.innerHTML = this.circuit.components.map(c => Sym.drawComp(c, ctx)).join('');
    this.drawOverlay();
    this.live = Array.from(this.svg.querySelectorAll('[data-net]')).map(el => ({ el, n: +el.getAttribute('data-net'), v: -1 }));
    this.labels = Array.from(this.svg.querySelectorAll('[data-netlabel]')).map(el => ({ el, n: +el.getAttribute('data-netlabel') }));
    this.applyView(); this.updateLive();
  };
  P.drawOverlay = function () {
    let o = Sym.drawSelection(this.circuit, this.sel);
    const d = this.drag;
    if (d && d.type === 'marquee') {
      const x = Math.min(d.a.x, d.b.x), y = Math.min(d.a.y, d.b.y);
      o += `<rect class="marquee" x="${x}" y="${y}" width="${Math.abs(d.a.x - d.b.x)}" height="${Math.abs(d.a.y - d.b.y)}"/>`;
    }
    const from = (d && d.type === 'wire' && d.moved) ? d.from : this.pendingPin;
    if (from) {
      const c = S.findComp(this.circuit, from.c), pw = c && S.pinWorld(c, from.p);
      if (pw) {
        o += `<circle class="pin-ring" cx="${pw.x}" cy="${pw.y}" r="8"/>`;
        const cur = d && d.type === 'wire' && d.moved ? d.cur : this.cursor;
        if (cur) {
          const mx = Math.round((pw.x + cur.x) / 20) * 10;
          o += `<path class="wire-preview" d="M${pw.x},${pw.y} L${mx},${pw.y} L${mx},${cur.y} L${cur.x},${cur.y}"/>`;
        }
        if (this.hoverPin) {
          const [hc, hp] = this.hoverPin.split(':'), c2 = S.findComp(this.circuit, hc), p2 = c2 && S.pinWorld(c2, hp);
          if (p2) o += `<circle class="pin-ring ${this.canConnect(from, { c: hc, p: hp }).ok ? 'ok' : 'bad'}" cx="${p2.x}" cy="${p2.y}" r="9"/>`;
        }
      }
    }
    this.gO.innerHTML = o;
  };
  P.updateLive = function () {
    const vals = this.sim.values, powered = this.state !== 'stopped';
    this.svg.classList.toggle('unpowered', !powered);
    const flash = this.state === 'running';
    for (let i = 0; i < this.live.length; i++) {
      const o = this.live[i], v = o.n < 0 ? 2 : vals[o.n];
      if (o.v === v) continue;
      const had = o.v !== -1; o.v = v; const el = o.el, cl = el.classList;
      cl.remove('v0', 'v1', 'vx'); cl.add(v === 1 ? 'v1' : v === 0 ? 'v0' : 'vx');
      if (had && flash && powered && el.classList.contains('wire')) { cl.remove('flash'); void el.getBoundingClientRect; cl.add('flash'); setTimeout(() => cl.remove('flash'), 420); }
    }
    for (let i = 0; i < this.labels.length; i++) {
      const o = this.labels[i], v = o.n < 0 ? 2 : vals[o.n];
      const t = !powered ? '–' : v === 2 ? 'X' : String(v); if (o.el.textContent !== t) o.el.textContent = t;
    }
  };

  /* ---------- simulation control ---------- */
  P.powerUp = function () { this.recompile(); this.sim.reset(); };
  P.run = function () {
    if (this.state === 'running') return;
    if (!this.circuit.components.length) { this.msg('warn', 'Add components to the canvas before running the simulation.'); return; }
    if (this.state === 'stopped') { this.powerUp(); this.render(); S.Storage && S.Storage.bump('runs'); }
    this.state = 'running'; this.emit('onState', this.state); this._loop();
  };
  P._loop = function () {
    if (this.state !== 'running') return;
    const sp = SPEEDS[this.speed] || SPEEDS.normal;
    for (let i = 0; i < sp.n; i++) this.sim.step();
    this.updateLive(); this.emit('onTick');
    this.timer = setTimeout(() => this._loop(), sp.ms);
  };
  P.stopTimer = function () { if (this.timer) clearTimeout(this.timer); this.timer = null; };
  P.pause = function () { if (this.state !== 'running') return; this.stopTimer(); this.state = 'paused'; this.flushTicks(); this.emit('onState', this.state); this.emit('onTick'); };
  P.stepOnce = function () {
    this.stopTimer();
    if (this.state === 'stopped') { this.powerUp(); this.render(); }
    this.state = 'paused'; this.sim.step(); this.updateLive(); this.emit('onState', this.state); this.emit('onTick');
  };
  P.reset = function () {
    this.stopTimer(); this.flushTicks(); this.state = 'stopped'; this.recompile(); this.render(); this.emit('onState', this.state); this.emit('onTick');
  };
  P.setSpeed = function (s) { this.speed = s; };
  P.flushTicks = function () {
    if (!this.sim || !S.Storage) return; const d = this.sim.ticks - (this._lastTicks || 0);
    if (d > 0) { S.Storage.bump('ticks', d); this._lastTicks = this.sim.ticks; }
  };
  /* Instantly settle (clocks frozen) – used by "Evaluate now". */
  P.settleNow = function () {
    if (this.state === 'stopped') { this.powerUp(); this.render(); this.state = 'paused'; this.emit('onState', this.state); }
    const ok = this.sim.settle(); this.updateLive(); this.emit('onTick'); return ok;
  };

  /* ---------- pointer / keyboard ---------- */
  P._bind = function () {
    const svg = this.svg;
    svg.addEventListener('pointerdown', e => this._down(e));
    svg.addEventListener('pointermove', e => this._move(e));
    svg.addEventListener('pointerup', e => this._up(e));
    svg.addEventListener('pointercancel', e => this._up(e, true));
    svg.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => this._key(e));
    window.addEventListener('keyup', e => { if (e.code === 'Space') this.space = false; });
  };
  P._key = function (e) {
    if (!this.active) return;
    const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.code === 'Space') { this.space = true; e.preventDefault(); return; }
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (mod && k === 'y') { e.preventDefault(); this.redo(); }
    else if (mod && k === 'c') { e.preventDefault(); this.copy(); }
    else if (mod && k === 'v') { e.preventDefault(); this.paste(); }
    else if (mod && k === 'd') { e.preventDefault(); this.duplicate(); }
    else if (mod && k === 'a') { e.preventDefault(); this.selectAll(); }
    else if (mod && k === 's') { e.preventDefault(); this.emit('onSaveRequest'); }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); this.deleteSelection(); }
    else if (k === 'r' && !mod) { this.rotateSelection(e.shiftKey ? 270 : 90); }
    else if (k === 'escape') { this.pendingPin = null; this.drag = null; this.sel = { c: new Set(), w: new Set() }; this.render(); this.emit('onSelect', this.sel); }
    else if (k.indexOf('arrow') === 0 && this.sel.c.size) { e.preventDefault(); const s = e.shiftKey ? 50 : 10; this.nudge(k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0); }
    else if (e.code === 'Space') e.preventDefault();
  };
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  P._down = function (e) {
    if (e.button === 2) return;
    this.svg.setPointerCapture(e.pointerId); this.svg.focus({ preventScroll: true });
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = Array.from(this.pointers.values());
      this.drag = { type: 'pinch', d0: dist(a, b), k0: this.view.k, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, v0: Object.assign({}, this.view) }; return;
    }
    const t = e.target, pinEl = t.closest('[data-pin]'), compEl = t.closest('[data-comp]'), wireEl = t.closest('[data-wire]');
    const w = this.clientToWorld(e.clientX, e.clientY), shift = e.shiftKey || e.ctrlKey || e.metaKey;
    if (e.button === 1 || this.tool === 'pan' || this.space) { this.drag = { type: 'pan', x: e.clientX, y: e.clientY, v0: Object.assign({}, this.view) }; return; }
    if (pinEl) {
      const [c, p] = pinEl.getAttribute('data-pin').split(':');
      if (this.pendingPin) {
        const from = this.pendingPin; this.pendingPin = null;
        if (!(from.c === c && from.p === p)) this.connect(from, { c, p }); else this.drawOverlay();
        this.drag = null; return;
      }
      this.drag = { type: 'wire', from: { c, p }, sx: e.clientX, sy: e.clientY, moved: false, cur: w }; return;
    }
    this.pendingPin = null;
    if (compEl) {
      const id = compEl.getAttribute('data-comp');
      if (shift) { this.sel.c.has(id) ? this.sel.c.delete(id) : this.sel.c.add(id); this.render(); this.emit('onSelect', this.sel); this.drag = null; return; }
      if (!this.sel.c.has(id)) { this.sel = { c: new Set([id]), w: new Set() }; this.render(); this.emit('onSelect', this.sel); }
      const orig = {}; this.sel.c.forEach(i => { const c = S.findComp(this.circuit, i); orig[i] = { x: c.x, y: c.y }; });
      this.drag = { type: 'move', id, orig, sw: w, sx: e.clientX, sy: e.clientY, moved: false }; return;
    }
    if (wireEl) {
      const id = wireEl.getAttribute('data-wire');
      if (shift) { this.sel.w.has(id) ? this.sel.w.delete(id) : this.sel.w.add(id); } else this.sel = { c: new Set(), w: new Set([id]) };
      this.render(); this.emit('onSelect', this.sel); this.drag = null; return;
    }
    // empty canvas
    if (e.pointerType === 'touch') this.drag = { type: 'pan', x: e.clientX, y: e.clientY, v0: Object.assign({}, this.view), tapClear: true };
    else this.drag = { type: 'marquee', a: w, b: w, additive: shift, sx: e.clientX, sy: e.clientY, moved: false };
  };
  P._move = function (e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const w = this.clientToWorld(e.clientX, e.clientY); this.cursor = { x: this.snap(w.x), y: this.snap(w.y) };
    const d = this.drag;
    if (!d) {
      const t = e.target, pinEl = t.closest && t.closest('[data-pin]'), compEl = t.closest && t.closest('[data-comp]');
      const hp = pinEl ? pinEl.getAttribute('data-pin') : null, hc = compEl ? compEl.getAttribute('data-comp') : null;
      if (this.pendingPin && (hp !== this.hoverPin || true)) { this.hoverPin = hp; this.drawOverlay(); }
      if (hc !== this.hover && this.showPinVals) { this.hover = hc; this._hoverRender(); }
      return;
    }
    if (d.type === 'pinch' && this.pointers.size >= 2) {
      const [a, b] = Array.from(this.pointers.values()), k = Math.min(3, Math.max(0.2, d.k0 * dist(a, b) / d.d0)), r = this.svg.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top, s = k / d.v0.k, ox = d.mid.x - r.left, oy = d.mid.y - r.top;
      this.view.k = k; this.view.x = mx - (ox - d.v0.x) * s; this.view.y = my - (oy - d.v0.y) * s; this.applyView(); return;
    }
    if (d.type === 'pan') { const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true; this.view.x = d.v0.x + dx; this.view.y = d.v0.y + dy; this.applyView(); return; }
    if (d.type === 'wire') {
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true;
      d.cur = { x: this.cursor.x, y: this.cursor.y };
      if (d.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY), pe = el && el.closest && el.closest('[data-pin]');
        this.hoverPin = pe ? pe.getAttribute('data-pin') : null; this.drawOverlay();
      }
      return;
    }
    if (d.type === 'move') {
      const dxs = e.clientX - d.sx, dys = e.clientY - d.sy;
      if (!d.moved) { if (Math.hypot(dxs, dys) < 4) return; d.moved = true; this.pushUndo(); }
      const dx = this.snap(w.x - d.sw.x), dy = this.snap(w.y - d.sw.y);
      Object.keys(d.orig).forEach(id => { const c = S.findComp(this.circuit, id); c.x = d.orig[id].x + dx; c.y = d.orig[id].y + dy; });
      if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); });
      return;
    }
    if (d.type === 'marquee') {
      d.b = w; if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) d.moved = true; this.drawOverlay();
    }
  };
  P._hoverRender = function () { if (!this._hr) this._hr = requestAnimationFrame(() => { this._hr = 0; if (!this.drag) this.render(); }); };
  P._up = function (e, cancel) {
    this.pointers.delete(e.pointerId);
    const d = this.drag; if (!d) return;
    if (d.type === 'pinch') { if (this.pointers.size < 2) this.drag = null; return; }
    this.drag = null;
    if (d.type === 'pan') { if (d.tapClear && !d.moved) { this.sel = { c: new Set(), w: new Set() }; this.render(); this.emit('onSelect', this.sel); } return; }
    if (cancel) { this.drawOverlay(); return; }
    if (d.type === 'wire') {
      if (d.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY), pe = el && el.closest && el.closest('[data-pin]');
        this.hoverPin = null;
        if (pe) { const [c, p] = pe.getAttribute('data-pin').split(':'); if (!(c === d.from.c && p === d.from.p)) { this.connect(d.from, { c, p }); return; } }
        this.drawOverlay();
      } else {   // tap on a pin: click-to-connect mode
        this.pendingPin = d.from; this.msg('info', 'Pin selected. Tap another pin to complete the wire (Esc to cancel).'); this.drawOverlay();
      }
      return;
    }
    if (d.type === 'move') {
      if (d.moved) { this.emit('onChange', 'move'); this.emit('onSelect', this.sel); }
      else { const c = S.findComp(this.circuit, d.id); if (c && c.type === 'SWITCH') this.toggleSwitch(d.id); }
      return;
    }
    if (d.type === 'marquee') {
      if (d.moved) {
        const x0 = Math.min(d.a.x, d.b.x), x1 = Math.max(d.a.x, d.b.x), y0 = Math.min(d.a.y, d.b.y), y1 = Math.max(d.a.y, d.b.y);
        const hit = this.circuit.components.filter(c => { const b = S.bbox(c); return b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0; }).map(c => c.id);
        const next = d.additive ? new Set([...this.sel.c, ...hit]) : new Set(hit);
        this.sel = { c: next, w: new Set() };
      } else if (!d.additive) this.sel = { c: new Set(), w: new Set() };
      this.render(); this.emit('onSelect', this.sel);
    }
  };

  /* ---------- export ---------- */
  P.exportSVG = function (dark) {
    const cs = this.circuit.components; if (!cs.length) return null;
    const bs = cs.map(c => S.bbox(c)), x0 = Math.min(...bs.map(b => b.x)) - 30, y0 = Math.min(...bs.map(b => b.y)) - 30;
    const x1 = Math.max(...bs.map(b => b.x + b.w)) + 30, y1 = Math.max(...bs.map(b => b.y + b.h)) + 30;
    const clone = this.vp.cloneNode(true);
    clone.removeAttribute('transform'); clone.querySelectorAll('.grid-bg,.g-over').forEach(n => n.remove());
    clone.querySelectorAll('.flash').forEach(n => n.classList.remove('flash'));
    const w = x1 - x0, h = y1 - y0;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${w * 2}" height="${h * 2}"><style>${EXPORT_CSS}</style><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#ffffff"/>${clone.innerHTML}<text x="${x0 + 6}" y="${y1 - 6}" style="font-size:8px;fill:#94a3b8">SESOVA CircuitLab · Developed by Som Emmanuel Egyir · A Sesovatech Engineering Product</text></svg>`;
  };

  S.Designer = Designer;
  S.SPEEDS = SPEEDS;
})(window);
