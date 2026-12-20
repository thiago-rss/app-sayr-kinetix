/**
 * physics-engine.js (v0.2) — Motor físico determinístico (dt = 1/120) com
 * zonas de disparo editáveis (criar, arrastar, remover).
 */

export const FIXED_DT = 1 / 120;

export class KinetixPhysicsEngine {
  constructor() {
    this.scene = 'pendulum';
    this.gravity = 1.0;
    this.damping = 0.9992;
    this.accumulator = 0;
    this.trails = [[], [], []];
    this.maxTrail = 70;
    this.zones = [
      { id: 'z1', x: -0.45, y: 0.2, r: 0.16, active: false, noteOffset: 0 },
      { id: 'z2', x: 0.45, y: -0.15, r: 0.16, active: false, noteOffset: 7 }
    ];
    this.nextZoneSeq = 3;
    this.dragTarget = null;
    this.dragZone = null;
    this.resetScene('pendulum');
  }

  addZone(nx, ny, noteOffset = 0, r = 0.15) {
    const z = {
      id: `z${this.nextZoneSeq++}`,
      x: clamp(nx, -0.82, 0.82),
      y: clamp(ny, -0.82, 0.82),
      r: clamp(r, 0.08, 0.28),
      active: false,
      noteOffset
    };
    this.zones.push(z);
    return z;
  }

  removeZoneNear(nx, ny) {
    const idx = this.zones.findIndex((z) => Math.hypot(z.x - nx, z.y - ny) <= z.r);
    if (idx >= 0) {
      const [removed] = this.zones.splice(idx, 1);
      return removed;
    }
    return null;
  }

  beginZoneDrag(nx, ny) {
    const found = this.zones.find((z) => Math.hypot(z.x - nx, z.y - ny) <= z.r);
    this.dragZone = found || null;
    return this.dragZone;
  }

  moveZoneDrag(nx, ny) {
    if (!this.dragZone) return;
    this.dragZone.x = clamp(nx, -0.84, 0.84);
    this.dragZone.y = clamp(ny, -0.84, 0.84);
  }

  endZoneDrag() {
    this.dragZone = null;
  }

  resetScene(sceneName = this.scene) {
    this.scene = sceneName;
    this.trails = [[], [], []];
    this.dragTarget = null;

    if (sceneName === 'pendulum') {
      this.p = { a1: Math.PI * 0.68, a2: Math.PI * 0.92, w1: 0, w2: 0, l1: 0.36, l2: 0.34, m1: 1, m2: 1 };
    } else if (sceneName === 'orbit') {
      this.bodies = [
        { x: -0.42, y: 0.0, vx: 0.0, vy: 0.85, m: 1.0 },
        { x: 0.32, y: 0.28, vx: -0.62, vy: -0.48, m: 0.9 },
        { x: 0.12, y: -0.44, vx: 0.66, vy: -0.22, m: 0.85 }
      ];
    } else {
      this.particles = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        this.particles.push({
          x: Math.cos(ang) * 0.35,
          y: Math.sin(ang) * 0.35,
          vx: Math.cos(ang + 1.2) * (0.55 + i * 0.06),
          vy: Math.sin(ang + 1.2) * (0.55 + i * 0.06),
          r: 0.055
        });
      }
    }
  }

  applyImpulse(strength = 0.8) {
    const s = clamp(Number(strength) || 0.8, 0.1, 1.5);
    if (this.scene === 'pendulum') {
      this.p.w1 = clamp(this.p.w1 + (this.p.w1 >= 0 ? 1 : -1) * 3.2 * s, -12, 12);
      this.p.w2 = clamp(this.p.w2 - 4.0 * s, -14, 14);
    } else if (this.scene === 'orbit') {
      for (const b of this.bodies) {
        b.vx = clamp(b.vx * (1 + 0.35 * s) - b.y * 0.25 * s, -2.2, 2.2);
        b.vy = clamp(b.vy * (1 + 0.35 * s) + b.x * 0.25 * s, -2.2, 2.2);
      }
    } else {
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        const ang = i * 1.05;
        pt.vx = clamp(pt.vx + Math.cos(ang) * 0.9 * s, -2.2, 2.2);
        pt.vy = clamp(pt.vy - 0.85 * s, -2.2, 2.2);
      }
    }
  }

  getPoints() {
    if (this.scene === 'pendulum') {
      const { a1, a2, l1, l2 } = this.p;
      const x1 = Math.sin(a1) * l1;
      const y1 = Math.cos(a1) * l1 - 0.12;
      const x2 = x1 + Math.sin(a2) * l2;
      const y2 = y1 + Math.cos(a2) * l2;
      return [{ x: x1, y: y1, label: 'M1' }, { x: x2, y: y2, label: 'M2' }];
    }
    if (this.scene === 'orbit') {
      return this.bodies.map((b, i) => ({ x: b.x, y: b.y, label: `B${i + 1}` }));
    }
    return this.particles.map((pt, i) => ({ x: pt.x, y: pt.y, label: `P${i + 1}` }));
  }

  beginDrag(nx, ny) {
    const pts = this.getPoints();
    let best = -1;
    let bestD = 0.16;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - nx, pts[i].y - ny);
      if (d < bestD) { bestD = d; best = i; }
    }
    this.dragTarget = best >= 0 ? best : null;
  }

  moveDrag(nx, ny) {
    if (this.dragTarget === null) return;
    const cx = clamp(nx, -0.9, 0.9);
    const cy = clamp(ny, -0.9, 0.9);
    if (this.scene === 'pendulum') {
      if (this.dragTarget === 0) {
        this.p.a1 = Math.atan2(cx, cy + 0.12);
        this.p.w1 = 0;
      } else {
        const x1 = Math.sin(this.p.a1) * this.p.l1;
        const y1 = Math.cos(this.p.a1) * this.p.l1 - 0.12;
        this.p.a2 = Math.atan2(cx - x1, cy - y1);
        this.p.w2 = 0;
      }
    } else if (this.scene === 'orbit') {
      const b = this.bodies[this.dragTarget];
      if (b) { b.x = cx; b.y = cy; b.vx *= 0.5; b.vy *= 0.5; }
    } else {
      const pt = this.particles[this.dragTarget];
      if (pt) { pt.vx = (cx - pt.x) * 8; pt.vy = (cy - pt.y) * 8; pt.x = cx; pt.y = cy; }
    }
  }

  endDrag() { this.dragTarget = null; }

  step(frameDtSec) {
    this.accumulator += Math.min(0.05, Math.max(0, frameDtSec));
    let collisionImpulse = 0;
    while (this.accumulator >= FIXED_DT) {
      collisionImpulse = Math.max(collisionImpulse, this.stepFixed(FIXED_DT));
      this.accumulator -= FIXED_DT;
    }

    const pts = this.getPoints();
    for (let i = 0; i < Math.min(3, pts.length); i++) {
      this.trails[i].push({ x: pts[i].x, y: pts[i].y });
      if (this.trails[i].length > this.maxTrail) this.trails[i].shift();
    }

    const primary = pts[pts.length - 1] || { x: 0, y: 0 };
    const zoneEvents = [];
    for (const z of this.zones) {
      let inside = false;
      for (const pt of pts) {
        if (Math.hypot(pt.x - z.x, pt.y - z.y) <= z.r) { inside = true; break; }
      }
      if (inside && !z.active) zoneEvents.push({ type: 'enter', zone: z });
      else if (!inside && z.active) zoneEvents.push({ type: 'exit', zone: z });
      z.active = inside;
    }

    return { metrics: this.computeMetrics(primary, collisionImpulse), points: pts, zoneEvents };
  }

  stepFixed(dt) {
    let collision = 0;
    if (this.scene === 'pendulum') {
      if (this.dragTarget !== null) return 0;
      const p = this.p;
      const g = 2.6 * this.gravity;
      const delta = p.a1 - p.a2;
      const denom1 = 2 * p.m1 + p.m2 - p.m2 * Math.cos(2 * delta);
      const num1 = -g * (2 * p.m1 + p.m2) * Math.sin(p.a1) - p.m2 * g * Math.sin(p.a1 - 2 * p.a2)
        - 2 * Math.sin(delta) * p.m2 * (p.w2 * p.w2 * p.l2 + p.w1 * p.w1 * p.l1 * Math.cos(delta));
      const num2 = 2 * Math.sin(delta) * (p.w1 * p.w1 * p.l1 * (p.m1 + p.m2)
        + g * (p.m1 + p.m2) * Math.cos(p.a1) + p.w2 * p.w2 * p.l2 * p.m2 * Math.cos(delta));
      p.w1 = clamp((p.w1 + (num1 / (p.l1 * denom1)) * dt) * this.damping, -14, 14);
      p.w2 = clamp((p.w2 + (num2 / (p.l2 * denom1)) * dt) * this.damping, -16, 16);
      p.a1 += p.w1 * dt;
      p.a2 += p.w2 * dt;
      return 0;
    }

    if (this.scene === 'orbit') {
      const G = 0.32 * this.gravity;
      const soft = 0.045;
      for (let i = 0; i < this.bodies.length; i++) {
        if (this.dragTarget === i) continue;
        const b = this.bodies[i];
        const r2c = b.x * b.x + b.y * b.y + soft;
        const invRc = 1 / Math.sqrt(r2c);
        let ax = (-G * 1.45 * b.x) * (invRc / r2c);
        let ay = (-G * 1.45 * b.y) * (invRc / r2c);
        for (let j = 0; j < this.bodies.length; j++) {
          if (i === j) continue;
          const o = this.bodies[j];
          const dx = o.x - b.x;
          const dy = o.y - b.y;
          const r2 = dx * dx + dy * dy + soft * 2;
          const f = (G * 0.22 * o.m) / (r2 * Math.sqrt(r2));
          ax += dx * f;
          ay += dy * f;
        }
        b.vx = clamp((b.vx + ax * dt) * this.damping, -2.5, 2.5);
        b.vy = clamp((b.vy + ay * dt) * this.damping, -2.5, 2.5);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const rad = Math.hypot(b.x, b.y);
        if (rad > 0.92) {
          b.x *= 0.92 / rad; b.y *= 0.92 / rad;
          b.vx *= -0.75; b.vy *= -0.75;
          collision = Math.max(collision, 0.7);
        }
      }
      return collision;
    }

    for (let i = 0; i < this.particles.length; i++) {
      if (this.dragTarget === i) continue;
      const pt = this.particles[i];
      pt.vy += 0.35 * this.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.9995;
      pt.vy *= 0.9995;
      const bound = 0.88 - pt.r;
      if (pt.x > bound) { pt.x = bound; pt.vx = -Math.abs(pt.vx); collision = Math.max(collision, Math.min(1, Math.abs(pt.vx))); }
      if (pt.x < -bound) { pt.x = -bound; pt.vx = Math.abs(pt.vx); collision = Math.max(collision, Math.min(1, Math.abs(pt.vx))); }
      if (pt.y > bound) { pt.y = bound; pt.vy = -Math.abs(pt.vy); collision = Math.max(collision, Math.min(1, Math.abs(pt.vy))); }
      if (pt.y < -bound) { pt.y = -bound; pt.vy = Math.abs(pt.vy); collision = Math.max(collision, Math.min(1, Math.abs(pt.vy))); }
    }

    for (let i = 0; i < this.particles.length; i++) {
      for (let j = i + 1; j < this.particles.length; j++) {
        const a = this.particles[i];
        const b = this.particles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist > 1e-5 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap; a.y -= ny * overlap;
          b.x += nx * overlap; b.y += ny * overlap;
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rel > 0) {
            a.vx -= rel * nx; a.vy -= rel * ny;
            b.vx += rel * nx; b.vy += rel * ny;
            collision = Math.max(collision, Math.min(1, rel * 0.9));
          }
        }
      }
    }
    return collision;
  }

  computeMetrics(primary, collision) {
    let speed = 0;
    if (this.scene === 'pendulum') speed = Math.min(1, (Math.abs(this.p.w1) + Math.abs(this.p.w2)) / 12);
    else if (this.scene === 'orbit') speed = Math.min(1, Math.hypot(this.bodies[0].vx, this.bodies[0].vy) / 1.8);
    else speed = Math.min(1, Math.hypot(this.particles[0].vx, this.particles[0].vy) / 1.8);

    return {
      x: clamp(primary.x * 0.5 + 0.5, 0, 1),
      y: clamp(primary.y * 0.5 + 0.5, 0, 1),
      speed,
      distCenter: clamp(Math.hypot(primary.x, primary.y), 0, 1),
      kineticEnergy: clamp(speed * speed, 0, 1),
      collision: clamp(collision, 0, 1)
    };
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
