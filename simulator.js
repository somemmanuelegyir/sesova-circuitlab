/* SESOVA CircuitLab — Netlist compiler and digital simulation engine.
   Evaluates the stored circuit graph (never screen positions).
   Update cycle (deterministic, one call to step() = one time unit):
     1. snapshot net values (edge detection samples the pre-tick state)
     2. clock generators toggle if due
     3. events scheduled for this time are applied
     4. every gate whose input changed is evaluated against the new values
     5. each changed output is scheduled at (now + propagation delay)
   Three-valued logic: 0, 1, X (undefined).
   Developed by Som Emmanuel Egyir. A Sesovatech Engineering Product. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  if (typeof require !== 'undefined' && !S.LIB) require('./model.js');
  const { X, LIB, evalOp, inv, pinsOf, findComp } = S;

  /* ---------- Netlist compiler ---------- */
  function compile(circ) {
    const byId = new Map(circ.components.map(c => [c.id, c]));
    const driver = new Map();          // "comp:inputPin" -> "comp:outputPin"
    const skipped = [];
    circ.wires.forEach(w => {
      const a = byId.get(w.from.c), b = byId.get(w.to.c);
      const ok = a && b && LIB[a.type] && LIB[b.type] &&
        pinsOf(a).some(p => p.name === w.from.p && p.dir === 'out') &&
        pinsOf(b).some(p => p.name === w.to.p && p.dir === 'in');
      const k = w.to.c + ':' + w.to.p;
      if (!ok || driver.has(k)) { skipped.push(w.id); return; }   // invalid or conflicting wires are ignored (and reported by validate)
      driver.set(k, w.from.c + ':' + w.from.p);
    });

    let netCount = 0;
    const nodes = [], outNet = new Map(), internal = {}, pending = [];
    const newNet = () => netCount++;

    circ.components.forEach(c => {
      const d = LIB[c.type]; if (!d) return;
      if (d.kind === 'source') {
        const n = newNet(); outNet.set(c.id + ':Y', n);
        nodes.push({ idx: nodes.length, kind: 'src', type: c.type, comp: c.id, out: n, out2: -1, ins: [], delay: 0 });
      } else if (d.kind === 'gate') {
        const n = newNet(); outNet.set(c.id + ':Y', n);
        const node = { idx: nodes.length, kind: 'gate', op: d.op, comp: c.id, out: n, out2: -1, ins: [], delay: Math.max(1, +(c.props.delay) || d.delay) };
        nodes.push(node);
        pending.push({ node, refs: pinsOf(c).filter(p => p.dir === 'in').map(p => ({ ext: c.id + ':' + p.name })) });
      } else if (d.kind === 'dff') {
        const q = newNet(), qn = newNet();
        outNet.set(c.id + ':Q', q); outNet.set(c.id + ':QN', qn);
        const node = { idx: nodes.length, kind: 'dff', comp: c.id, out: q, out2: qn, ins: [], delay: 1, init: String(c.props.init === undefined ? '0' : c.props.init) };
        nodes.push(node);
        pending.push({ node, refs: [{ ext: c.id + ':D' }, { ext: c.id + ':CLK' }] });
      } else if (d.kind === 'composite') {
        const t = d.template, local = {};
        t.nodes.forEach(tn => {
          const n = newNet(); local[tn.id] = n; internal[c.id + '/' + tn.id] = n;
          const node = { idx: nodes.length, kind: 'gate', op: tn.op, comp: c.id, sub: tn.id, out: n, out2: -1, ins: [], delay: d.delay };
          nodes.push(node);
          pending.push({
            node, refs: tn.ins.map(r => (local[r] !== undefined || t.nodes.some(x => x.id === r)) ? { sub: r } : { ext: c.id + ':' + r }), local
          });
        });
        Object.keys(t.outs).forEach(pin => outNet.set(c.id + ':' + pin, local[t.outs[pin]]));
      }
    });

    const inNet = new Map();   // "comp:inputPin" -> driving net or -1
    circ.components.forEach(c => {
      if (!LIB[c.type]) return;
      pinsOf(c).filter(p => p.dir === 'in').forEach(p => {
        const dr = driver.get(c.id + ':' + p.name);
        inNet.set(c.id + ':' + p.name, dr !== undefined && outNet.has(dr) ? outNet.get(dr) : -1);
      });
    });
    pending.forEach(p => {
      p.node.ins = p.refs.map(r => r.ext !== undefined ? inNet.get(r.ext) : internal[p.node.comp + '/' + r.sub]);
    });
    // second pass for composite internal refs that pointed to nodes defined later in the template
    nodes.forEach(n => n.ins = n.ins.map(v => v === undefined ? -1 : v));

    const fan = []; for (let i = 0; i < netCount; i++) fan.push([]);
    nodes.forEach(n => {
      if (n.kind === 'gate') n.ins.forEach(i => { if (i >= 0 && fan[i].indexOf(n.idx) < 0) fan[i].push(n.idx); });
      else if (n.kind === 'dff' && n.ins[1] >= 0) fan[n.ins[1]].push(n.idx);
    });

    // Traced signals (for the waveform analyzer): every component output + every LED input
    const signals = [];
    circ.components.forEach(c => {
      const d = LIB[c.type]; if (!d) return;
      const outs = pinsOf(c).filter(p => p.dir === 'out');
      outs.forEach(p => signals.push({ name: outs.length > 1 ? c.label + '.' + p.name : c.label, comp: c.id, pin: p.name, net: outNet.get(c.id + ':' + p.name), role: d.kind === 'source' ? 'input' : 'node' }));
      if (d.kind === 'sink') signals.push({ name: c.label, comp: c.id, pin: 'A', net: inNet.get(c.id + ':A'), role: 'output' });
    });

    return {
      netCount, nodes, fan, outNet, inNet, internal, signals, skipped,
      hasDff: nodes.some(n => n.kind === 'dff'),
      hasClock: nodes.some(n => n.type === 'CLOCK'),
      pinNet(comp, pin) { const k = comp + ':' + pin; if (outNet.has(k)) return outNet.get(k); return inNet.has(k) ? inNet.get(k) : -1; }
    };
  }

  /* ---------- Simulator ---------- */
  function Simulator(circ) {
    this.circuit = circ;
    this.netlist = compile(circ);
    this.errors = [];
    this.reset();
  }
  Simulator.prototype.reset = function (overrides) {
    const nl = this.netlist;
    this.overrides = overrides || {};
    this.values = new Uint8Array(nl.netCount).fill(X);
    this.target = new Uint8Array(nl.netCount).fill(X);
    this.events = new Map();
    this.dirty = new Set();
    this.time = 0; this.ticks = 0; this.transitions = 0;
    this.freezeClocks = false;
    this.errors = [];
    this.trace = {};
    this.netSignals = new Map();
    nl.signals.forEach(s => {
      this.trace[s.name] = [[0, X]];
      if (s.net >= 0) { if (!this.netSignals.has(s.net)) this.netSignals.set(s.net, []); this.netSignals.get(s.net).push(s.name); }
    });
    const comps = new Map(this.circuit.components.map(c => [c.id, c]));
    nl.nodes.forEach(n => {
      if (n.kind === 'src') {
        const c = comps.get(n.comp); let v = 0;
        if (n.type === 'SWITCH') v = this.overrides[n.comp] !== undefined ? this.overrides[n.comp] : (c.props.value ? 1 : 0);
        else if (n.type === 'VCC') v = 1; else if (n.type === 'GND') v = 0; else v = 0; // clock starts LOW
        n.half = n.type === 'CLOCK' ? Math.max(1, Math.floor((+c.props.period || 10) / 2)) : 0;
        this._sched(n.out, v, 0);
      } else if (n.kind === 'dff') {
        n.prevClk = X;
        if (n.init === '0' || n.init === '1') { const q = +n.init; this._sched(n.out, q, 0); this._sched(n.out2, 1 - q, 0); }
      }
      if (n.kind !== 'src') this.dirty.add(n.idx);
    });
    return this;
  };
  Simulator.prototype._sched = function (net, v, t) {
    let a = this.events.get(t); if (!a) { a = []; this.events.set(t, a); }
    a.push({ net, v }); this.target[net] = v;
  };
  Simulator.prototype.step = function () {
    const nl = this.netlist, vals = this.values, t = this.time;
    const snap = nl.hasDff ? vals.slice() : null;
    const ev = this.events.get(t) || []; this.events.delete(t);
    if (!this.freezeClocks) {
      nl.nodes.forEach(n => {
        if (n.type === 'CLOCK' && t > 0 && t % n.half === 0) {
          const nv = vals[n.out] === 1 ? 0 : 1;
          ev.push({ net: n.out, v: nv }); this.target[n.out] = nv;
        }
      });
    }
    const old = new Map();
    ev.forEach(e => {
      if (!old.has(e.net)) old.set(e.net, vals[e.net]);
      vals[e.net] = e.v;
    });
    const changed = [];
    old.forEach((ov, net) => {
      if (vals[net] !== ov) {
        changed.push(net); this.transitions++;
        nl.fan[net].forEach(i => this.dirty.add(i));
        const names = this.netSignals.get(net);
        if (names) names.forEach(nm => { const tr = this.trace[nm]; tr.push([t, vals[net]]); if (tr.length > 20000) tr.splice(1, 5000); });
      }
    });
    // LED-only signals share the net of their driver, so they are covered above.
    const todo = Array.from(this.dirty).sort((a, b) => a - b); this.dirty.clear();
    todo.forEach(i => {
      const n = nl.nodes[i];
      if (n.kind === 'gate') {
        const out = evalOp(n.op, n.ins.map(k => k < 0 ? X : vals[k]));
        if (out !== this.target[n.out]) this._sched(n.out, out, t + n.delay);
      } else if (n.kind === 'dff') {
        const cur = vals[n.ins[1]], prev = snap[n.ins[1]];
        if (prev === 0 && cur === 1) {
          const d = n.ins[0] < 0 ? X : snap[n.ins[0]];   // D sampled from the pre-edge state
          if (d !== this.target[n.out]) this._sched(n.out, d, t + n.delay);
          const qn = inv(d); if (qn !== this.target[n.out2]) this._sched(n.out2, qn, t + n.delay);
        } else if (cur === X && prev !== X) {
          if (this.target[n.out] !== X) { this._sched(n.out, X, t + n.delay); this._sched(n.out2, X, t + n.delay); }
        }
      }
    });
    this.time = t + 1; this.ticks++;
    return changed;
  };
  Simulator.prototype.run = function (n) { for (let i = 0; i < n; i++) this.step(); };
  Simulator.prototype.pending = function () { return this.events.size > 0 || this.dirty.size > 0; };
  /* Run until the circuit is stable (clocks frozen). Reports oscillation. */
  Simulator.prototype.settle = function (max) {
    max = max || 2000;
    const prevFreeze = this.freezeClocks; this.freezeClocks = true;
    let n = 0;
    while (this.pending() && n < max) { this.step(); n++; }
    this.freezeClocks = prevFreeze;
    if (this.pending()) {
      this.errors.push({ code: 'OSCILLATION', msg: 'Circuit did not settle within ' + max + ' time units (oscillation or unstable feedback loop).' });
      return false;
    }
    return true;
  };
  Simulator.prototype.setSource = function (compId, v) {
    const n = this.netlist.nodes.find(x => x.kind === 'src' && x.comp === compId && x.type === 'SWITCH');
    if (n) this._sched(n.out, v ? 1 : 0, this.time);
  };
  Simulator.prototype.net = function (net) { return net < 0 ? X : this.values[net]; };
  Simulator.prototype.pin = function (compId, pin) { return this.net(this.netlist.pinNet(compId, pin)); };
  Simulator.prototype.led = function (compId) { return this.pin(compId, 'A'); };
  Simulator.prototype.wire = function (w) { return this.net(this.netlist.outNet.has(w.from.c + ':' + w.from.p) ? this.netlist.outNet.get(w.from.c + ':' + w.from.p) : -1); };
  Simulator.prototype.internalNet = function (compId, sub) { const n = this.netlist.internal[compId + '/' + sub]; return n === undefined ? X : this.values[n]; };

  S.compile = compile;
  S.Simulator = Simulator;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
