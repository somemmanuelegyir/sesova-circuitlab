/* SESOVA CircuitLab — Waveform data utilities (pure) and the interactive waveform viewer (canvas).
   All waveform data comes from Simulator.trace, which records every real signal transition. */
(function (root) {
  'use strict';
  const S = (root.SESOVA = root.SESOVA || {});
  const X = 2;

  /* Value of a traced signal at time t (trace = [[t, v], ...] sorted by t). */
  function sampleAt(trace, t) {
    let v = X;
    for (let i = 0; i < trace.length; i++) { if (trace[i][0] <= t) v = trace[i][1]; else break; }
    return v;
  }
  function names(sim, only) { return Object.keys(sim.trace).filter(n => !only || only.indexOf(n) >= 0); }

  function exportCSV(sim, only) {
    const ns = names(sim, only), end = Math.max(0, sim.time - 1);
    const rows = [['time'].concat(ns).join(',')];
    for (let t = 0; t <= end; t++) rows.push([t].concat(ns.map(n => { const v = sampleAt(sim.trace[n], t); return v === X ? 'X' : v; })).join(','));
    return rows.join('\n');
  }
  function exportVCD(sim, only) {
    const ns = names(sim, only), ids = {};
    let out = '$date ' + new Date().toISOString() + ' $end\n$version SESOVA CircuitLab $end\n$timescale 1ns $end\n$scope module circuit $end\n';
    ns.forEach((n, i) => { ids[n] = String.fromCharCode(33 + (i % 90)) + (i >= 90 ? i : ''); out += '$var wire 1 ' + ids[n] + ' ' + n.replace(/\s+/g, '_') + ' $end\n'; });
    out += '$upscope $end\n$enddefinitions $end\n';
    const ev = [];
    ns.forEach(n => sim.trace[n].forEach(p => ev.push({ t: p[0], n, v: p[1] })));
    ev.sort((a, b) => a.t - b.t);
    let last = -1;
    ev.forEach(e => { if (e.t !== last) { out += '#' + e.t + '\n'; last = e.t; } out += (e.v === X ? 'x' : e.v) + ids[e.n] + '\n'; });
    return out;
  }

  /* ---------- Canvas viewer ---------- */
  function Viewer(container) {
    this.el = container; this.canvas = document.createElement('canvas'); this.canvas.className = 'wave-canvas';
    container.innerHTML = ''; container.appendChild(this.canvas);
    this.ppt = 16; this.t0 = 0; this.follow = true; this.selected = null; this.cursor = null; this.sim = null; this.hidden = new Set();
    const cv = this.canvas; let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, t0: this.t0, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect();
      if (drag) { const dx = e.clientX - drag.x; if (Math.abs(dx) > 3) { drag.moved = true; this.follow = false; this.t0 = Math.max(0, drag.t0 - dx / this.ppt); } }
      this.cursor = Math.max(0, (e.clientX - r.left - this.labelW) / this.ppt + this.t0); this.draw();
    });
    cv.addEventListener('pointerup', e => {
      if (drag && !drag.moved) { const r = cv.getBoundingClientRect(), y = e.clientY - r.top - this.axisH, i = Math.floor(y / this.rowH); if (this.rows && this.rows[i]) { this.selected = this.selected === this.rows[i] ? null : this.rows[i]; this.draw(); } }
      drag = null;
    });
    cv.addEventListener('pointerleave', () => { this.cursor = null; this.draw(); });
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
    this.labelW = 96; this.rowH = 34; this.axisH = 22;
  }
  Viewer.prototype.zoom = function (f) { this.ppt = Math.min(80, Math.max(2, this.ppt * f)); this.draw(); };
  Viewer.prototype.setSim = function (sim) { this.sim = sim; };
  Viewer.prototype.draw = function () {
    const cv = this.canvas, sim = this.sim; if (!sim) return;
    const dpr = window.devicePixelRatio || 1, w = this.el.clientWidth || 600;
    this.rows = names(sim).filter(n => !this.hidden.has(n));
    const h = this.axisH + Math.max(1, this.rows.length) * this.rowH + 6;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement), col = k => css.getPropertyValue(k).trim() || '#888';
    g.clearRect(0, 0, w, h); g.font = '11px ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
    const tEnd = Math.max(sim.time, 1), plotW = w - this.labelW;
    if (this.follow) this.t0 = Math.max(0, tEnd - plotW / this.ppt + 2);
    const tx = t => this.labelW + (t - this.t0) * this.ppt;
    // time axis
    g.fillStyle = col('--bg-2'); g.fillRect(0, 0, w, this.axisH);
    let step = 1; while (step * this.ppt < 38) step *= (step < 5 ? 5 : 2);
    g.strokeStyle = col('--line'); g.fillStyle = col('--text-dim'); g.textAlign = 'center';
    for (let t = Math.ceil(this.t0 / step) * step; tx(t) < w; t += step) { const x = tx(t); if (x < this.labelW) continue; g.beginPath(); g.moveTo(x, this.axisH - 5); g.lineTo(x, h); g.globalAlpha = .35; g.stroke(); g.globalAlpha = 1; g.fillText(t, x, 10); }
    this.rows.forEach((n, i) => {
      const y0 = this.axisH + i * this.rowH, hi = y0 + 7, lo = y0 + this.rowH - 8, tr = sim.trace[n];
      if (n === this.selected) { g.fillStyle = col('--accent-soft'); g.fillRect(0, y0, w, this.rowH); }
      g.fillStyle = col('--text'); g.textAlign = 'left'; g.fillText(n, 8, y0 + this.rowH / 2, this.labelW - 14);
      g.save(); g.beginPath(); g.rect(this.labelW, y0, plotW, this.rowH); g.clip();
      g.lineWidth = 2; g.lineJoin = 'round';
      for (let k = 0; k < tr.length; k++) {
        const ta = tr[k][0], tb = k + 1 < tr.length ? tr[k + 1][0] : tEnd, v = tr[k][1];
        const xa = tx(ta), xb = tx(tb); if (xb < this.labelW || xa > w) continue;
        if (v === X) {
          g.strokeStyle = col('--x'); g.setLineDash([4, 3]); g.beginPath(); g.moveTo(xa, (hi + lo) / 2); g.lineTo(xb, (hi + lo) / 2); g.stroke(); g.setLineDash([]);
        } else {
          const y = v ? hi : lo; g.strokeStyle = v ? col('--high') : col('--low-wave');
          g.beginPath(); g.moveTo(xa, y); g.lineTo(xb, y); g.stroke();
        }
        if (k + 1 < tr.length) {
          const nv = tr[k + 1][1], ya = v === X ? (hi + lo) / 2 : (v ? hi : lo), yb = nv === X ? (hi + lo) / 2 : (nv ? hi : lo);
          g.strokeStyle = col('--text-dim'); g.lineWidth = 1.5; g.beginPath(); g.moveTo(xb, ya); g.lineTo(xb, yb); g.stroke(); g.lineWidth = 2;
        }
      }
      g.restore();
    });
    g.strokeStyle = col('--line'); g.beginPath(); g.moveTo(this.labelW, 0); g.lineTo(this.labelW, h); g.stroke();
    // now-marker
    const nx = tx(sim.time - 1); if (nx > this.labelW && nx < w) { g.strokeStyle = col('--accent'); g.beginPath(); g.moveTo(nx, this.axisH); g.lineTo(nx, h); g.stroke(); }
    if (this.cursor !== null) {
      const t = Math.floor(this.cursor), x = tx(t + 0.0); if (x >= this.labelW && x < w) {
        g.strokeStyle = col('--text-dim'); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, this.axisH); g.lineTo(x, h); g.stroke(); g.setLineDash([]);
        g.fillStyle = col('--accent'); g.textAlign = 'left';
        const label = 't=' + t + '  ' + this.rows.map(n => { const v = sampleAt(sim.trace[n], t); return n + '=' + (v === X ? 'X' : v); }).join(' ');
        g.fillText(label.length > 60 ? 't=' + t : label, this.labelW + 6, h - 8);
      }
    }
    if (!this.rows.length) { g.fillStyle = col('--text-dim'); g.textAlign = 'center'; g.fillText('No signals yet. Add components and press Run.', w / 2, h / 2); }
  };
  Viewer.prototype.png = function () { return this.canvas.toDataURL('image/png'); };

  S.Wave = { sampleAt, exportCSV, exportVCD, Viewer };
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
