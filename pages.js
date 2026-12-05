/* SESOVA CircuitLab — laboratory pages: Logic Laboratory, Engineering Analysis, Waveform Analyzer,
   Engineering Academy and the honest roadmap pages for modules that are not built yet. */
(function () {
  'use strict';
  const S = window.SESOVA, UI = S.UI, { $, $$, esc, icon, toast } = UI;
  const P = (S.Pages = {});

  /* ================= Logic Laboratory ================= */
  const lab = { type: 'AND', n: 2, mode: 'gate', vals: [0, 0] };
  P.logic = function (host, App) {
    const gates = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR', 'BUF'], d = S.LIB[lab.type], single = !!d.fixedIn, n = single ? 1 : lab.n;
    while (lab.vals.length < n) lab.vals.push(0); lab.vals.length = n;
    // A real circuit, evaluated by the real engine.
    const c = S.newCircuit(), g = S.addComponent(c, lab.type, 170, Math.max(0, (n * 50 - Math.max(40, d.fixedIn ? 40 : n * 20)) / 2), single ? {} : { inputs: n });
    const sws = [], gp = S.pinsOf(g).filter(p => p.dir === 'in');
    gp.forEach((p, i) => { const s = S.addComponent(c, 'SWITCH', 20, i * 50, { value: lab.vals[i] }); sws.push(s); S.addWire(c, { c: s.id, p: 'Y' }, { c: g.id, p: p.name }); });
    const led = S.addComponent(c, 'LED', 330, g.y + S.sizeOf(g).h / 2 - 20); S.addWire(c, { c: g.id, p: 'Y' }, { c: led.id, p: 'A' });
    sws.forEach((s, i) => s.label = 'IN' + (i + 1)); led.label = 'OUT'; g.label = lab.type;
    const sim = new S.Simulator(c); sim.reset(); sim.settle();
    const out = sim.led(led.id), tt = S.Analysis.componentTable(lab.type, single ? {} : { inputs: n });
    const ctx = { mode: lab.mode, nl: sim.netlist, sel: null, showPinVals: false };
    const H = Math.max(n * 50, 60) + 50;
    host.innerHTML = `<div class="page-h"><div><h1>Logic Laboratory</h1><p>Every gate here is the same component you place in the Circuit Designer. Click the input switches and watch the output, truth table and Boolean expression follow the simulation.</p></div></div>
      <div class="chips" style="margin-bottom:14px" id="lab-gates">${gates.map(t => `<span class="cat ${t === lab.type ? 'on' : ''}" data-g="${t}">${S.LIB[t].name}</span>`).join('')}</div>
      <div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div class="card"><div class="row" style="justify-content:space-between;margin-bottom:8px"><div class="seg" id="lab-mode"><button data-m="block" class="${lab.mode === 'block' ? 'on' : ''}">Block</button><button data-m="gate" class="${lab.mode === 'gate' ? 'on' : ''}">Gate symbol</button></div>
          ${single ? '' : `<label class="row small dim">Inputs <select id="lab-n" style="width:auto">${[2, 3, 4, 5, 6].map(k => `<option ${k === n ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`}</div>
          <svg id="lab-svg" class="canvas" viewBox="-20 -30 440 ${H}" style="height:${Math.min(360, H * 1.1)}px;border-radius:6px;border:1px solid var(--line);cursor:default">${c.wires.map(w => S.Sym.drawWire(c, w, ctx)).join('')}${c.components.map(k => S.Sym.drawComp(k, ctx)).join('')}</svg>
          <p class="small dim" style="margin:8px 0 0">Click a switch to flip it. Output = <b>${UI.chip(out)}</b> ${out === 1 ? 'HIGH' : out === 0 ? 'LOW' : 'undefined'}</p>
          <div class="row" style="margin-top:10px"><button class="btn primary" id="lab-open">${icon('chip', 16)} Open in Circuit Designer</button></div></div>
        <div class="card"><h2>${esc(d.name)}</h2><p class="small">${esc(S.GATE_INFO[lab.type].desc)}</p><div class="insp-sec">Boolean expression</div><div class="expr">${esc(S.gateExpression(lab.type, n))}</div>
          <div class="insp-sec">Truth table</div><table class="tt"><tr>${tt.inputs.map(i => `<th>${i}</th>`).join('')}<th>Y</th></tr>${tt.rows.map(r => `<tr class="${r.in.join(',') === lab.vals.join(',') ? 'cur' : ''}">${r.in.map(v => `<td>${v}</td>`).join('')}<td class="o">${r.out[0]}</td></tr>`).join('')}</table>
          <div class="insp-sec">Input / output inspection</div>${sws.map((s, i) => `<div class="pin-row"><span>${gp[i].name} (${s.label})</span>${UI.chip(lab.vals[i])}</div>`).join('')}<div class="pin-row"><span>Y (output)</span>${UI.chip(out)}</div></div></div>
      <p class="small dim" style="margin-top:16px">This page runs the real simulation engine on a small circuit built on the fly. Nothing is a lookup table.</p>`;
    S.Sym.applyLive($('#lab-svg', host), sim, true);
    $$('#lab-gates .cat', host).forEach(b => b.onclick = () => { lab.type = b.dataset.g; lab.vals = lab.vals.map(() => 0); P.logic(host, App); });
    $$('#lab-mode button', host).forEach(b => b.onclick = () => { lab.mode = b.dataset.m; P.logic(host, App); });
    const nn = $('#lab-n', host); if (nn) nn.onchange = () => { lab.n = +nn.value; P.logic(host, App); };
    $$('#lab-svg [data-comp]', host).forEach(el => el.addEventListener('click', () => { const k = S.findComp(c, el.dataset.comp); if (k && k.type === 'SWITCH') { const i = sws.indexOf(k); lab.vals[i] = lab.vals[i] ? 0 : 1; P.logic(host, App); } }));
    $$('#lab-svg .pin-g', host).forEach(p => p.style.pointerEvents = 'none');
    $('#lab-open', host).onclick = () => { const copy = S.clone(c); copy.id = S.uid('ckt'); App.newProject('Gate lab: ' + d.name, 'Digital Logic', copy, 'Created from the Logic Laboratory.'); };
  };

  /* ================= Engineering Analysis ================= */
  P.analysis = function (host, App) {
    const circ = App.getCircuit(), issues = S.validate(circ), st = S.Analysis.stats(circ), tt = S.Analysis.truthTable(circ), sug = S.Analysis.suggestions(circ);
    const ex = circ.components.length ? S.Analysis.expressions(circ) : {}, simp = tt.ok ? S.Analysis.simplify(tt) : null;
    host.innerHTML = `<div class="page-h"><div><h1>Engineering Analysis</h1><p>Analysis of <b>${esc(App.project.project.name)}</b>. Edit the circuit in the Designer; return here to refresh.</p></div><button class="btn" data-go="designer">${icon('chip', 16)} Open in Designer</button></div>
      <div class="notice" style="margin-bottom:16px"><b>Estimated, not measured.</b> Gate count, logic depth and delay below are computed from this tool's own model (unit gate delays). They are estimates for design exploration. They are not results from synthesis, static timing or power tools such as Yosys or OpenSTA, and say nothing about a physical chip.</div>
      <div class="grid g2">
        <div class="card"><h2>Circuit validation</h2>${issues.length ? issues.map(i => `<div class="issue ${i.severity}">${icon(i.severity === 'error' ? 'x' : i.severity === 'warning' ? 'warn' : 'info', 16)}<span><b class="small mono">${i.severity.toUpperCase()}</b> ${esc(i.msg)}</span></div>`).join('') : `<p>${icon('check', 16)} No structural issues found.</p>`}</div>
        <div class="card"><h2>Structure <span class="badge-est">ESTIMATED</span></h2>
          <div class="pin-row"><span>Components</span><span>${st.components}</span></div><div class="pin-row"><span>Wires</span><span>${st.wires}</span></div><div class="pin-row"><span>Primitive gates (blocks expanded)</span><span>${st.gates}</span></div>
          <div class="pin-row"><span>Logic depth</span><span>${st.depth} gates</span></div><div class="pin-row"><span>Est. critical-path delay</span><span>${st.estDelay} t.u.</span></div><div class="pin-row"><span>Feedback loops</span><span>${st.loops}</span></div>
          <div class="small dim" style="margin-top:8px">${Object.keys(st.byOp).map(k => k + ' × ' + st.byOp[k]).join(' · ') || 'No gates yet.'}</div></div>
        <div class="card"><h2>Boolean expressions</h2>${Object.keys(ex).filter(k => k !== '__loop').map(k => `<div class="small dim">${esc(k)} =</div><div class="expr" style="margin-bottom:8px">${esc(ex[k])}</div>`).join('') || '<p class="dim">Add an LED to derive an expression.</p>'}
          ${ex.__loop ? '<p class="small" style="color:var(--warn)">A feedback loop (⟲) was found, so a closed-form expression does not exist for part of this circuit.</p>' : ''}
          ${simp ? `<h3 style="margin-top:12px">Simplified (sum of products)</h3>${Object.keys(simp).map(k => `<div class="small dim">${esc(k)} =</div><div class="expr" style="margin-bottom:8px">${esc(simp[k])}</div>`).join('')}` : ''}</div>
        <div class="card"><h2>Optimization suggestions</h2>${sug.length ? '<ul style="padding-left:18px;margin:0">' + sug.map(s => `<li class="small">${esc(s)}</li>`).join('') + '</ul>' : '<p class="dim small">No obvious simplifications found by the built-in rules.</p>'}</div>
      </div>
      <div class="card" style="margin-top:14px"><h2>Truth table</h2>${tt.ok ? `<div style="overflow-x:auto"><table class="tt"><tr>${tt.inputs.map(i => `<th>${esc(i)}</th>`).join('')}${tt.outputs.map(o => `<th>${esc(o)}</th>`).join('')}</tr>${tt.rows.map(r => `<tr>${r.in.map(v => `<td>${v}</td>`).join('')}${r.out.map(v => `<td class="o">${v === 2 ? 'X' : v}</td>`).join('')}</tr>`).join('')}</table></div>` : `<p class="dim">${esc(tt.reason)}</p>`}</div>
      ${tt.ok && tt.inputs.length >= 2 && tt.inputs.length <= 4 ? `<div class="card" style="margin-top:14px"><h2>Karnaugh maps</h2><div class="row" style="gap:24px;align-items:flex-start">${tt.outputs.map((o, k) => kmapHTML(S.Analysis.kmap(tt, k), o)).join('')}</div></div>` : ''}`;
    $$('[data-go]', host).forEach(b => b.onclick = () => App.go(b.dataset.go));
  };
  function kmapHTML(km, name) {
    return `<div><h3>${esc(name)}</h3><table class="kmap"><tr><th>${km.rowVars.map(esc).join('')}\\${km.colVars.map(esc).join('')}</th>${km.colLabels.map(l => `<th>${l}</th>`).join('')}</tr>${km.cells.map((r, i) => `<tr><th>${km.rowLabels[i]}</th>${r.map(v => `<td class="${v === 1 ? 'one' : ''}">${v === 2 ? 'X' : v}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }

  /* ================= Waveform Analyzer page ================= */
  P.waveform = function (host, App) {
    const D = App.designer;
    host.innerHTML = `<div class="page-h"><div><h1>Waveform Analyzer</h1><p>Timing diagram of <b>${esc(App.project.project.name)}</b>. Every transition is recorded by the simulation engine as it happens. Drag to scroll, wheel or buttons to zoom, click a signal name to highlight it.</p></div></div>
      <div class="row" style="margin-bottom:10px"><button class="btn primary" id="wv-run"></button><button class="btn" id="wv-step">${icon('step', 15)} Step</button><button class="btn" id="wv-reset">${icon('stop', 15)} Reset</button>
        <select id="wv-speed" style="width:auto">${['slow', 'normal', 'fast', 'turbo'].map(v => `<option ${D.speed === v ? 'selected' : ''}>${v}</option>`).join('')}</select><span class="state" id="wv-state"></span><span style="flex:1"></span>
        <button class="btn sm" id="wv-zin">${icon('zin', 15)}</button><button class="btn sm" id="wv-zout">${icon('zout', 15)}</button><label class="switch small"><input type="checkbox" id="wv-follow" checked> Follow</label><button class="btn sm" id="wv-sig">Signals</button><button class="btn sm" id="wv-csv">CSV</button><button class="btn sm" id="wv-vcd">VCD</button><button class="btn sm" id="wv-png">PNG</button></div>
      <div class="card" style="padding:0;overflow:hidden" id="wv-host"></div>
      <p class="small dim">Tip: the Clock Generator and D flip-flop examples show timing best. Toggle switches while it runs to see input/output relationships. VCD files open in GTKWave and similar viewers.</p>`;
    const v = new S.Wave.Viewer($('#wv-host', host)); App.wavePage = v;
    const refresh = () => {
      const st = D.state; $('#wv-run', host).innerHTML = st === 'running' ? icon('pause', 15) + ' Pause' : icon('play', 15) + ' ' + (st === 'paused' ? 'Resume' : 'Run');
      const s = $('#wv-state', host); s.textContent = st.toUpperCase() + ' · t=' + D.sim.time; s.className = 'state ' + st; v.setSim(D.sim); v.draw();
    };
    App.waveHook = refresh;
    $('#wv-run', host).onclick = () => { D.state === 'running' ? D.pause() : D.run(); refresh(); };
    $('#wv-step', host).onclick = () => { D.stepOnce(); refresh(); }; $('#wv-reset', host).onclick = () => { D.reset(); refresh(); };
    $('#wv-speed', host).onchange = e => D.setSpeed(e.target.value);
    $('#wv-zin', host).onclick = () => v.zoom(1.4); $('#wv-zout', host).onclick = () => v.zoom(0.7); $('#wv-follow', host).onchange = e => { v.follow = e.target.checked; v.draw(); };
    $('#wv-sig', host).onclick = () => { const names = Object.keys(D.sim.trace); UI.modal({ title: 'Visible signals', body: names.map(n => `<label class="switch" style="display:flex;margin:6px 0"><input type="checkbox" value="${esc(n)}" ${v.hidden.has(n) ? '' : 'checked'}> <span class="mono">${esc(n)}</span></label>`).join('') || '<p class="dim">No signals.</p>', buttons: [{ label: 'Apply', value: 'ok', primary: true }], collect: ov => $$('input', ov).filter(i => !i.checked).map(i => i.value) }).then(r => { if (r && r.data) { v.hidden = new Set(r.data); v.draw(); } }); };
    const nm = UI.slug(App.project.project.name);
    $('#wv-csv', host).onclick = () => UI.download(nm + '_waveform.csv', S.Wave.exportCSV(D.sim), 'text/csv'); $('#wv-vcd', host).onclick = () => UI.download(nm + '_waveform.vcd', S.Wave.exportVCD(D.sim), 'text/plain');
    $('#wv-png', host).onclick = () => fetch(v.png()).then(r => r.blob()).then(b => UI.download(nm + '_waveform.png', b));
    refresh();
  };

  /* ================= Engineering Academy ================= */
  const circ = () => S.App.getCircuit();
  const by = (c, t) => c.components.filter(k => k.type === t);
  const drivenBy = (c, comp, pin) => { const w = c.wires.find(x => x.to.c === comp.id && x.to.p === pin); return w && S.findComp(c, w.from.c); };
  const colsOf = tt => tt.outputs.map((o, k) => tt.rows.map(r => r.out[k]).join(''));
  S.Lessons = [
    { id: 'and', title: 'Lesson 1: Your first AND circuit', concept: 'An AND gate outputs HIGH only when both inputs are HIGH. You will build one from separate parts, wire it, and prove it works with a truth table taken from the simulation of your circuit.',
      steps: [
        ['Place an AND gate on the canvas.', c => by(c, 'AND').length > 0],
        ['Add two input switches.', c => by(c, 'SWITCH').length >= 2],
        ['Wire one switch to each AND input (pins A and B).', c => by(c, 'AND').some(g => ['A', 'B'].every(p => { const d = drivenBy(c, g, p); return d && d.type === 'SWITCH'; })) && true],
        ['Add an LED and wire the AND output (Y) to it.', c => by(c, 'AND').some(g => c.wires.some(w => w.from.c === g.id && w.from.p === 'Y' && (S.findComp(c, w.to.c) || {}).type === 'LED'))],
        ['Run it: the simulated truth table must be 0, 0, 0, 1.', c => { const t = S.Analysis.truthTable(c); return t.ok && t.inputs.length === 2 && colsOf(t).includes('0001'); }]
      ], tip: 'Press Run, click the switches, and watch the wires carry HIGH (green, flowing) and LOW (blue). Select the AND gate to see its truth table, then flip the toolbar between Block and Gate view.' },
    { id: 'xor', title: 'Lesson 2: Build XOR from NAND gates only', concept: 'NAND is a universal gate: every logic function can be built from NANDs. XOR needs four of them: n1 = NAND(A,B); n2 = NAND(A,n1); n3 = NAND(B,n1); out = NAND(n2,n3).',
      steps: [
        ['Use at least four NAND gates.', c => by(c, 'NAND').length >= 4],
        ['Use no other kind of gate (switches and an LED are fine).', c => c.components.every(k => ['NAND', 'SWITCH', 'LED'].includes(k.type)) && c.components.length > 0],
        ['The simulated truth table must be 0, 1, 1, 0.', c => { const t = S.Analysis.truthTable(c); return t.ok && t.inputs.length === 2 && colsOf(t).includes('0110'); }]
      ], tip: 'Stuck? Open the "XOR from four NAND gates" example from the dashboard and compare. Then rebuild it yourself.' },
    { id: 'half', title: 'Lesson 3: Half adder', concept: 'Adding two bits gives a SUM (A xor B) and a CARRY (A and B). Build both with individual gates and two LEDs.',
      steps: [
        ['Use an XOR gate and an AND gate.', c => by(c, 'XOR').length >= 1 && by(c, 'AND').length >= 1],
        ['Drive two LEDs.', c => by(c, 'LED').length >= 2],
        ['Truth table: one output is 0,1,1,0 (sum) and another is 0,0,0,1 (carry).', c => { const t = S.Analysis.truthTable(c); if (!t.ok || t.inputs.length !== 2) return false; const k = colsOf(t); return k.includes('0110') && k.includes('0001'); }]
      ], tip: 'A half adder cannot accept a carry in. Next step is the full adder: try the Full Adder block and switch to Gate view.' }
  ];
  const ttx = { gates: ['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'], i: 0, solved: 0, fill: null };
  P.academy = function (host, App) {
    const st = S.Storage.stats(), c = circ(), L = S.Lessons;
    const results = L.map(l => ({ l, ok: l.steps.map(s => { try { return !!s[1](c); } catch (e) { return false; } }) }));
    results.forEach(r => { if (r.ok.every(Boolean) && !(st.lessons || {})[r.l.id]) S.Storage.setLesson(r.l.id, true); });
    const stNow = S.Storage.stats(), done = L.filter(l => (stNow.lessons || {})[l.id]).length;
    const g = ttx.gates[ttx.i % ttx.gates.length], tt = S.Analysis.componentTable(g, {});
    if (!ttx.fill) ttx.fill = tt.rows.map(() => null);
    host.innerHTML = `<div class="page-h"><div><h1>Engineering Academy</h1><p>Learn by building. Each lesson checks the circuit currently open in the Designer (<b>${esc(App.project.project.name)}</b>) by simulating it.</p></div><div style="min-width:200px"><div class="small dim">${done} of ${L.length} lessons completed</div><div class="bar"><i style="width:${done / L.length * 100}%"></i></div></div></div>
      ${results.map(r => `<div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><h2>${esc(r.l.title)}</h2>${(stNow.lessons || {})[r.l.id] ? '<span class="tag live">COMPLETED</span>' : ''}</div><p class="small">${esc(r.l.concept)}</p>
        ${r.l.steps.map((s, i) => `<div class="lesson-step ${r.ok[i] ? 'done' : ''}"><span class="dot">${r.ok[i] ? icon('check', 12) : ''}</span><span>${esc(s[0])}</span></div>`).join('')}
        <p class="small dim" style="margin:8px 0">${esc(r.l.tip)}</p><div class="row"><button class="btn primary sm" data-start="${r.l.id}">${icon('chip', 15)} Start in Circuit Designer</button><button class="btn sm" data-check>Check my circuit</button></div></div>`).join('')}
      <div class="card"><h2>Truth-table exercise: ${g}</h2><p class="small">Click each output cell to set it to 0 or 1, then check. ${ttx.solved} solved this session.</p>
        <table class="tt" style="max-width:260px"><tr><th>A</th><th>B</th><th>Y</th></tr>${tt.rows.map((r, i) => `<tr><td>${r.in[0]}</td><td>${r.in[1]}</td><td><button class="btn sm" data-cell="${i}" style="min-width:36px;justify-content:center">${ttx.fill[i] === null ? '?' : ttx.fill[i]}</button></td></tr>`).join('')}</table>
        <div class="row" style="margin-top:10px"><button class="btn primary sm" id="tx-check">Check</button><button class="btn sm" id="tx-next">Next gate</button><span id="tx-res" class="small"></span></div></div>
      <div class="card" style="margin-top:14px"><h2>Curriculum</h2><p class="small dim">Available now: logic gates, Boolean algebra basics, combinational logic, half and full adders. Planned: number systems, binary arithmetic, sequential logic, registers and memory, ALU and CPU architecture, introduction to Verilog, digital chip architecture. These unlock together with their laboratories.</p></div>`;
    $$('[data-check]', host).forEach(b => b.onclick = () => P.academy(host, App));
    $$('[data-start]', host).forEach(b => b.onclick = () => { const l = L.find(x => x.id === b.dataset.start); App.newProject(l.title.replace(/^Lesson \d+: /, 'Lesson: '), 'Digital Logic', null, l.concept); });
    $$('[data-cell]', host).forEach(b => b.onclick = () => { const i = +b.dataset.cell; ttx.fill[i] = ttx.fill[i] === 1 ? 0 : 1; b.textContent = ttx.fill[i]; });
    $('#tx-check', host).onclick = () => {
      const bad = tt.rows.filter((r, i) => ttx.fill[i] !== r.out[0]).length, res = $('#tx-res', host);
      if (ttx.fill.includes(null)) { res.textContent = 'Fill every row first.'; return; }
      if (!bad) { res.innerHTML = '<span style="color:var(--ok)">Correct. Output from the simulation matches your table.</span>'; ttx.solved++; if (ttx.solved >= 4) S.Storage.setLesson('tt', true); }
      else res.innerHTML = `<span style="color:var(--danger)">${bad} row${bad > 1 ? 's are' : ' is'} wrong.</span> Re-read the gate description in the Logic Laboratory.`;
    };
    $('#tx-next', host).onclick = () => { ttx.i++; ttx.fill = null; P.academy(host, App); };
  };

  /* ================= Roadmap pages (honest placeholders) ================= */
  function road(id, title, version, intro, planned, today, extra) {
    P[id] = function (host, App) {
      host.innerHTML = `<div class="page-h"><div><h1>${title} <span class="tag">PLANNED ${version}</span></h1><p>${intro}</p></div></div>
        <div class="notice" style="margin-bottom:16px">This laboratory is <b>not built yet</b>. Nothing on this page is simulated. The simulation engine and circuit model it will be built on are the ones running today.</div>
        <div class="grid g2"><div class="card"><h2>Planned for ${version}</h2><ul class="road small" style="padding-left:18px;margin:0">${planned.map(p => `<li>${p}</li>`).join('')}</ul></div>
        <div class="card"><h2>What you can do today</h2><p class="small">${today.text}</p><div class="row">${today.actions.map(a => a.url ? `<a class="btn sm" href="${a.url}" target="_blank" rel="noopener">${a.label}</a>` : `<button class="btn sm primary" data-ex="${a.ex}">${a.label}</button>`).join('')}</div></div></div>${extra || ''}`;
      $$('[data-ex]', host).forEach(b => b.onclick = () => App.openExample(b.dataset.ex));
    };
  }
  road('alu', 'ALU Laboratory', 'v1.5', 'Configurable 4/8/16/32-bit ALUs with block and gate-level views, flags and a construction mode.',
    ['4, 8, 16 and 32-bit ALU', 'Add, subtract, AND, OR, XOR, NOT, shift left and right', 'Operation decoder and output multiplexer', 'Carry, zero, sign and overflow flags', 'Binary, decimal and hexadecimal views and simulation history', 'Construction mode: build the ALU yourself from adders, gates and multiplexers'],
    { text: 'The arithmetic heart of an ALU already works: build and simulate a 4-bit ripple-carry adder from full-adder blocks, then expand it to gates. Your existing ALU simulator is a separate project and remains the reference for expected ALU behaviour.', actions: [{ label: 'Open 4-bit adder', ex: 'adder4' }, { label: 'Existing ALU simulator', url: 'https://somemmanuelegyir.github.io/alu-simulator2/' }] });
  road('seq', 'Sequential Logic Laboratory', 'v2.0', 'Latches, flip-flops, registers, counters and finite-state machines with timing and state diagrams.',
    ['SR, JK and T flip-flops as library components', 'Registers, shift registers, binary and up/down counters', 'Finite-state machine editor and state diagrams', 'Timing-diagram annotations and state-transition tables'],
    { text: 'Already working: the clock generator, D flip-flop with edge-triggered behaviour, feedback-loop handling and the waveform capture. The SR latch and clock-divider examples are real simulations.', actions: [{ label: 'SR latch', ex: 'sr-latch' }, { label: 'Clock divider', ex: 'divider' }] });
  road('memory', 'Memory Design Laboratory', 'v2.5', 'RAM, ROM, address decoding, register files and memory visualization.',
    ['Memory cells, RAM and ROM blocks', 'Address decoders and read/write control', 'Register files and data buses', 'Live view of address, data and control signals'],
    { text: 'You can already build a one-bit storage element from gates (SR latch) or a D flip-flop, which is the cell memory arrays are made of.', actions: [{ label: 'SR latch', ex: 'sr-latch' }] });
  road('cpu', 'CPU Architecture Laboratory', 'v2.5', 'Assemble a simplified educational CPU and watch instructions flow through fetch, decode, execute, memory and write-back.',
    ['ALU, register bank, program counter, instruction register', 'Control unit and instruction decoder', 'Datapath and bus visualization', 'A small instruction set with step-by-step execution'],
    { text: 'The building blocks (adders, multiplexers, flip-flops, clock) exist now. The processor workspace follows once registers, memory and the ALU lab are in place.', actions: [{ label: 'Open 4-bit adder', ex: 'adder4' }] });
  road('hdl', 'HDL Laboratory', 'v3.0', 'Verilog and SystemVerilog editing, testbenches and integration with external open-source tools.',
    ['Verilog / SystemVerilog editor with syntax highlighting and templates', 'Testbench creation and HDL project management', 'Planned integrations: Icarus Verilog, Verilator, Yosys', 'HDL-to-circuit visualization'],
    { text: 'No HDL is compiled, synthesized or simulated in this version. Integration will be announced only when it is implemented and tested against the real tools.', actions: [{ label: 'Open Logic Laboratory', ex: 'and' }] },
    `<div class="card" style="margin-top:14px"><h2>Longer-term roadmap (v4.0)</h2><p class="small dim">FPGA workflows, ASIC design exploration (RTL, synthesis, technology mapping), CMOS transistor-level visualization and physical-design analysis (floorplanning, placement, routing, timing, power, area). These will arrive through tested tool integrations. A browser digital-logic simulator does not perform fabrication or physical silicon verification, and CircuitLab will not claim to.</p></div>`);
})();
