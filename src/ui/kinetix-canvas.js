function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.getAttribute('data-color-scheme') === 'light';
  return {
    gold: g('--accent-gold', '#dfb86c'),
    compare: g('--accent-compare', '#7bb8de'),
    micro: g('--accent-micro', '#c8a3de'),
    ok: g('--status-ok', '#5bc994'),
    ink: g('--text-primary', '#f2eadf'),
    muted: g('--text-muted', '#bfb3a3'),
    ring: light ? 'rgba(28, 23, 18, 0.14)' : 'rgba(242, 234, 223, 0.12)',
    arm: light ? 'rgba(28, 23, 18, 0.42)' : 'rgba(242, 234, 223, 0.45)',
    zoneIdle: light ? 'rgba(28, 23, 18, 0.05)' : 'rgba(255, 255, 255, 0.04)'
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
    const scale = Math.min(rect.width, rect.height) * 0.46;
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
        if (ev.shiftKey) {
          this.engine.removeZoneNear(nx, ny);
          return;
        }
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
      if (this.engine.dragZone) {
        this.engine.moveZoneDrag(nx, ny);
        return;
      }
      if (this.engine.dragTarget !== null) {
        this.engine.moveDrag(nx, ny);
      }
    });

    const end = () => {
      this.engine.endDrag();
      this.engine.endZoneDrag();
    };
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
    const bodyColors = [pal.gold, pal.compare, pal.micro, pal.ok, pal.gold, pal.compare];
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = Math.min(w, h) * 0.46;
    const editZones = this.isZoneEditMode();

    const breathe = 0.5 + 0.5 * Math.sin(this.t * 0.9);
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 1.15);
    grad.addColorStop(0, pal.compare);
    grad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalAlpha = 0.06 + metrics.kineticEnergy * 0.09 + breathe * 0.02;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Astrolabe outer compass ring
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 0.88, 0, Math.PI * 2);
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * scale * 0.85, cy + Math.sin(a) * scale * 0.85);
      ctx.lineTo(cx + Math.cos(a) * scale * 0.91, cy + Math.sin(a) * scale * 0.91);
      ctx.stroke();
    }

    for (const z of this.engine.zones) {
      const zx = cx + z.x * scale;
      const zy = cy + z.y * scale;
      ctx.beginPath();
      ctx.arc(zx, zy, z.r * scale, 0, Math.PI * 2);
      ctx.save();
      ctx.fillStyle = z.active ? pal.gold : pal.zoneIdle;
      if (z.active) ctx.globalAlpha = 0.24;
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = z.active ? pal.gold : editZones ? pal.compare : pal.ring;
      ctx.lineWidth = z.active || editZones ? 2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = pal.ink;
      ctx.font = '10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+${z.noteOffset}`, zx, zy + 3);
    }

    this.engine.trails.forEach((trail, idx) => {
      if (trail.length < 2) return;
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const px = cx + trail[i].x * scale;
        const py = cy + trail[i].y * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = bodyColors[idx % bodyColors.length];
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    if (this.engine.scene === 'pendulum' && points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 0.12 * scale);
      ctx.lineTo(cx + points[0].x * scale, cy + points[0].y * scale);
      ctx.lineTo(cx + points[1].x * scale, cy + points[1].y * scale);
      ctx.strokeStyle = pal.arm;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    points.forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(cx + pt.x * scale, cy + pt.y * scale, 8, 0, Math.PI * 2);
      ctx.fillStyle = bodyColors[idx % bodyColors.length];
      ctx.fill();
    });
  }
}
