/**
 * physics-engine.js (v1.3.0) — Motor físico determinístico (dt = 1/120) com
 * pêndulos múltiplos e desdobramentos (1–4 pêndulos × 2–5 elos), órbitas (1–8),
 * partículas (2–24) e zonas de disparo editáveis.
 */

export const FIXED_DT = 1 / 120;

export class KinetixPhysicsEngine {
  constructor() {
    this.scene = 'pendulum';
    this.gravity = 1.0;
    this.damping = 0.9992;
    this.pendulumCount = 1;
    this.pendulumLinks = 2;
    this.orbitCount = 3;
    this.particleCount = 6;
    this.accumulator = 0;
    this.trails = [];
    this.maxTrail = 72;
    this.zones = [
      { id: 'z1', x: -0.45, y: 0.2, r: 0.16, active: false, noteOffset: 0 },
      { id: 'z2', x: 0.45, y: -0.15, r: 0.16, active: false, noteOffset: 7 }
    ];
    this.nextZoneSeq = 3;
    this.dragTarget = null;
    this.dragZone = null;
    this.resetScene('pendulum');
  }

  setPopulation({ pendulumCount, pendulumLinks, orbitCount, particleCount } = {}) {
    if (typeof pendulumCount === 'number') this.pendulumCount = clamp(Math.round(pendulumCount), 1, 4);
    if (typeof pendulumLinks === 'number') this.pendulumLinks = clamp(Math.round(pendulumLinks), 2, 5);
    if (typeof orbitCount === 'number') this.orbitCount = clamp(Math.round(orbitCount), 1, 8);
    if (typeof particleCount === 'number') this.particleCount = clamp(Math.round(particleCount), 2, 24);
    this.resetScene(this.scene);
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
    if (idx >= 0) return this.zones.splice(idx, 1)[0];
    return null;
  }

  beginZoneDrag(nx, ny) {
    this.dragZone = this.zones.find((z) => Math.hypot(z.x - nx, z.y - ny) <= z.r) || null;
    return this.dragZone;
  }

  moveZoneDrag(nx, ny) {
    if (!this.dragZone) return;
    this.dragZone.x = clamp(nx, -0.84, 0.84);
    this.dragZone.y = clamp(ny, -0.84, 0.84);
  }

  endZoneDrag() { this.dragZone = null; }

  resetScene(sceneName = this.scene) {
    this.scene = sceneName;
    this.dragTarget = null;

    if (sceneName === 'pendulum') {
      this.pendulums = [];
      const nP = this.pendulumCount;
      const nL = this.pendulumLinks;
      const segLen = Math.min(0.36, 0.72 / nL);
      for (let pIdx = 0; pIdx < nP; pIdx++) {
        const pivotX = nP === 1 ? 0 : ((pIdx / (nP - 1)) - 0.5) * 0.62;
        const pivotY = -0.18;
        const angles = [];
        const omegas = [];
        const lengths = [];
        for (let l = 0; l < nL; l++) {
          angles.push(Math.PI * (0.62 + pIdx * 0.14 + l * 0.22));
          omegas.push(0);
          lengths.push(segLen * (1 - l * 0.06));
        }
        this.pendulums.push({ pivotX, pivotY, angles, omegas, lengths });
      }
      // Backward-compatible alias for unit tests
      this.p = {
        get a1() { return this._ref.angles[0]; },
        set a1(v) { this._ref.angles[0] = v; },
        get a2() { return this._ref.angles[1] ?? 0; },
        set a2(v) { if (this._ref.angles.length > 1) this._ref.angles[1] = v; },
        get w1() { return this._ref.omegas[0]; },
        set w1(v) { this._ref.omegas[0] = v; },
        get w2() { return this._ref.omegas[1] ?? 0; },
        set w2(v) { if (this._ref.omegas.length > 1) this._ref.omegas[1] = v; },
        _ref: this.pendulums[0]
      };
      this.trails = Array.from({ length: nP }, () => []);
    } else if (sceneName === 'orbit') {
      this.bodies = [];
      const nO = this.orbitCount;
      for (let i = 0; i < nO; i++) {
        const ang = (i / nO) * Math.PI * 2 + 0.35;
        const rad = 0.26 + ((i % 4) / 3) * 0.42;
        const speed = Math.sqrt(0.46 / Math.max(0.18, rad));
        const dir = i % 2 === 0 ? 1 : -1;
        this.bodies.push({
          x: Math.cos(ang) * rad,
          y: Math.sin(ang) * rad,
          vx: -Math.sin(ang) * speed * dir,
          vy: Math.cos(ang) * speed * dir,
          m: 0.75 + (i % 3) * 0.18
        });
      }
      this.trails = Array.from({ length: nO }, () => []);
    } else {
      this.particles = [];
      const nPt = this.particleCount;
      const radSize = clamp(0.062 - nPt * 0.0012, 0.028, 0.058);
      for (let i = 0; i < nPt; i++) {
        const ang = (i / nPt) * Math.PI * 2;
        const ring = 0.22 + (i % 3) * 0.16;
        this.particles.push({
          x: Math.cos(ang) * ring,
          y: Math.sin(ang) * ring,
          vx: Math.cos(ang + 1.25) * (0.48 + (i % 5) * 0.08),
          vy: Math.sin(ang + 1.25) * (0.48 + (i % 5) * 0.08),
          r: radSize
        });
      }
      this.trails = Array.from({ length: Math.min(8, nPt) }, () => []);
    }
  }

  applyImpulse(strength = 0.8) {
    const s = clamp(Number(strength) || 0.8, 0.1, 1.5);
    if (this.scene === 'pendulum') {
      for (let pIdx = 0; pIdx < this.pendulums.length; pIdx++) {
        const p = this.pendulums[pIdx];
        for (let l = 0; l < p.omegas.length; l++) {
          const sign = (l + pIdx) % 2 === 0 ? 1 : -1;
          p.omegas[l] = clamp(p.omegas[l] + sign * (3.0 + l * 0.8) * s, -14, 14);
        }
      }
    } else if (this.scene === 'orbit') {
      for (const b of this.bodies) {
        b.vx = clamp(b.vx * (1 + 0.32 * s) - b.y * 0.25 * s, -2.3, 2.3);
        b.vy = clamp(b.vy * (1 + 0.32 * s) + b.x * 0.25 * s, -2.3, 2.3);
      }
    } else {
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        const ang = i * 1.15;
        pt.vx = clamp(pt.vx + Math.cos(ang) * 0.9 * s, -2.2, 2.2);
        pt.vy = clamp(pt.vy - 0.85 * s, -2.2, 2.2);
      }
    }
  }

  getPendulumChains() {
    if (this.scene !== 'pendulum') return [];
    return this.pendulums.map((p, pIdx) => {
      const nodes = [{ x: p.pivotX, y: p.pivotY, isPivot: true }];
      let x = p.pivotX;
      let y = p.pivotY;
      for (let l = 0; l < p.angles.length; l++) {
        x += Math.sin(p.angles[l]) * p.lengths[l];
        y += Math.cos(p.angles[l]) * p.lengths[l];
        nodes.push({ x, y, label: `P${pIdx + 1}.${l + 1}`, pIdx, linkIdx: l });
      }
      return nodes;
    });
  }

  getPoints() {
    if (this.scene === 'pendulum') {
      const pts = [];
      for (const chain of this.getPendulumChains()) {
        for (let i = 1; i < chain.length; i++) pts.push(chain[i]);
      }
      return pts;
    }
    if (this.scene === 'orbit') {
      return this.bodies.map((b, i) => ({ x: b.x, y: b.y, label: `B${i + 1}` }));
    }
    return this.particles.map((pt, i) => ({ x: pt.x, y: pt.y, label: `P${i + 1}`, r: pt.r }));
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
      const pts = this.getPoints();
      const target = pts[this.dragTarget];
      if (!target) return;
      const p = this.pendulums[target.pIdx];
      let px = p.pivotX;
      let py = p.pivotY;
      for (let l = 0; l < target.linkIdx; l++) {
        px += Math.sin(p.angles[l]) * p.lengths[l];
        py += Math.cos(p.angles[l]) * p.lengths[l];
      }
      p.angles[target.linkIdx] = Math.atan2(cx - px, cy - py);
      p.omegas[target.linkIdx] = 0;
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
    if (this.scene === 'pendulum') {
      const chains = this.getPendulumChains();
      chains.forEach((chain, idx) => {
        const tip = chain[chain.length - 1];
        if (!this.trails[idx]) this.trails[idx] = [];
        this.trails[idx].push({ x: tip.x, y: tip.y });
        if (this.trails[idx].length > this.maxTrail) this.trails[idx].shift();
      });
    } else {
      for (let i = 0; i < Math.min(this.trails.length, pts.length); i++) {
        this.trails[i].push({ x: pts[i].x, y: pts[i].y });
        if (this.trails[i].length > this.maxTrail) this.trails[i].shift();
      }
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
      const g = 2.8 * this.gravity;
      for (const p of this.pendulums) {
        const n = p.angles.length;
        for (let l = 0; l < n; l++) {
          const gravTorque = -(g / Math.max(0.12, p.lengths[l])) * Math.sin(p.angles[l]);
          let couple = 0;
          if (l > 0) {
            const dPrev = p.angles[l - 1] - p.angles[l];
            couple += 1.65 * Math.sin(dPrev) * (p.omegas[l - 1] * p.omegas[l - 1] * 0.22 + 0.65);
          }
          if (l < n - 1) {
            const dNext = p.angles[l + 1] - p.angles[l];
            couple += 1.25 * Math.sin(dNext) * (p.omegas[l + 1] * p.omegas[l + 1] * 0.18 + 0.45);
          }
          p.omegas[l] = clamp((p.omegas[l] + (gravTorque + couple) * dt) * this.damping, -14, 14);
        }
        for (let l = 0; l < n; l++) p.angles[l] += p.omegas[l] * dt;
      }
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
          const f = (G * 0.18 * o.m) / (r2 * Math.sqrt(r2));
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
    if (this.scene === 'pendulum' && this.pendulums[0]) {
      const p = this.pendulums[0];
      speed = Math.min(1, p.omegas.reduce((acc, w) => acc + Math.abs(w), 0) / (6 * p.omegas.length));
    } else if (this.scene === 'orbit' && this.bodies[0]) {
      speed = Math.min(1, Math.hypot(this.bodies[0].vx, this.bodies[0].vy) / 1.8);
    } else if (this.particles[0]) {
      speed = Math.min(1, Math.hypot(this.particles[0].vx, this.particles[0].vy) / 1.8);
    }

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
