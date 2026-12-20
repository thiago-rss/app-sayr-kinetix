/**
 * kinetix-demo-presets.js — Presets de demonstração e curvas de transferência da matriz MIDI/MPE.
 */

export const TRANSFER_CURVES = [
  ['linear', 'Linear'],
  ['exp', 'Exponencial'],
  ['bipolar', 'Bipolar (Centro)'],
  ['invert', 'Invertida']
];

export function applyTransferCurve(norm01, curve = 'linear') {
  const x = Math.max(0, Math.min(1, Number(norm01) || 0));
  if (curve === 'exp') return x * x;
  if (curve === 'invert') return 1 - x;
  if (curve === 'bipolar') return Math.abs(x * 2 - 1);
  return x;
}

export const KINETIX_DEMO_PRESETS = {
  'pendulum-microtonal': {
    id: 'pendulum-microtonal',
    label: 'Demo: Pêndulo Microtonal 24-TET',
    scene: 'pendulum',
    scale: 'neutral24',
    gravity: 1.15,
    slew: 0.22,
    rateHz: 60,
    zones: [
      { id: 'z1', x: -0.42, y: 0.18, r: 0.17, active: false, noteOffset: 0 },
      { id: 'z2', x: 0.42, y: 0.15, r: 0.17, active: false, noteOffset: 7 },
      { id: 'z3', x: 0.0, y: 0.46, r: 0.15, active: false, noteOffset: 12 }
    ],
    routes: [
      { source: 'x', dest: 'pitchBend', curve: 'linear' },
      { source: 'y', dest: 'cc74', curve: 'exp' },
      { source: 'kineticEnergy', dest: 'pressure', curve: 'linear' },
      { source: 'speed', dest: 'cc1', curve: 'bipolar' }
    ]
  },
  'orbit-drone': {
    id: 'orbit-drone',
    label: 'Demo: Órbita Gravitacional (Drone)',
    scene: 'orbit',
    scale: 'pentatonic',
    gravity: 0.85,
    slew: 0.45,
    rateHz: 50,
    zones: [
      { id: 'z1', x: -0.35, y: -0.25, r: 0.20, active: false, noteOffset: 0 },
      { id: 'z2', x: 0.35, y: 0.25, r: 0.20, active: false, noteOffset: 5 }
    ],
    routes: [
      { source: 'distCenter', dest: 'cc74', curve: 'exp' },
      { source: 'x', dest: 'pitchBend', curve: 'linear' },
      { source: 'y', dest: 'pressure', curve: 'invert' },
      { source: 'collision', dest: 'note', curve: 'linear' }
    ]
  },
  'particles-percussive': {
    id: 'particles-percussive',
    label: 'Demo: Câmara Percussiva (Colisões)',
    scene: 'particles',
    scale: 'modal24',
    gravity: 1.35,
    slew: 0.12,
    rateHz: 75,
    zones: [
      { id: 'z1', x: -0.52, y: 0.42, r: 0.18, active: false, noteOffset: 0 },
      { id: 'z2', x: 0.52, y: 0.42, r: 0.18, active: false, noteOffset: 5 },
      { id: 'z3', x: -0.45, y: -0.38, r: 0.16, active: false, noteOffset: 7 },
      { id: 'z4', x: 0.45, y: -0.38, r: 0.16, active: false, noteOffset: 12 }
    ],
    routes: [
      { source: 'collision', dest: 'note', curve: 'linear' },
      { source: 'kineticEnergy', dest: 'cc74', curve: 'exp' },
      { source: 'x', dest: 'pitchBend', curve: 'bipolar' },
      { source: 'speed', dest: 'pressure', curve: 'linear' }
    ]
  }
};
