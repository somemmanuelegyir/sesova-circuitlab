/* SESOVA CircuitLab — Programmatic SVG rendering of components, wires and thumbnails.
   Nothing here is a static picture: every shape is generated from the circuit model, and
   elements carry data-net attributes so the live layer can colour them from simulator state. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  const { LIB, pinsOf, sizeOf, pivot, pinWorld } = S;

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = n => Math.round(n * 100) / 100;

  /* ----- standard (distinctive-shape) gate symbols ----- */
  function gateShape(op, w, h) {
    const bubble = op === 'NAND' || op === 'NOR' || op === 'XNOR' || op === 'NOT';
    const W = w - (bubble ? 8 : 0), base = op === 'NAND' ? 'AND' : op === 'NOR' ? 'OR' : op === 'XNOR' ? 'XOR' : op;
    let d = '', extra = '', stubs = '';
    if (base === 'AND') { const rx = Math.min(h / 2, W * 0.5); d = `M0,0 H${f(W - rx)} A${f(rx)},${f(h / 2)} 0 0 1 ${f(W - rx)},${h} H0 Z`; }
    else if (base === 'OR' || base === 'XOR') {
      d = `M0,0 Q${f(W * 0.55)},0 ${W},${h / 2} Q${f(W * 0.55)},${h} 0,${h} Q${f(W * 0.24)},${h / 2} 0,0 Z`;
      if (base === 'XOR') extra = `<path class="gate-extra" d="M-6,0 Q${f(W * 0.24 - 6)},${h / 2} -6,${h}"/>`;
    } else d = `M0,0 L${W},${h / 2} L0,${h} Z`;   // BUF / NOT
    if (bubble) extra += `<circle class="gate-bubble" cx="${W + 4}" cy="${h / 2}" r="4"/>`;
    return { d, extra, stubs };
  }

  /* ----- wire routing (orthogonal, from stubs along pin normals) ----- */
  function snap(v) { return Math.round(v / 10) * 10; }
  function route(a, b) {
    const ST = 20, s0 = { x: a.x + a.nx * ST, y: a.y + a.ny * ST }, s1 = { x: b.x + b.nx * ST, y: b.y + b.ny * ST };
    const pts = [{ x: a.x, y: a.y }, s0];
    const backwards = a.nx !== 0 && (a.nx > 0 ? s1.x < s0.x : s1.x > s0.x) && b.nx !== 0;
    if (backwards) {
      const ym = snap(Math.max(s0.y, s1.y) + 40);
      pts.push({ x: s0.x, y: ym }, { x: s1.x, y: ym }, s1);
    } else if (a.nx !== 0 && b.nx !== 0) {
      const mx = snap((s0.x + s1.x) / 2);
      pts.push({ x: mx, y: s0.y }, { x: mx, y: s1.y }, s1);
    } else if (a.nx !== 0) pts.push({ x: s1.x, y: s0.y }, s1);
    else if (b.nx !== 0) pts.push({ x: s0.x, y: s1.y }, s1);
    else { const my = snap((s0.y + s1.y) / 2); pts.push({ x: s0.x, y: my }, { x: s1.x, y: my }, s1); }
    pts.push({ x: b.x, y: b.y });
    const out = [];
    pts.forEach(p => { const l = out[out.length - 1]; if (!l || l.x !== p.x || l.y !== p.y) out.push(p); });
    for (let i = out.length - 2; i > 0; i--) {   // drop collinear points
      const p = out[i - 1], q = out[i], r = out[i + 1];
      if ((p.x === q.x && q.x === r.x) || (p.y === q.y && q.y === r.y)) out.splice(i, 1);
    }
    return out;
  }
  const pathD = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p.x) + ',' + f(p.y)).join(' ');

  function drawWire(circ, w, ctx) {
    const a = S.findComp(circ, w.from.c), b = S.findComp(circ, w.to.c); if (!a || !b) return '';
    const pa = pinWorld(a, w.from.p), pb = pinWorld(b, w.to.p); if (!pa || !pb) return '';
    const pts = route(pa, pb), d = pathD(pts), net = ctx.nl ? (ctx.nl.outNet.has(w.from.c + ':' + w.from.p) ? ctx.nl.outNet.get(w.from.c + ':' + w.from.p) : -1) : -1;
    const sel = ctx.sel && ctx.sel.w.has(w.id) ? ' selected' : '';
    const l = pts[pts.length - 1], p = pts[pts.length - 2], dx = Math.sign(l.x - p.x), dy = Math.sign(l.y - p.y);
    const ax = l.x - dx * 4, ay = l.y - dy * 4;
    const arrow = `<polygon class="wire-arrow" data-net="${net}" points="${f(ax)},${f(ay)} ${f(ax - dx * 7 + dy * 4)},${f(ay - dy * 7 + dx * 4)} ${f(ax - dx * 7 - dy * 4)},${f(ay - dy * 7 - dx * 4)}"/>`;
    return `<g class="wire-g${sel}" data-wire="${w.id}"><path class="wire-hit" d="${d}"/><path class="wire" data-net="${net}" d="${d}"/>${arrow}</g>`;
  }
  function junctions(circ) {
    const count = new Map();
    circ.wires.forEach(w => { const k = w.from.c + ':' + w.from.p; count.set(k, (count.get(k) || 0) + 1); });
    let out = '';
    count.forEach((n, k) => {
      if (n < 2) return; const [c, p] = k.split(':'), comp = S.findComp(circ, c); if (!comp) return;
      const pw = pinWorld(comp, p); if (!pw) return;
      out += `<circle class="junction" cx="${pw.x + pw.nx * 20}" cy="${pw.y + pw.ny * 20}" r="3.5"/>`;
    });
    return out;
  }

  /* ----- components ----- */
  function T(x, y, text, cls, rot, extra) {
    return `<text class="${cls}" x="${f(x)}" y="${f(y)}"${rot ? ` transform="rotate(${-rot} ${f(x)} ${f(y)})"` : ''}${extra || ''}>${esc(text)}</text>`;
  }

  function miniGate(op, x, y) {
    const w = op === 'NOT' ? 50 : 60, sh = gateShape(op, w, 40);
    return `<g transform="translate(${x},${y}) scale(.5)"><path class="gate-body mini" d="${sh.d}"/>${sh.extra}</g>`;
  }
  function miniIn(tn, i) { const one = tn.ins.length === 1; return { x: tn.x, y: tn.y + (one ? 10 : 5 + 10 * i) }; }
  function miniOut(tn) { return { x: tn.x + (tn.op === 'NOT' ? 25 : 30), y: tn.y + 10 }; }
  const hvh = (a, b) => { const mx = f((a.x + b.x) / 2); return `M${f(a.x)},${f(a.y)} L${mx},${f(a.y)} L${mx},${f(b.y)} L${f(b.x)},${f(b.y)}`; };

  function drawComp(c, ctx) {
    const d = LIB[c.type], s = sizeOf(c), pv = pivot(c), rot = c.rot || 0, nl = ctx.nl;
    const pins = pinsOf(c), outPin = pins.find(p => p.dir === 'out');
    const netOf = p => nl ? nl.pinNet(c.id, p) : -1;
    const outNet = outPin ? netOf(outPin.name) : -1;
    const sel = ctx.sel && ctx.sel.c.has(c.id);
    let body = '';
    const gateMode = ctx.mode === 'gate';

    if (d.kind === 'gate' && gateMode) {
      const sh = gateShape(d.op, s.w, s.h);
      body += pins.filter(p => p.dir === 'in').map(p => `<line class="stub" x1="0" y1="${p.y}" x2="9" y2="${p.y}"/>`).join('');
      body += `<line class="stub" x1="${s.w - 8}" y1="${s.h / 2}" x2="${s.w}" y2="${s.h / 2}"/>`;
      body += `<path class="gate-body" data-net="${outNet}" d="${sh.d}"/>${sh.extra}`;
      const mid = d.op === 'BUF' ? '' : '';
      body += mid;
    } else if (d.kind === 'gate') {
      body += `<rect class="blk" data-net="${outNet}" x="0" y="0" width="${s.w}" height="${s.h}" rx="4"/>`;
      body += T(s.w / 2, s.h / 2 + 4, d.op === 'BUF' ? 'BUF' : d.op, 'blk-title', rot);
      pins.forEach(p => { body += T(p.side === 'l' ? p.x + 6 : p.x - 6, p.y + 3, p.name, 'pin-name', rot, ` text-anchor="${p.side === 'l' ? 'start' : 'end'}"`); });
    } else if (d.kind === 'source') {
      body += `<rect class="blk src" data-net="${outNet}" x="0" y="0" width="${s.w}" height="${s.h}" rx="5"/>`;
      if (c.type === 'SWITCH') {
        const on = c.props.value ? 1 : 0;
        body += `<rect class="sw-track ${on ? 'on' : ''}" x="9" y="13" width="28" height="14" rx="7"/><circle class="sw-knob" cx="${on ? 30 : 16}" cy="20" r="5.5"/>`;
        body += `<line class="stub" x1="${s.w - 8}" y1="20" x2="${s.w}" y2="20"/>` + `<text class="val" data-netlabel="${outNet}" x="${s.w - 7}" y="24" ${rot ? `transform="rotate(${-rot} ${s.w - 7} 24)"` : ''}>${on}</text>`;
      } else if (c.type === 'CLOCK') {
        body += `<polyline class="clk-icon" points="7,28 7,12 15,12 15,28 23,28 23,12 31,12 31,28 36,28" fill="none"/>`;
        body += `<text class="val" data-netlabel="${outNet}" x="${s.w - 7}" y="24" ${rot ? `transform="rotate(${-rot} ${s.w - 7} 24)"` : ''}>·</text>`;
      } else {
        body += T(s.w / 2 - 4, 25, c.type === 'VCC' ? '1' : '0', 'blk-title big', rot);
      }
    } else if (d.kind === 'sink') {
      const inN = netOf('A');
      body += `<line class="stub" x1="0" y1="20" x2="9" y2="20"/><circle class="led" data-net="${inN}" cx="22" cy="20" r="12"/><circle class="led-shine" cx="18" cy="16" r="3.5"/>`;
      body += `<text class="val led-val" data-netlabel="${inN}" x="22" y="24" text-anchor="middle" ${rot ? `transform="rotate(${-rot} 22 24)"` : ''}>X</text>`;
    } else if (d.kind === 'dff') {
      body += `<rect class="blk" data-net="${outNet}" x="0" y="0" width="${s.w}" height="${s.h}" rx="4"/><path class="clk-tri" d="M0,24 L8,30 L0,36"/>`;
      body += T(s.w / 2, s.h / 2 + 4, 'DFF', 'blk-title', rot);
      pins.forEach(p => { body += T(p.side === 'l' ? p.x + 11 : p.x - 6, p.y + 3, p.name, 'pin-name', rot, ` text-anchor="${p.side === 'l' ? 'start' : 'end'}"`); });
    } else if (d.kind === 'composite') {
      const tpl = d.template;
      body += `<rect class="blk comp ${gateMode ? 'expanded' : ''}" x="0" y="0" width="${s.w}" height="${s.h}" rx="6"/>`;
      if (!gateMode) {
        body += T(s.w / 2, s.h / 2 + 4, d.name, 'blk-title', rot);
        pins.forEach(p => { body += T(p.side === 'l' ? p.x + 6 : p.x - 6, p.y + 3, p.name, 'pin-name', rot, ` text-anchor="${p.side === 'l' ? 'start' : 'end'}"`); });
        body += `<rect class="blk-fill" data-net="${outNet}" x="0" y="0" width="${s.w}" height="${s.h}" rx="6" fill="none"/>`;
      } else {
        const pinPos = {}; pins.forEach(p => { pinPos[p.name] = { x: p.x, y: p.y }; });
        let wires = '', shapes = '';
        tpl.nodes.forEach(tn => {
          const net = nl ? nl.internal[c.id + '/' + tn.id] : -1;
          tn.ins.forEach((r, i) => {
            const to = miniIn(tn, i), srcNode = tpl.nodes.find(x => x.id === r);
            const from = srcNode ? miniOut(srcNode) : pinPos[r];
            const sn = srcNode ? (nl ? nl.internal[c.id + '/' + r] : -1) : netOf(r);
            wires += `<path class="mwire wire" data-net="${sn}" d="${hvh(from, to)}"/>`;
          });
          shapes += miniGate(tn.op, tn.x, tn.y).replace('class="gate-body mini"', `class="gate-body mini" data-net="${net}"`);
        });
        Object.keys(tpl.outs).forEach(pn => {
          const node = tpl.nodes.find(x => x.id === tpl.outs[pn]);
          wires += `<path class="mwire wire" data-net="${nl ? nl.internal[c.id + '/' + node.id] : -1}" d="${hvh(miniOut(node), pinPos[pn])}"/>`;
        });
        body += wires + shapes;
        pins.forEach(p => { body += T(p.side === 'l' ? p.x + 3 : p.x - 3, p.y - 4, p.name, 'pin-name tiny', rot, ` text-anchor="${p.side === 'l' ? 'start' : 'end'}"`); });
        body += T(s.w / 2, s.h + 12, d.name + ' (gate level)', 'pin-name tiny', rot, ' text-anchor="middle"');
      }
    }

    let pinSvg = '';
    pins.forEach(p => {
      const n = netOf(p.name);
      const showV = ctx.showPinVals && (sel || ctx.hover === c.id);
      pinSvg += `<g class="pin-g ${p.dir}" data-pin="${c.id}:${p.name}"><circle class="pin-hit" cx="${p.x}" cy="${p.y}" r="11"/><circle class="pin ${p.dir}" data-net="${n}" cx="${p.x}" cy="${p.y}" r="3.6"/>`;
      if (showV) {
        const ox = p.side === 'l' ? -9 : 9;
        pinSvg += `<text class="pin-val" data-netlabel="${n}" x="${p.x + ox}" y="${p.y - 6}" text-anchor="${p.side === 'l' ? 'end' : 'start'}"${rot ? ` transform="rotate(${-rot} ${p.x + ox} ${p.y - 6})"` : ''}>?</text>`;
      }
      pinSvg += `<title>${esc(c.label + '.' + p.name + (p.dir === 'out' ? ' (output)' : ' (input)'))}</title></g>`;
    });
    const label = T(s.w / 2, -7, c.label, 'comp-label', rot, ' text-anchor="middle"');
    return `<g class="comp ${d.kind}${sel ? ' selected' : ''}" data-comp="${c.id}" transform="translate(${c.x},${c.y}) rotate(${rot} ${pv.x} ${pv.y})"><rect class="hit" x="-2" y="-2" width="${s.w + 4}" height="${s.h + 4}"/>${body}${label}${pinSvg}</g>`;
  }

  function drawSelection(circ, sel) {
    let o = '';
    sel.c.forEach(id => { const c = S.findComp(circ, id); if (!c) return; const b = S.bbox(c); o += `<rect class="sel-box" x="${b.x - 6}" y="${b.y - 6}" width="${b.w + 12}" height="${b.h + 12}" rx="5"/>`; });
    return o;
  }

  /* Small static schematic preview for project cards. */
  function thumbnail(circ, W, H) {
    if (!circ.components.length) return `<svg viewBox="0 0 ${W} ${H}" class="thumb"><text x="${W / 2}" y="${H / 2 + 4}" text-anchor="middle" class="thumb-empty">Empty circuit</text></svg>`;
    const boxes = circ.components.map(c => S.bbox(c));
    const x0 = Math.min(...boxes.map(b => b.x)) - 20, y0 = Math.min(...boxes.map(b => b.y)) - 20;
    const x1 = Math.max(...boxes.map(b => b.x + b.w)) + 20, y1 = Math.max(...boxes.map(b => b.y + b.h)) + 20;
    const k = Math.min(W / (x1 - x0), H / (y1 - y0));
    const ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
    let o = `<svg viewBox="0 0 ${W} ${H}" class="thumb"><g transform="translate(${f(ox)},${f(oy)}) scale(${f(k)}) translate(${-x0},${-y0})">`;
    circ.wires.forEach(w => {
      const a = S.findComp(circ, w.from.c), b = S.findComp(circ, w.to.c); if (!a || !b) return;
      const pa = pinWorld(a, w.from.p), pb = pinWorld(b, w.to.p); if (pa && pb) o += `<path d="${pathD(route(pa, pb))}" class="t-wire"/>`;
    });
    circ.components.forEach(c => { const b = S.bbox(c); o += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" class="t-comp t-${LIB[c.type].kind}"/>`; });
    return o + '</g></svg>';
  }

  /* Colour every [data-net] element in a container from simulator values (used by non-designer views). */
  function applyLive(el, sim, powered) {
    el.classList.toggle('unpowered', !powered);
    el.querySelectorAll('[data-net]').forEach(n => {
      const k = +n.getAttribute('data-net'), v = k < 0 ? 2 : sim.values[k];
      n.classList.remove('v0', 'v1', 'vx'); n.classList.add(v === 1 ? 'v1' : v === 0 ? 'v0' : 'vx');
    });
    el.querySelectorAll('[data-netlabel]').forEach(n => { const k = +n.getAttribute('data-netlabel'), v = k < 0 ? 2 : sim.values[k]; n.textContent = !powered ? '–' : v === 2 ? 'X' : v; });
  }

  S.Sym = { applyLive, esc, gateShape, route, pathD, drawWire, junctions, drawComp, drawSelection, thumbnail, snap };
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
