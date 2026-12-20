/* kinetix-canvas.js (v1.3.0) — Planetário Armilar Sayr Instrumentarium */

function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.dataset.mode === 'light';
  return {
    accent: g('--accent', '#dfb86c'),
    accent2: g('--accent-2', '#c8a3de'),
    ink: g('--text', '#f3e5d0'),
    muted: g('--text-muted', '#bfb3a3'),
    ring: light ? 'rgba(28, 23, 18, 0.16)' : 'rgba(243, 229, 208, 0.14)',
    brassHair: light ? 'rgba(154, 91, 19, 0.30)' : 'rgba(223, 184, 108, 0.30)',
    arm: light ? 'rgba(28, 23, 18, 0.52)' : 'rgba(243, 229, 208, 0.52)',
    zoneIdle: light ? 'rgba(28, 23, 18, 0.05)' : 'rgba(255, 255, 255, 0.04)',
    colors: [g('--accent', '#dfb86c'), '#5bc0eb', g('--accent-2', '#c8a3de'), '#5bc994', '#f4a261', '#a8dadc', '#e76f51', '#b8f2e6']
  };
}

export class KinetixCanvasView {
  constructor(canvas, engine, isZoneEditMode) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.isZoneEditMode = isZoneEditMode || (() => false);
    this.t = 0;
    this.bindPointer();
  }

  toNorm(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width, rect.height) * 0.44;
    return {
      nx: (clientX - rect.left - rect.width * 0.5) / scale,
      ny: (clientY - rect.top - rect.height * 0.5) / scale
    };
  }

  bindPointer() {
    this.canvas.addEventListener('pointerdown', (ev) => {
      this.canvas.setPointerCapture(ev.pointerId);
      const { nx, ny } = this.toNorm(ev.clientX, ev.clientY);
      if (this.isZoneEditMode()) {
        if (ev.shiftKey) { this.engine.removeZoneNear(nx, ny); return; }
        const hit = this.engine.beginZoneDrag(nx, ny);
        if (!hit && this.engine.zones.length < 8) {
          this.engine.addZone(nx, ny, (this.engine.zones.length * 3) % 12);
        }
        return;
      }
      this.engine.beginDrag(nx, ny);
    });
    this.canvas.addEventListener('dblclick', (ev) => {
      if (!this.isZoneEditMode()) return;
      const { nx, ny } = this.toNorm(ev.clientX, ev.clientY);
      this.engine.removeZoneNear(nx, ny);
    });
    this.canvas.addEventListener('pointermove', (ev) => {
      const { nx, ny } = this.toNorm(ev.clientX, ev.clientY);
      if (this.engine.dragZone) { this.engine.moveZoneDrag(nx, ny); return; }
      if (this.engine.dragTarget !== null) this.engine.moveDrag(nx, ny);
    });
    const end = () => { this.engine.endDrag(); this.engine.endZoneDrag(); };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  draw(points, metrics) {
    this.t += 0.016;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || 360;
    const h = this.canvas.clientHeight || 260;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pal = readPalette();
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = Math.min(w, h) * 0.44;
    const editZones = this.isZoneEditMode();

    // Nebula kinetic aura
    const breathe = 0.5 + 0.5 * Math.sin(this.t * 0.9);
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 1.15);
    grad.addColorStop(0, pal.accent);
    grad.addColorStop(0.5, pal.accent2);
    grad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalAlpha = 0.05 + metrics.kineticEnergy * 0.09 + breathe * 0.02;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Sayr Audio Labs Armillary Brass Rings & 24-TET Quarter-Tone Compass
    ctx.save();
    for (const rf of [0.34, 0.62, 0.88, 0.94]) {
      ctx.beginPath();
      ctx.arc(cx, cy, scale * rf, 0, Math.PI * 2);
      ctx.strokeStyle = rf === 0.88 ? pal.brassHair : pal.ring;
      ctx.lineWidth = rf === 0.88 ? 1.5 : 0.8;
      ctx.stroke();
    }
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 - Math.PI * 0.5;
      const major = k % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * scale * (major ? 0.84 : 0.86), cy + Math.sin(a) * scale * (major ? 0.84 : 0.86));
      ctx.lineTo(cx + Math.cos(a) * scale * (major ? 0.94 : 0.91), cy + Math.sin(a) * scale * (major ? 0.94 : 0.91));
      ctx.strokeStyle = major ? pal.accent : pal.ring;
      ctx.globalAlpha = major ? 0.55 : 0.5;
      ctx.lineWidth = major ? 1.3 : 0.8;
      ctx.stroke();
    }
    ctx.restore();

    // Central brass rosette attractor (in Orbit mode)
    if (this.engine.scene === 'orbit') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 11 + metrics.kineticEnergy * 5, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.22;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
      ctx.restore();
    }

    // Harmonic Trigger Zones
    for (const z of this.engine.zones) {
      const zx = cx + z.x * scale;
      const zy = cy + z.y * scale;
      ctx.beginPath();
      ctx.arc(zx, zy, z.r * scale, 0, Math.PI * 2);
      ctx.save();
      ctx.fillStyle = z.active ? pal.accent : pal.zoneIdle;
      if (z.active) ctx.globalAlpha = 0.24;
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = z.active ? pal.accent : editZones ? pal.accent2 : pal.brassHair;
      ctx.lineWidth = z.active || editZones ? 2 : 1.1;
      ctx.stroke();
      ctx.fillStyle = pal.ink;
      ctx.font = '600 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`+${z.noteOffset}`, zx, zy + 3);
    }

    // Luminous Comet Trails
    this.engine.trails.forEach((trail, idx) => {
      if (trail.length < 2) return;
      const col = pal.colors[idx % pal.colors.length];
      for (let i = 1; i < trail.length; i++) {
        const alpha = (i / trail.length) * 0.55;
        ctx.beginPath();
        ctx.moveTo(cx + trail[i - 1].x * scale, cy + trail[i - 1].y * scale);
        ctx.lineTo(cx + trail[i].x * scale, cy + trail[i].y * scale);
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.2 + (i / trail.length) * 2.2;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });

    // Articulated Multi-Link Pendulum Chains (1–4 pendulums × 2–5 links)
    if (this.engine.scene === 'pendulum' && typeof this.engine.getPendulumChains === 'function') {
      const chains = this.engine.getPendulumChains();
      chains.forEach((chain, pIdx) => {
        const col = pal.colors[pIdx % pal.colors.length];
        ctx.beginPath();
        chain.forEach((n, i) => {
          const px = cx + n.x * scale;
          const py = cy + n.y * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = pal.arm;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Brass pivot finial
        const pv = chain[0];
        ctx.beginPath();
        ctx.arc(cx + pv.x * scale, cy + pv.y * scale, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
        ctx.fill();

        // Sculptural articulated weights
        for (let i = 1; i < chain.length; i++) {
          const n = chain[i];
          const isTip = i === chain.length - 1;
          const px = cx + n.x * scale;
          const py = cy + n.y * scale;
          ctx.beginPath();
          ctx.arc(px, py, isTip ? 8.5 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(px, py, isTip ? 3 : 2, 0, Math.PI * 2);
          ctx.fillStyle = pal.ink;
          ctx.fill();
        }
      });
    } else {
      // Orbit bodies & Particles
      points.forEach((pt, idx) => {
        const col = pal.colors[idx % pal.colors.length];
        const px = cx + pt.x * scale;
        const py = cy + pt.y * scale;
        const rad = pt.r ? Math.max(5.5, pt.r * scale * 0.85) : 7.5;
        ctx.beginPath();
        ctx.arc(px, py, rad + 3, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = pal.ink;
        ctx.fill();
      });
    }
  }
}
