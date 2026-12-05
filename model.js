/* SESOVA CircuitLab — Circuit data model, component library, validation, project format.
   Developed by Som Emmanuel Egyir. A Sesovatech Engineering Product.
   No DOM access in this file: it runs in the browser and in Node (tests). */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});

  const X = 2; // undefined / uninitialised logic level (0 = LOW, 1 = HIGH)
  const FORMAT = 'sesova-circuitlab';
  const VERSION = '1.0';
  const LETTERS = 'ABCDEFGH';

  let _n = 0;
  function uid(prefix) {
    _n++;
    return prefix + '_' + Date.now().toString(36).slice(-4) + _n.toString(36) + Math.random().toString(36).slice(2, 5);
  }

  /* ---------- 3-valued gate logic ---------- */
  function inv(v) { return v === X ? X : 1 - v; }
  function evalOp(op, v) {
    switch (op) {
      case 'BUF': return v[0] === undefined ? X : v[0];
      case 'NOT': return v[0] === undefined ? X : inv(v[0]);
      case 'AND': case 'NAND': {
        let r = 1;
        if (v.indexOf(0) >= 0) r = 0; else if (v.indexOf(X) >= 0 || v.length === 0) r = X;
        return op === 'NAND' ? inv(r) : r;
      }
      case 'OR': case 'NOR': {
        let r = 0;
        if (v.indexOf(1) >= 0) r = 1; else if (v.indexOf(X) >= 0 || v.length === 0) r = X;
        return op === 'NOR' ? inv(r) : r;
      }
      case 'XOR': case 'XNOR': {
        let r = 0;
        for (let i = 0; i < v.length; i++) { if (v[i] === X) { r = X; break; } r ^= v[i]; }
        return op === 'XNOR' ? inv(r) : r;
      }
    }
    throw new Error('Unknown op ' + op);
  }

  /* ---------- Component library ---------- */
  const LIB = {};
  function nIn(c) {
    const d = LIB[c.type];
    if (d.fixedIn) return d.fixedIn;
    const n = (c.props && c.props.inputs) | 0;
    return Math.min(8, Math.max(2, n || 2));
  }

  function gateDef(type, op, name) {
    const single = op === 'NOT' || op === 'BUF';
    LIB[type] = {
      type, name, cat: 'Logic Gates', kind: 'gate', op, fixedIn: single ? 1 : 0,
      defaults: single ? {} : { inputs: 2 }, delay: 1, prefix: type,
      size(c) { if (single) return { w: 50, h: 40 }; return { w: 60, h: Math.max(40, nIn(c) * 20) }; },
      pins(c) {
        const s = this.size(c), ps = [];
        if (single) ps.push({ name: 'A', dir: 'in', x: 0, y: 20, side: 'l' });
        else for (let i = 0; i < nIn(c); i++) ps.push({ name: LETTERS[i], dir: 'in', x: 0, y: 10 + 20 * i, side: 'l' });
        ps.push({ name: 'Y', dir: 'out', x: s.w, y: s.h / 2, side: 'r' });
        return ps;
      }
    };
  }
  gateDef('AND', 'AND', 'AND'); gateDef('OR', 'OR', 'OR'); gateDef('NOT', 'NOT', 'NOT');
  gateDef('NAND', 'NAND', 'NAND'); gateDef('NOR', 'NOR', 'NOR'); gateDef('XOR', 'XOR', 'XOR');
  gateDef('XNOR', 'XNOR', 'XNOR'); gateDef('BUF', 'BUF', 'Buffer');
  LIB.BUF.prefix = 'BUF';

  function srcDef(type, name, prefix, w, defaults) {
    LIB[type] = {
      type, name, cat: 'Input / Output', kind: 'source', prefix, defaults, delay: 0,
      size() { return { w, h: 40 }; },
      pins() { return [{ name: 'Y', dir: 'out', x: w, y: 20, side: 'r' }]; }
    };
  }
  srcDef('SWITCH', 'Input Switch', 'SW', 50, { value: 0 });
  srcDef('CLOCK', 'Clock Generator', 'CLK', 50, { period: 10 });
  srcDef('VCC', 'Power (HIGH)', 'VCC', 40, {});
  srcDef('GND', 'Ground (LOW)', 'GND', 40, {});
  LIB.LED = {
    type: 'LED', name: 'Output LED', cat: 'Input / Output', kind: 'sink', prefix: 'LED', defaults: {},
    size() { return { w: 40, h: 40 }; },
    pins() { return [{ name: 'A', dir: 'in', x: 0, y: 20, side: 'l' }]; }
  };

  /* Composite blocks: each has an internal gate-level template. The simulator compiles
     the template into primitive gates, and the gate-level view draws the same template,
     so the block and its implementation can never disagree. Mini-gate positions (x,y) are
     for drawing only (a mini gate is 30x20, a NOT 25x20). */
  const TEMPLATES = {
    HALF_ADDER: {
      nodes: [
        { id: 'x1', op: 'XOR', ins: ['A', 'B'], x: 35, y: 6 },
        { id: 'a1', op: 'AND', ins: ['A', 'B'], x: 35, y: 34 }
      ], outs: { SUM: 'x1', COUT: 'a1' }
    },
    FULL_ADDER: {
      nodes: [
        { id: 'x1', op: 'XOR', ins: ['A', 'B'], x: 20, y: 8 },
        { id: 'x2', op: 'XOR', ins: ['x1', 'CIN'], x: 70, y: 8 },
        { id: 'a1', op: 'AND', ins: ['A', 'B'], x: 20, y: 46 },
        { id: 'a2', op: 'AND', ins: ['x1', 'CIN'], x: 70, y: 46 },
        { id: 'o1', op: 'OR', ins: ['a1', 'a2'], x: 105, y: 50 }
      ], outs: { SUM: 'x2', COUT: 'o1' }
    },
    MUX2: {
      nodes: [
        { id: 'n1', op: 'NOT', ins: ['S'], x: 6, y: 40 },
        { id: 'a1', op: 'AND', ins: ['D0', 'n1'], x: 35, y: 6 },
        { id: 'a2', op: 'AND', ins: ['D1', 'S'], x: 35, y: 34 },
        { id: 'o1', op: 'OR', ins: ['a1', 'a2'], x: 70, y: 20 }
      ], outs: { Y: 'o1' }
    }
  };

  function compositeDef(type, name, prefix, cat, w, h, inPins, outPins) {
    LIB[type] = {
      type, name, cat, kind: 'composite', prefix, defaults: {}, template: TEMPLATES[type], delay: 1,
      size() { return { w, h }; },
      pins() {
        return inPins.map(p => ({ name: p[0], dir: 'in', x: 0, y: p[1], side: 'l' }))
          .concat(outPins.map(p => ({ name: p[0], dir: 'out', x: w, y: p[1], side: 'r' })));
      }
    };
  }
  compositeDef('HALF_ADDER', 'Half Adder', 'HA', 'Arithmetic', 100, 60, [['A', 20], ['B', 40]], [['SUM', 20], ['COUT', 40]]);
  compositeDef('FULL_ADDER', 'Full Adder', 'FA', 'Arithmetic', 140, 80, [['A', 20], ['B', 40], ['CIN', 60]], [['SUM', 20], ['COUT', 60]]);
  compositeDef('MUX2', '2:1 Multiplexer', 'MUX', 'Data Path', 100, 60, [['D0', 10], ['D1', 30], ['S', 50]], [['Y', 30]]);

  LIB.DFF = {
    type: 'DFF', name: 'D Flip-Flop', cat: 'Sequential', kind: 'dff', prefix: 'FF', defaults: { init: '0' }, delay: 1,
    size() { return { w: 60, h: 40 }; },
    pins() {
      return [
        { name: 'D', dir: 'in', x: 0, y: 10, side: 'l' }, { name: 'CLK', dir: 'in', x: 0, y: 30, side: 'l' },
        { name: 'Q', dir: 'out', x: 60, y: 10, side: 'r' }, { name: 'QN', dir: 'out', x: 60, y: 30, side: 'r' }
      ];
    }
  };

  const GATE_INFO = {
    AND: { sym: '·', desc: 'The output is HIGH only when every input is HIGH. If any input is LOW the output is LOW.' },
    OR: { sym: '+', desc: 'The output is HIGH when at least one input is HIGH. It is LOW only when all inputs are LOW.' },
    NOT: { sym: "'", desc: 'The inverter. The output is the opposite level of the input. It is the building block of every other inverting gate.' },
    NAND: { sym: '·', desc: 'An AND followed by an inversion. The output is LOW only when every input is HIGH. NAND is a universal gate: any logic function can be built from NAND gates alone.' },
    NOR: { sym: '+', desc: 'An OR followed by an inversion. The output is HIGH only when every input is LOW. NOR is also a universal gate.' },
    XOR: { sym: '⊕', desc: 'Exclusive OR. The output is HIGH when an odd number of inputs are HIGH. With two inputs: HIGH when the inputs differ. It forms the SUM bit of an adder.' },
    XNOR: { sym: '⊕', desc: 'Exclusive NOR. The output is HIGH when an even number of inputs are HIGH. With two inputs it is an equality detector.' },
    BUF: { sym: '', desc: 'The buffer passes its input to the output unchanged. It restores signal strength and adds one gate delay.' }
  };

  /* ---------- Geometry helpers ---------- */
  function sizeOf(c) { return LIB[c.type].size(c); }
  function pinsOf(c) { return LIB[c.type].pins(c); }
  function pivot(c) { const s = sizeOf(c); return { x: Math.ceil(s.w / 2 / 10) * 10, y: Math.ceil(s.h / 2 / 10) * 10 }; }
  function rotPt(px, py, rot, pv) {
    const dx = px - pv.x, dy = py - pv.y;
    switch (((rot % 360) + 360) % 360) {
      case 90: return { x: pv.x - dy, y: pv.y + dx };
      case 180: return { x: pv.x - dx, y: pv.y - dy };
      case 270: return { x: pv.x + dy, y: pv.y - dx };
      default: return { x: px, y: py };
    }
  }
  function pinWorld(c, name) {
    const p = pinsOf(c).find(q => q.name === name);
    if (!p) return null;
    const r = rotPt(p.x, p.y, c.rot || 0, pivot(c));
    const n = rotPt(p.side === 'r' ? 1 : -1, 0, c.rot || 0, { x: 0, y: 0 });
    return { x: c.x + r.x, y: c.y + r.y, nx: n.x, ny: n.y, dir: p.dir, name: p.name };
  }
  function bbox(c) {
    const s = sizeOf(c), pv = pivot(c);
    const pts = [[0, 0], [s.w, 0], [0, s.h], [s.w, s.h]].map(q => rotPt(q[0], q[1], c.rot || 0, pv));
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    return { x: c.x + Math.min(...xs), y: c.y + Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  /* ---------- Circuit operations ---------- */
  function newCircuit() {
    return { id: uid('ckt'), components: [], wires: [], settings: { grid: 10, delayUnit: 't.u.' } };
  }
  function findComp(circ, id) { return circ.components.find(c => c.id === id); }
  function nextLabel(circ, type) {
    const prefix = LIB[type].prefix;
    let max = 0;
    circ.components.forEach(c => {
      if (LIB[c.type] && LIB[c.type].prefix === prefix && typeof c.label === 'string') {
        const m = c.label.match(/^([A-Za-z_]+?)(\d+)$/);
        if (m && m[1] === prefix) max = Math.max(max, +m[2]);
      }
    });
    return prefix + (max + 1);
  }
  function addComponent(circ, type, x, y, props) {
    if (!LIB[type]) throw new Error('Unknown component type: ' + type);
    const c = {
      id: uid('c'), type, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, rot: 0,
      label: nextLabel(circ, type), props: Object.assign({}, LIB[type].defaults, props || {})
    };
    circ.components.push(c);
    return c;
  }
  function removeWires(circ, pred) { circ.wires = circ.wires.filter(w => !pred(w)); }
  function removeComponents(circ, ids) {
    const set = new Set(ids);
    circ.components = circ.components.filter(c => !set.has(c.id));
    removeWires(circ, w => set.has(w.from.c) || set.has(w.to.c));
  }
  /* After a property change (e.g. gate input count) drop wires on pins that no longer exist. */
  function pruneWires(circ) {
    const before = circ.wires.length;
    circ.wires = circ.wires.filter(w => {
      const a = findComp(circ, w.from.c), b = findComp(circ, w.to.c);
      return a && b && pinsOf(a).some(p => p.name === w.from.p && p.dir === 'out') && pinsOf(b).some(p => p.name === w.to.p && p.dir === 'in');
    });
    return before - circ.wires.length;
  }
  /* Connect two pins. Direction is normalised (output -> input). */
  function addWire(circ, a, b) {
    const ca = findComp(circ, a.c), cb = findComp(circ, b.c);
    if (!ca || !cb) return { ok: false, error: 'Pin belongs to a component that does not exist.' };
    const pa = pinsOf(ca).find(p => p.name === a.p), pb = pinsOf(cb).find(p => p.name === b.p);
    if (!pa || !pb) return { ok: false, error: 'Pin does not exist.' };
    if (pa.dir === pb.dir) return { ok: false, error: pa.dir === 'out' ? 'Cannot connect two outputs together (driver conflict).' : 'Cannot connect two inputs together.' };
    const from = pa.dir === 'out' ? { c: a.c, p: a.p } : { c: b.c, p: b.p };
    const to = pa.dir === 'out' ? { c: b.c, p: b.p } : { c: a.c, p: a.p };
    if (circ.wires.some(w => w.to.c === to.c && w.to.p === to.p))
      return { ok: false, error: 'That input is already driven. Delete the existing wire first.' };
    const wire = { id: uid('w'), from, to };
    circ.wires.push(wire);
    return { ok: true, wire };
  }

  /* ---------- Validation ---------- */
  function validate(circ) {
    const issues = [];
    const add = (severity, code, msg, extra) => issues.push(Object.assign({ severity, code, msg }, extra || {}));
    const ids = new Set();
    circ.components.forEach(c => {
      if (!LIB[c.type]) add('error', 'UNKNOWN_TYPE', 'Unknown component type "' + c.type + '".', { comp: c.id });
      if (ids.has(c.id)) add('error', 'DUPLICATE_ID', 'Duplicate component id ' + c.id + '.', { comp: c.id });
      ids.add(c.id);
    });
    const driven = new Map();      // "comp:pin" -> wire count
    const outUse = new Map();      // "comp:pin" -> wire count
    const adj = new Map();         // comp -> comps (for loop detection)
    circ.wires.forEach(w => {
      const a = findComp(circ, w.from.c), b = findComp(circ, w.to.c);
      if (!a || !b) { add('error', 'DANGLING_WIRE', 'Wire is not connected to a component at one end (disconnected wire).', { wire: w.id }); return; }
      const pa = LIB[a.type] && pinsOf(a).find(p => p.name === w.from.p);
      const pb = LIB[b.type] && pinsOf(b).find(p => p.name === w.to.p);
      if (!pa || !pb) { add('error', 'INVALID_PIN', 'Wire references a pin that does not exist (' + w.from.p + ' -> ' + w.to.p + ').', { wire: w.id }); return; }
      if (pa.dir !== 'out' || pb.dir !== 'in') { add('error', 'INVALID_DIRECTION', 'Wire must run from an output pin to an input pin.', { wire: w.id }); return; }
      const k = w.to.c + ':' + w.to.p;
      driven.set(k, (driven.get(k) || 0) + 1);
      const ko = w.from.c + ':' + w.from.p;
      outUse.set(ko, (outUse.get(ko) || 0) + 1);
      if (!adj.has(w.from.c)) adj.set(w.from.c, []);
      adj.get(w.from.c).push(w.to.c);
    });
    driven.forEach((n, k) => {
      if (n > 1) { const [c, p] = k.split(':'); add('error', 'MULTIPLE_DRIVERS', 'Input ' + p + ' is driven by ' + n + ' wires (logic conflict).', { comp: c }); }
    });
    circ.components.forEach(c => {
      const d = LIB[c.type]; if (!d) return;
      pinsOf(c).forEach(p => {
        if (p.dir === 'in' && !driven.get(c.id + ':' + p.name))
          add('warning', 'UNCONNECTED_INPUT', c.label + ': input ' + p.name + ' is not connected (reads as undefined X).', { comp: c.id });
      });
      if (d.kind !== 'sink') {
        const anyOut = pinsOf(c).filter(p => p.dir === 'out').some(p => outUse.get(c.id + ':' + p.name));
        if (!anyOut) add('info', 'UNUSED_OUTPUT', c.label + ': output is not connected to anything.', { comp: c.id });
      }
    });
    // combinational feedback loops (cycles through components), via Tarjan SCC
    let index = 0; const st = [], on = new Set(), idx = new Map(), low = new Map(), loops = [];
    function strong(v) {
      idx.set(v, index); low.set(v, index); index++; st.push(v); on.add(v);
      (adj.get(v) || []).forEach(w => {
        if (!idx.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); }
        else if (on.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
      });
      if (low.get(v) === idx.get(v)) {
        const comp = []; let w;
        do { w = st.pop(); on.delete(w); comp.push(w); } while (w !== v);
        if (comp.length > 1 || (adj.get(v) || []).includes(v)) loops.push(comp);
      }
    }
    circ.components.forEach(c => { if (!idx.has(c.id)) strong(c.id); });
    loops.forEach(l => {
      const labels = l.map(id => (findComp(circ, id) || {}).label).filter(Boolean).join(', ');
      add('info', 'FEEDBACK_LOOP', 'Feedback loop through: ' + labels + '. Valid for latches; oscillates if the loop has odd inversion.', { comp: l[0] });
    });
    if (circ.components.length && !circ.components.some(c => LIB[c.type] && LIB[c.type].kind === 'sink'))
      add('info', 'NO_OUTPUT', 'No output indicator in the circuit. Add an LED to observe a signal.');
    return issues;
  }

  /* ---------- Truth table / expression for a single library component ---------- */
  function gateExpression(type, n) {
    const names = LETTERS.slice(0, n).split('');
    const sym = { AND: ' · ', OR: ' + ', NAND: ' · ', NOR: ' + ', XOR: ' ⊕ ', XNOR: ' ⊕ ' }[type];
    if (type === 'NOT') return "Y = A'";
    if (type === 'BUF') return 'Y = A';
    const body = names.join(sym);
    return (type === 'NAND' || type === 'NOR' || type === 'XNOR') ? 'Y = (' + body + ")'" : 'Y = ' + body;
  }

  /* ---------- Project file format ---------- */
  function newProject(name) {
    const now = new Date().toISOString();
    return {
      format: FORMAT, version: VERSION,
      project: { id: uid('prj'), name: name || 'Untitled Circuit', description: '', folder: '', category: 'Digital Logic', created: now, modified: now },
      circuit: newCircuit(), versions: []
    };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function serialize(proj) {
    return JSON.stringify(Object.assign({}, proj, { format: FORMAT, version: VERSION }), null, 2);
  }
  /* Strict structural check. Returns {ok, project, errors, warnings}. */
  function deserialize(text) {
    const errors = [], warnings = [];
    let o;
    try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return { ok: false, errors: ['File is not valid JSON.'], warnings }; }
    if (!o || o.format !== FORMAT) return { ok: false, errors: ['Not a SESOVA CircuitLab project (missing format "' + FORMAT + '").'], warnings };
    if (parseFloat(o.version) > parseFloat(VERSION)) warnings.push('File was created by a newer version (' + o.version + '). Some data may be ignored.');
    const meta = Object.assign({ name: 'Imported Circuit', description: '', folder: '', category: 'Digital Logic' }, o.project || {});
    if (!meta.id) meta.id = uid('prj');
    meta.created = meta.created || new Date().toISOString(); meta.modified = meta.modified || meta.created;
    const src = o.circuit;
    if (!src || !Array.isArray(src.components) || !Array.isArray(src.wires)) return { ok: false, errors: ['Circuit data is missing components or wires.'], warnings };
    const circ = { id: src.id || uid('ckt'), components: [], wires: [], settings: Object.assign({ grid: 10, delayUnit: 't.u.' }, src.settings || {}) };
    const seen = new Set();
    src.components.forEach((c, i) => {
      if (!c || !LIB[c.type]) { errors.push('Component #' + (i + 1) + ' has unknown type "' + (c && c.type) + '".'); return; }
      if (!c.id || seen.has(c.id)) { errors.push('Component #' + (i + 1) + ' has a missing or duplicate id.'); return; }
      if (typeof c.x !== 'number' || typeof c.y !== 'number') { errors.push('Component ' + c.id + ' has an invalid position.'); return; }
      seen.add(c.id);
      circ.components.push({ id: c.id, type: c.type, x: c.x, y: c.y, rot: [0, 90, 180, 270].includes(c.rot) ? c.rot : 0, label: String(c.label || c.id), props: Object.assign({}, LIB[c.type].defaults, c.props || {}) });
    });
    if (errors.length) return { ok: false, errors, warnings };
    src.wires.forEach((w, i) => {
      const a = w && w.from && findComp(circ, w.from.c), b = w && w.to && findComp(circ, w.to.c);
      if (!a || !b) { warnings.push('Wire #' + (i + 1) + ' references a missing component and was dropped.'); return; }
      if (!pinsOf(a).some(p => p.name === w.from.p && p.dir === 'out') || !pinsOf(b).some(p => p.name === w.to.p && p.dir === 'in')) {
        warnings.push('Wire #' + (i + 1) + ' connects invalid pins and was dropped.'); return;
      }
      circ.wires.push({ id: w.id || uid('w'), from: { c: w.from.c, p: w.from.p }, to: { c: w.to.c, p: w.to.p } });
    });
    const versions = Array.isArray(o.versions) ? o.versions.filter(v => v && v.circuit) : [];
    return { ok: true, errors, warnings, project: { format: FORMAT, version: VERSION, project: meta, circuit: circ, versions } };
  }

  Object.assign(S, {
    X, FORMAT, VERSION, LIB, TEMPLATES, GATE_INFO, LETTERS, uid, evalOp, inv, nIn,
    sizeOf, pinsOf, pivot, rotPt, pinWorld, bbox, newCircuit, findComp, addComponent, removeComponents, removeWires,
    pruneWires, addWire, validate, gateExpression, newProject, serialize, deserialize, clone
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
