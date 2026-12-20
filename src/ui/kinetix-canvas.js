const BODY_COLORS = ['#e5a93c', '#5bc0be', '#d972ff', '#7bd389', '#ff9f68', '#6da9ff'];

export class KinetixCanvasView {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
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
      this.engine.beginDrag(nx, ny);
    });
    this.canvas.addEventListener('pointermove', (ev) => {
      if (this.engine.dragTarget === null) return;
      const { nx, ny } = this.toNorm(ev.clientX, ev.clientY);
      this.engine.moveDrag(nx, ny);
    });
    const end = () => this.engine.endDrag();
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  draw(points, metrics) {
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

    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = Math.min(w, h) * 0.46;

    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 1.15);
    grad.addColorStop(0, `rgba(91, 192, 190, ${0.07 + metrics.kineticEnergy * 0.1})`);
    grad.addColorStop(1, 'rgba(11, 13, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.beginPath();
    ctx.arc(cx, cy, scale * 0.88, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    for (const z of this.engine.zones) {
      ctx.beginPath();
      ctx.arc(cx + z.x * scale, cy + z.y * scale, z.r * scale, 0, Math.PI * 2);
      ctx.fillStyle = z.active ? 'rgba(229, 169, 60, 0.24)' : 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = z.active ? '#e5a93c' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = z.active ? 2 : 1;
      ctx.stroke();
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
      ctx.strokeStyle = BODY_COLORS[idx % BODY_COLORS.length];
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    if (this.engine.scene === 'pendulum' && points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 0.12 * scale);
      ctx.lineTo(cx + points[0].x * scale, cy + points[0].y * scale);
      ctx.lineTo(cx + points[1].x * scale, cy + points[1].y * scale);
      ctx.strokeStyle = 'rgba(238,241,247,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    points.forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(cx + pt.x * scale, cy + pt.y * scale, 8, 0, Math.PI * 2);
      ctx.fillStyle = BODY_COLORS[idx % BODY_COLORS.length];
      ctx.fill();
    });
  }
}
