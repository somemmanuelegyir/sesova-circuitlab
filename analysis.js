/* SESOVA CircuitLab — Engineering analysis: truth tables, Boolean expressions,
   Quine-McCluskey simplification, Karnaugh maps, gate count, logic depth.
   All timing figures here are MODEL ESTIMATES (unit gate delays), not measurements
   from an external engineering tool. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  if (typeof require !== 'undefined' && !S.Simulator) require('./simulator.js');
  const { X, LIB, LETTERS } = S;

  function natCmp(a, b) { return a.label.localeCompare(b.label, undefined, { numeric: true }); }

  /* Evaluate the circuit for every combination of its input switches. */
  function truthTable(circ, opts) {
    opts = opts || {};
    const sw = circ.components.filter(c => c.type === 'SWITCH').sort(natCmp);
    const leds = circ.components.filter(c => c.type === 'LED').sort(natCmp);
    if (!sw.length) return { ok: false, reason: 'Add at least one input switch.' };
    if (!leds.length) return { ok: false, reason: 'Add at least one output LED.' };
    if (sw.length > (opts.maxInputs || 12)) return { ok: false, reason: 'Too many inputs for an exhaustive table (' + sw.length + ').' };
    const sim = new S.Simulator(circ);
    if (sim.netlist.hasDff || sim.netlist.hasClock)
      return { ok: false, sequential: true, reason: 'Circuit contains a clock or flip-flop: it is sequential, so a plain truth table does not describe it. Use the waveform analyzer.' };
    const rows = [], n = sw.length;
    for (let i = 0; i < (1 << n); i++) {
      const ov = {}, inputs = [];
      for (let b = 0; b < n; b++) { const v = (i >> (n - 1 - b)) & 1; ov[sw[b].id] = v; inputs.push(v); }
      sim.reset(ov); sim.settle();
      rows.push({ in: inputs, out: leds.map(l => sim.led(l.id)) });
    }
    return { ok: true, inputs: sw.map(c => c.label), outputs: leds.map(c => c.label), rows };
  }

  /* Truth table of a single library component (uses the real engine on a tiny test circuit). */
  function componentTable(type, props) {
    const d = LIB[type];
    const c = { components: [], wires: [], settings: {}, id: 'tmp' };
    const dut = S.addComponent(c, type, 100, 0, props);
    const ins = S.pinsOf(dut).filter(p => p.dir === 'in'), outs = S.pinsOf(dut).filter(p => p.dir === 'out');
    const sws = ins.map((p, i) => { const s = S.addComponent(c, 'SWITCH', 0, i * 40); S.addWire(c, { c: s.id, p: 'Y' }, { c: dut.id, p: p.name }); return s; });
    const leds = outs.map((p, i) => { const l = S.addComponent(c, 'LED', 300, i * 40); S.addWire(c, { c: dut.id, p: p.name }, { c: l.id, p: 'A' }); return l; });
    const sim = new S.Simulator(c), rows = [], n = ins.length;
    for (let i = 0; i < (1 << n); i++) {
      const ov = {}, iv = [];
      for (let b = 0; b < n; b++) { const v = (i >> (n - 1 - b)) & 1; ov[sws[b].id] = v; iv.push(v); }
      sim.reset(ov); sim.settle();
      rows.push({ in: iv, out: leds.map(l => sim.led(l.id)) });
    }
    return { inputs: ins.map(p => p.name), outputs: outs.map(p => p.name), rows };
  }

  /* Boolean expression for each LED, derived by walking the compiled netlist backwards. */
  function expressions(circ) {
    const sim = new S.Simulator(circ), nl = sim.netlist;
    const byOut = new Map(); nl.nodes.forEach(n => { byOut.set(n.out, n); if (n.out2 >= 0) byOut.set(n.out2, n); });
    const labels = new Map(circ.components.map(c => [c.id, c.label]));
    const types = new Map(circ.components.map(c => [c.id, c]));
    const memo = new Map(); let loop = false;
    const P = { atom: 4, and: 2, xor: 1.5, or: 1 };
    const wrap = (e, min) => e.p < min ? '(' + e.s + ')' : e.s;
    function ex(net, stack) {
      if (net < 0) return { s: '?', p: P.atom };
      if (memo.has(net)) return memo.get(net);
      if (stack.has(net)) { loop = true; return { s: '⟲', p: P.atom }; }
      const n = byOut.get(net); let r;
      if (!n) r = { s: '?', p: P.atom };
      else if (n.kind === 'src') r = n.type === 'VCC' ? { s: '1', p: 4 } : n.type === 'GND' ? { s: '0', p: 4 } : { s: labels.get(n.comp), p: P.atom };
      else if (n.kind === 'dff') r = { s: labels.get(n.comp) + (net === n.out ? '.Q' : '.QN'), p: P.atom };
      else {
        stack.add(net);
        const a = n.ins.map(i => ex(i, stack));
        stack.delete(net);
        const base = n.op.replace(/^N(?=AND|OR)/, '').replace('XNOR', 'XOR');
        let e;
        if (n.op === 'BUF') e = a[0];
        else if (n.op === 'NOT') e = { s: wrap(a[0], P.atom) + "'", p: P.atom };
        else if (base === 'AND') e = { s: a.map(x => wrap(x, P.and)).join(' · '), p: P.and };
        else if (base === 'OR') e = { s: a.map(x => wrap(x, P.or + 0.5)).join(' + '), p: P.or };
        else e = { s: a.map(x => wrap(x, 2)).join(' ⊕ '), p: P.xor };
        if (n.op === 'NAND' || n.op === 'NOR' || n.op === 'XNOR') e = { s: '(' + e.s + ")'", p: P.atom };
        r = e;
      }
      memo.set(net, r); return r;
    }
    const out = {};
    circ.components.filter(c => c.type === 'LED').forEach(l => { out[l.label] = ex(nl.inNet.get(l.id + ':A'), new Set()).s; });
    out.__loop = loop;
    return out;
  }

  /* Quine-McCluskey minimisation. minterms: array of ints; n variables. */
  function minimize(minterms, n, dontCares) {
    dontCares = dontCares || [];
    if (!minterms.length) return [];
    let terms = Array.from(new Set(minterms.concat(dontCares))).map(m => ({ p: m.toString(2).padStart(n, '0'), m: [m] }));
    const primes = [];
    while (terms.length) {
      const used = new Set(), next = new Map();
      for (let i = 0; i < terms.length; i++) for (let j = i + 1; j < terms.length; j++) {
        const a = terms[i].p, b = terms[j].p; let diff = -1, ok = true;
        for (let k = 0; k < n; k++) if (a[k] !== b[k]) { if (a[k] === '-' || b[k] === '-' || diff >= 0) { ok = false; break; } diff = k; }
        if (ok && diff >= 0) {
          const p = a.slice(0, diff) + '-' + a.slice(diff + 1);
          used.add(i); used.add(j);
          if (!next.has(p)) next.set(p, { p, m: Array.from(new Set(terms[i].m.concat(terms[j].m))) });
        }
      }
      terms.forEach((t, i) => { if (!used.has(i)) primes.push(t); });
      terms = Array.from(next.values());
    }
    const need = new Set(minterms), chosen = [];
    const covers = m => primes.filter(p => p.m.indexOf(m) >= 0);
    minterms.forEach(m => { const c = covers(m); if (c.length === 1 && chosen.indexOf(c[0]) < 0) chosen.push(c[0]); });
    chosen.forEach(p => p.m.forEach(m => need.delete(m)));
    while (need.size) {
      let best = null, bc = -1;
      primes.forEach(p => { const c = p.m.filter(m => need.has(m)).length; if (c > bc) { bc = c; best = p; } });
      chosen.push(best); best.m.forEach(m => need.delete(m));
    }
    return chosen.map(c => c.p);
  }
  function sopString(imps, names) {
    if (!imps.length) return '0';
    return imps.map(p => {
      const t = p.split('').map((ch, i) => ch === '1' ? names[i] : ch === '0' ? names[i] + "'" : '').join('');
      return t || '1';
    }).join(' + ');
  }
  /* Simplified sum-of-products for each output of a truth table (rows from truthTable()). */
  function simplify(tt) {
    if (!tt.ok) return null;
    const n = tt.inputs.length, res = {};
    tt.outputs.forEach((o, k) => {
      const ones = [], dcs = [];
      tt.rows.forEach((r, i) => { if (r.out[k] === 1) ones.push(i); else if (r.out[k] === X) dcs.push(i); });
      if (ones.length === tt.rows.length) res[o] = '1';
      else res[o] = sopString(minimize(ones, n, dcs), tt.inputs);
    });
    return res;
  }

  /* Karnaugh map for 2–4 variable truth tables. */
  function kmap(tt, k) {
    const n = tt.inputs.length; if (n < 2 || n > 4) return null;
    const rv = Math.floor(n / 2), cv = n - rv, gray = b => b === 1 ? ['0', '1'] : b === 2 ? ['00', '01', '11', '10'] : null;
    const rl = gray(rv), cl = gray(cv);
    const cells = rl.map(r => cl.map(c => { const idx = parseInt(r + c, 2); return tt.rows[idx].out[k]; }));
    return { rowVars: tt.inputs.slice(0, rv), colVars: tt.inputs.slice(rv), rowLabels: rl, colLabels: cl, cells };
  }

  /* Gate count, logic depth and estimated delay (estimates only). */
  function stats(circ) {
    const nl = S.compile(circ), byOut = new Map();
    nl.nodes.forEach(n => { byOut.set(n.out, n); if (n.out2 >= 0) byOut.set(n.out2, n); });
    const byOp = {}; let gates = 0;
    nl.nodes.forEach(n => { if (n.kind !== 'src') { const k = n.kind === 'dff' ? 'DFF' : n.op; byOp[k] = (byOp[k] || 0) + 1; gates++; } });
    const memo = new Map(); let loops = 0;
    function depth(net, stack) {
      if (net < 0) return { d: 0, t: 0 };
      if (memo.has(net)) return memo.get(net);
      const n = byOut.get(net);
      if (!n || n.kind !== 'gate') return { d: 0, t: 0 };       // sources and flip-flop outputs start a timing path
      if (stack.has(net)) { loops++; return { d: 0, t: 0 }; }
      stack.add(net);
      let bd = 0, bt = 0; n.ins.forEach(i => { const r = depth(i, stack); if (r.d > bd) bd = r.d; if (r.t > bt) bt = r.t; });
      stack.delete(net);
      const r = { d: bd + 1, t: bt + n.delay }; memo.set(net, r); return r;
    }
    let maxD = 0, maxT = 0;
    nl.nodes.forEach(n => { if (n.kind === 'gate') { const r = depth(n.out, new Set()); if (r.d > maxD) maxD = r.d; if (r.t > maxT) maxT = r.t; } });
    return { components: circ.components.length, wires: circ.wires.length, gates, byOp, depth: maxD, estDelay: maxT, loops, estimated: true };
  }

  /* Simple rule-based optimisation hints. */
  function suggestions(circ) {
    const out = [], byId = new Map(circ.components.map(c => [c.id, c]));
    const drv = new Map(); circ.wires.forEach(w => drv.set(w.to.c + ':' + w.to.p, w.from));
    const used = new Set(circ.wires.map(w => w.from.c));
    circ.components.forEach(c => {
      const d = LIB[c.type]; if (!d || d.kind !== 'gate') return;
      const ins = S.pinsOf(c).filter(p => p.dir === 'in').map(p => drv.get(c.id + ':' + p.name));
      if (c.type === 'NOT' && ins[0]) {
        const up = byId.get(ins[0].c); if (up && up.type === 'NOT') out.push(c.label + ' inverts the output of ' + up.label + ': the double inversion cancels and both can be replaced by a wire.');
      }
      if (ins.length > 1 && ins.every(x => x) && ins.every(x => x.c === ins[0].c && x.p === ins[0].p) && c.type !== 'XOR' && c.type !== 'XNOR')
        out.push(c.label + ' has all inputs tied to the same signal. An AND/OR of identical inputs is just a buffer; NAND/NOR of identical inputs is an inverter.');
      if (ins.length > 1 && ins.every(x => x) && ins.every(x => x.c === ins[0].c && x.p === ins[0].p) && (c.type === 'XOR' || c.type === 'XNOR'))
        out.push(c.label + ' has identical inputs: its output is constant (' + (c.type === 'XOR' ? 'LOW' : 'HIGH') + ').');
      if (ins.some(x => x && byId.get(x.c) && (byId.get(x.c).type === 'VCC' || byId.get(x.c).type === 'GND')))
        out.push(c.label + ' has a constant input; it may be simplified away.');
      if (!used.has(c.id)) out.push(c.label + ' output is unused. Remove it to reduce gate count.');
      if ((c.type === 'NOT') && ins[0]) {
        const up = byId.get(ins[0].c); if (up && (up.type === 'AND' || up.type === 'OR')) out.push(c.label + ' follows ' + up.label + ': replace the pair with a single ' + (up.type === 'AND' ? 'NAND' : 'NOR') + ' gate.');
      }
    });
    return Array.from(new Set(out.filter(Boolean)));
  }

  S.Analysis = { truthTable, componentTable, expressions, minimize, sopString, simplify, kmap, stats, suggestions };
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
