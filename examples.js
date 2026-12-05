/* SESOVA CircuitLab — Example circuits. Each is built with the same public model API a user's
   edits go through (addComponent/addWire), so they are ordinary editable circuits. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});

  function mk(name, category, description, fn) {
    const p = S.newProject(name); p.project.category = category; p.project.description = description;
    const c = p.circuit;
    const add = (t, x, y, props, rot) => { const k = S.addComponent(c, t, x, y, props); if (rot) k.rot = rot; return k; };
    const wire = (a, ap, b, bp) => { const r = S.addWire(c, { c: a.id, p: ap }, { c: b.id, p: bp }); if (!r.ok) throw new Error(name + ': ' + r.error); };
    fn(add, wire); return p;
  }

  S.Examples = [
    { id: 'and', name: 'AND gate', category: 'Digital Logic', desc: 'Two switches, an AND gate and an LED. The reference for the first demonstration.',
      build: () => mk('Example: AND gate', 'Digital Logic', 'Two switches drive an AND gate; an LED shows the output.', (add, wire) => {
        const a = add('SWITCH', 40, 40), b = add('SWITCH', 40, 120), g = add('AND', 200, 70), l = add('LED', 340, 80);
        wire(a, 'Y', g, 'A'); wire(b, 'Y', g, 'B'); wire(g, 'Y', l, 'A');
      }) },
    { id: 'xor-nand', name: 'XOR from four NAND gates', category: 'Digital Logic', desc: 'NAND is a universal gate. This builds XOR from NAND only.',
      build: () => mk('Example: XOR from NAND', 'Digital Logic', 'Universal-gate demonstration: XOR built from four NAND gates.', (add, wire) => {
        const a = add('SWITCH', 20, 40), b = add('SWITCH', 20, 200), n1 = add('NAND', 150, 110), n2 = add('NAND', 290, 40), n3 = add('NAND', 290, 180), n4 = add('NAND', 440, 110), l = add('LED', 580, 120);
        wire(a, 'Y', n1, 'A'); wire(b, 'Y', n1, 'B'); wire(a, 'Y', n2, 'A'); wire(n1, 'Y', n2, 'B');
        wire(n1, 'Y', n3, 'A'); wire(b, 'Y', n3, 'B'); wire(n2, 'Y', n4, 'A'); wire(n3, 'Y', n4, 'B'); wire(n4, 'Y', l, 'A');
      }) },
    { id: 'half-adder', name: 'Half adder (gate level)', category: 'Arithmetic Circuits', desc: 'XOR gives the sum bit, AND gives the carry.',
      build: () => mk('Example: Half adder', 'Arithmetic Circuits', 'SUM = A xor B, CARRY = A and B, built from individual gates.', (add, wire) => {
        const a = add('SWITCH', 20, 30), b = add('SWITCH', 20, 130), x = add('XOR', 180, 30), n = add('AND', 180, 130), s = add('LED', 320, 40), c = add('LED', 320, 140);
        wire(a, 'Y', x, 'A'); wire(b, 'Y', x, 'B'); wire(a, 'Y', n, 'A'); wire(b, 'Y', n, 'B'); wire(x, 'Y', s, 'A'); wire(n, 'Y', c, 'A');
      }) },
    { id: 'full-adder', name: 'Full adder block', category: 'Arithmetic Circuits', desc: 'Switch to Gate view to see its two XOR, two AND and one OR gate switching live.',
      build: () => mk('Example: Full adder', 'Arithmetic Circuits', 'A full-adder block. Use Gate view to expand it into gates.', (add, wire) => {
        const a = add('SWITCH', 20, 20), b = add('SWITCH', 20, 100), ci = add('SWITCH', 20, 180), fa = add('FULL_ADDER', 180, 80), s = add('LED', 380, 90), co = add('LED', 380, 150);
        wire(a, 'Y', fa, 'A'); wire(b, 'Y', fa, 'B'); wire(ci, 'Y', fa, 'CIN'); wire(fa, 'SUM', s, 'A'); wire(fa, 'COUT', co, 'A');
      }) },
    { id: 'adder4', name: '4-bit ripple-carry adder', category: 'Arithmetic Circuits', desc: 'Four full adders chained by carry. Add numbers with the switches.',
      build: () => mk('Example: 4-bit adder', 'Arithmetic Circuits', 'Ripple-carry adder: four full-adder blocks, carry chained from bit 0 to bit 3.', (add, wire) => {
        const Y = 120, fa = [], leds = [];
        const cin = add('SWITCH', 20, Y + 40); cin.label = 'CIN';
        for (let i = 0; i < 4; i++) {
          const x = 220 + i * 320, f = add('FULL_ADDER', x, Y), a = add('SWITCH', x - 130, Y - 20), b = add('SWITCH', x - 130, Y + 70), l = add('LED', x + 190, Y - 70);
          a.label = 'A' + i; b.label = 'B' + i; l.label = 'S' + i; fa.push(f); leds.push(l);
          wire(a, 'Y', f, 'A'); wire(b, 'Y', f, 'B'); wire(i ? fa[i - 1] : cin, i ? 'COUT' : 'Y', f, 'CIN'); wire(f, 'SUM', l, 'A');
        }
        const cout = add('LED', 220 + 3 * 320 + 190, Y + 40); cout.label = 'COUT'; wire(fa[3], 'COUT', cout, 'A');
      }) },
    { id: 'sr-latch', name: 'SR latch (cross-coupled NOR)', category: 'Sequential Logic', desc: 'A feedback loop that remembers. Set, hold, reset.',
      build: () => mk('Example: SR latch', 'Sequential Logic', 'Two cross-coupled NOR gates form a latch. A feedback loop is expected and valid.', (add, wire) => {
        const r = add('SWITCH', 20, 30), s = add('SWITCH', 20, 190), n1 = add('NOR', 200, 30), n2 = add('NOR', 200, 150), q = add('LED', 380, 40), qn = add('LED', 380, 160);
        r.label = 'R'; s.label = 'S';
        wire(r, 'Y', n1, 'A'); wire(s, 'Y', n2, 'B'); wire(n1, 'Y', n2, 'A'); wire(n2, 'Y', n1, 'B'); wire(n1, 'Y', q, 'A'); wire(n2, 'Y', qn, 'A');
      }) },
    { id: 'divider', name: 'Clock divider (÷2, ÷4)', category: 'Sequential Logic', desc: 'D flip-flops wired to toggle. Open the Waveform tab to see the frequency halve.',
      build: () => mk('Example: Clock divider', 'Sequential Logic', 'Two D flip-flops with QN fed back to D divide the clock by 2 and 4.', (add, wire) => {
        const ck = add('CLOCK', 20, 60, { period: 8 }), f1 = add('DFF', 160, 60), f2 = add('DFF', 320, 60), l0 = add('LED', 120, 160), l1 = add('LED', 260, 160), l2 = add('LED', 420, 160);
        wire(ck, 'Y', f1, 'CLK'); wire(f1, 'QN', f1, 'D'); wire(f1, 'QN', f2, 'CLK'); wire(f2, 'QN', f2, 'D');
        wire(ck, 'Y', l0, 'A'); wire(f1, 'Q', l1, 'A'); wire(f2, 'Q', l2, 'A');
      }) }
  ];
})(window);
