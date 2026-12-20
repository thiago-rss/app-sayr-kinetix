/* kinetix-canvas.js (v1.4.0) — Planetário Armilar Monumental Sayr Instrumentarium
 * - Componente central de alto impacto: Orrery Armilar 3D inclinado + Roseta Gravitacional de 12 pétalas
 * - Renderização simultânea de Pêndulos + Órbitas + Partículas mesclados
 * - Linhas de força gravitacional + Onda de choque radial do Excitador Global
 * - Zonas tonais estilizadas como portais harmônicos gravados
 */

function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.dataset.mode === 'light';
  return {
    accent: g('--accent', '#dfb86c'),
    accent2: g('--accent-2', '#c8a3de'),
    ink: g('--text', '#f3e5d0'),
    muted: g('--text-muted', '#bfb3a3'),
    light,
    ring: light ? 'rgba(28, 23, 18, 0.18)' : 'rgba(243, 229, 208, 0.15)',
    brassHair: light ? 'rgba(154, 91, 19, 0.42)' : 'rgba(223, 184, 108, 0.40)',
    arm: light ? 'rgba(28, 23, 18, 0.62)' : 'rgba(243, 229, 208, 0.62)',
    zoneIdle: light ? 'rgba(28, 23, 18, 0.05)' : 'rgba(255, 255, 255, 0.04)',
    colors: [g('--accent', '#dfb86c'), '#4cc9f0', g('--accent-2', '#c8a3de'), '#34d399', '#f97316', '#38bdf8', '#fb7185', '#a3e635']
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
        if (!hit && this.engine.zones.length < 12) {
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

  drawDiamond(ctx, x, y, r, rot = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.72, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawCentralOrrery(ctx, cx, cy, scale, pal, metrics) {
    const energy = metrics.kineticEnergy || 0;
    const shock = this.engine.shockwave || 0;
    const coreR = Math.max(22, scale * 0.14) * (1 + energy * 0.18 + shock * 0.25);

    ctx.save();
    // 1. Deep Gravitational Well Halo
    const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 1.15);
    aura.addColorStop(0, `${pal.accent}36`);
    aura.addColorStop(0.26, `${pal.accent2}18`);
    aura.addColorStop(0.65, `${pal.accent}06`);
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // 2. Outer Engraved 24-TET Armillary Compass Ring
    for (const rf of [0.36, 0.64, 0.88, 0.95]) {
      ctx.beginPath();
      ctx.arc(cx, cy, scale * rf, 0, Math.PI * 2);
      ctx.strokeStyle = rf === 0.88 ? pal.brassHair : pal.ring;
      ctx.lineWidth = rf === 0.88 ? 1.8 : 0.85;
      ctx.stroke();
    }

    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2 - Math.PI * 0.5;
      const isCard = k % 12 === 0;
      const isSemi = k % 4 === 0;
      const r0 = scale * (isCard ? 0.82 : isSemi ? 0.85 : 0.87);
      const r1 = scale * (isCard ? 0.96 : isSemi ? 0.94 : 0.91);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle = isCard ? pal.accent : isSemi ? pal.accent2 : pal.ring;
      ctx.globalAlpha = isCard ? 0.85 : isSemi ? 0.52 : 0.35;
      ctx.lineWidth = isCard ? 1.8 : isSemi ? 1.1 : 0.7;
      ctx.stroke();

      if (isCard) {
        ctx.fillStyle = pal.accent;
        ctx.globalAlpha = 0.9;
        this.drawDiamond(ctx, cx + Math.cos(a) * scale * 0.99, cy + Math.sin(a) * scale * 0.99, 3.6, a + Math.PI * 0.5);
      }
    }
    ctx.globalAlpha = 1;

    // 3. Tilted 3D Armillary Gyroscope Rings orbiting the Singularity Core
    const tilts = [
      { rx: scale * 0.42, ry: scale * 0.16, rot: this.t * 0.24, col: pal.accent, alpha: 0.38 },
      { rx: scale * 0.36, ry: scale * 0.14, rot: -this.t * 0.32 + 1.05, col: pal.accent2, alpha: 0.34 },
      { rx: scale * 0.26, ry: scale * 0.11, rot: this.t * 0.44 + 2.1, col: pal.ink, alpha: 0.22 }
    ];
    for (const tr of tilts) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tr.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, tr.rx, tr.ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = tr.col;
      ctx.globalAlpha = tr.alpha + energy * 0.22;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Luminous node riding the armillary ring
      const na = this.t * 1.4 + tr.rot;
      ctx.fillStyle = tr.col;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(Math.cos(na) * tr.rx, Math.sin(na) * tr.ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Sculpted 12-Petal Gravitational Rosette Core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.t * 0.22);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 2 === 0 ? coreR * 1.15 : coreR * 0.52;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = `${pal.accent}24`;
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Inner incandescent singularity pearl
    const pearl = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 0.9);
    pearl.addColorStop(0, pal.ink);
    pearl.addColorStop(0.35, pal.accent);
    pearl.addColorStop(0.75, `${pal.accent2}66`);
    pearl.addColorStop(1, 'transparent');
    ctx.fillStyle = pearl;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 0.9, 0, Math.PI * 2);
    ctx.fill();

    // 5. Global Exciter Radial Shockwaves
    if (shock > 0.015) {
      for (let k = 0; k < 2; k++) {
        const rr = (1 - shock) * scale * (1.05 + k * 0.28) + coreR;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = k === 0 ? pal.accent : pal.accent2;
        ctx.globalAlpha = shock * (k === 0 ? 0.75 : 0.45);
        ctx.lineWidth = k === 0 ? 2.4 : 1.4;
        ctx.stroke();
      }
    }
    ctx.restore();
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

    // Central Monumental Armillary Orrery
    this.drawCentralOrrery(ctx, cx, cy, scale, pal, metrics);

    // Gravitational Force Filaments connecting Central Singularity to active bodies
    ctx.save();
    for (let i = 0; i < Math.min(12, points.length); i++) {
      const pt = points[i];
      const px = cx + pt.x * scale;
      const py = cy + pt.y * scale;
      const dist = Math.hypot(pt.x, pt.y);
      const col = pal.colors[i % pal.colors.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.strokeStyle = col;
      ctx.globalAlpha = Math.max(0.05, 0.22 - dist * 0.16);
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
    ctx.restore();

    // Harmonic Trigger Zones (Engraved Portals)
    for (const z of this.engine.zones) {
      const zx = cx + z.x * scale;
      const zy = cy + z.y * scale;
      const zr = z.r * scale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(zx, zy, zr, 0, Math.PI * 2);
      ctx.fillStyle = z.active ? pal.accent : pal.zoneIdle;
      if (z.active) ctx.globalAlpha = 0.26;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Double engraved portal rim
      ctx.strokeStyle = z.active ? pal.accent : editZones ? pal.accent2 : pal.brassHair;
      ctx.lineWidth = z.active || editZones ? 2.1 : 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(zx, zy, zr * 0.82, 0, Math.PI * 2);
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = z.active ? pal.ink : pal.ring;
      ctx.globalAlpha = z.active ? 0.65 : 0.45;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.ink;
      ctx.font = '600 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`+${z.noteOffset}`, zx, zy + 3.5);
      ctx.restore();
    }

    // Luminous Comet Trails across ALL active layers
    this.engine.trails.forEach((trail, idx) => {
      if (trail.length < 2) return;
      const col = pal.colors[idx % pal.colors.length];
      for (let i = 1; i < trail.length; i++) {
        const frac = i / trail.length;
        ctx.beginPath();
        ctx.moveTo(cx + trail[i - 1].x * scale, cy + trail[i - 1].y * scale);
        ctx.lineTo(cx + trail[i].x * scale, cy + trail[i].y * scale);
        ctx.strokeStyle = col;
        ctx.globalAlpha = frac * 0.62;
        ctx.lineWidth = 1.0 + frac * 2.5;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });

    // Layer 1: Articulated Multi-Link Pendulum Chains
    if (this.engine.activeLayers?.pendulum) {
      const chains = this.engine.getPendulumChains();
      chains.forEach((chain, pIdx) => {
        const col = pal.colors[pIdx % pal.colors.length];
        ctx.save();
        ctx.beginPath();
        chain.forEach((n, i) => {
          const px = cx + n.x * scale;
          const py = cy + n.y * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = pal.arm;
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // Brass pivot jewel
        const pv = chain[0];
        ctx.fillStyle = pal.accent;
        this.drawDiamond(ctx, cx + pv.x * scale, cy + pv.y * scale, 5.5, 0);

        // Articulated sculptural weights
        for (let i = 1; i < chain.length; i++) {
          const n = chain[i];
          const isTip = i === chain.length - 1;
          const px = cx + n.x * scale;
          const py = cy + n.y * scale;
          const r = isTip ? 9 : 5.5;
          ctx.beginPath();
          ctx.arc(px, py, r + 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(px, py, r * 0.38, 0, Math.PI * 2);
          ctx.fillStyle = pal.ink;
          ctx.fill();
        }
        ctx.restore();
      });
    }

    // Layer 2: Orbiting Celestial Bodies
    if (this.engine.activeLayers?.orbit) {
      this.engine.bodies.forEach((b, idx) => {
        const col = pal.colors[(idx + 1) % pal.colors.length];
        const px = cx + b.x * scale;
        const py = cy + b.y * scale;
        const rad = 7.8;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, rad + 4, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        this.drawDiamond(ctx, px, py, rad * 1.15, this.t * 1.2 + idx);
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = pal.ink;
        ctx.fill();
        ctx.restore();
      });
    }

    // Layer 3: Colliding Kinetic Particles
    if (this.engine.activeLayers?.particles) {
      this.engine.particles.forEach((pt, idx) => {
        const col = pal.colors[(idx + 3) % pal.colors.length];
        const px = cx + pt.x * scale;
        const py = cy + pt.y * scale;
        const rad = Math.max(5.0, pt.r * scale * 0.85);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, rad + 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = pal.ink;
        ctx.fill();
        ctx.restore();
      });
    }
  }
}
