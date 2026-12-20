import { MidiMpeBus } from './core/midi-mpe-bus.js';
import { triggerBlobDownload } from './core/file-download.js';
import { KinetixPhysicsEngine } from './dsp/physics-engine.js';
import { KinetixCanvasView } from './ui/kinetix-canvas.js';

const APP_SLUG = 'sayr-kinetix';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[SW] Registro falhou:', err);
    });
  });
}

const SCALES = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  pentatonic: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  modal: [0, 1, 4, 5, 7, 8, 10]
};

const SOURCES = [
  ['x', 'Posição X'],
  ['y', 'Posição Y'],
  ['speed', 'Velocidade'],
  ['distCenter', 'Distância ao Centro'],
  ['kineticEnergy', 'Energia Cinética'],
  ['collision', 'Colisão']
];

const DESTS = [
  ['pitchBend', 'Pitch Bend 14-bit'],
  ['cc74', 'CC 74 (Slide)'],
  ['pressure', 'Channel Pressure'],
  ['cc1', 'CC 1 (Mod Wheel)'],
  ['note', 'Note Trigger']
];

const state = {
  scale: 'pentatonic',
  slew: 0.25,
  rateHz: 60,
  routes: [
    { source: 'x', dest: 'pitchBend' },
    { source: 'y', dest: 'cc74' },
    { source: 'kineticEnergy', dest: 'pressure' },
    { source: 'collision', dest: 'note' }
  ],
  smoothed: { x: 0.5, y: 0.5, speed: 0, distCenter: 0, kineticEnergy: 0, collision: 0 }
};

let audioCtx = null;
let workletNode = null;
let lastFrameMs = performance.now();
let lastCollisionNoteMs = 0;

const engine = new KinetixPhysicsEngine();
const canvasView = new KinetixCanvasView(document.getElementById('primary-canvas'), engine);

const elBadge = document.getElementById('midi-badge');
const btnAudio = document.getElementById('btn-audio-toggle');
const btnExport = document.getElementById('btn-export');
const btnReset = document.getElementById('btn-reset-scene');
const selScene = document.getElementById('sel-scene');
const selMidiOut = document.getElementById('sel-midi-out');
const selScale = document.getElementById('sel-scale');
const inpPatch = document.getElementById('inp-patch-file');
const rngGrav = document.getElementById('rng-grav');
const rngSlew = document.getElementById('rng-slew');
const rngRate = document.getElementById('rng-rate');
const valGrav = document.getElementById('val-grav');
const valSlew = document.getElementById('val-slew');
const valRate = document.getElementById('val-rate');
const matrixRowsEl = document.getElementById('matrix-rows');

const midiBus = new MidiMpeBus({
  throttleHz: state.rateHz,
  onFallbackMessage: (meta) => workletNode?.port.postMessage(meta),
  onStateChange: ({ available, outputs }) => {
    selMidiOut.replaceChildren();
    const fallbackOpt = document.createElement('option');
    fallbackOpt.value = '';
    fallbackOpt.textContent = 'Synth Interno (Fallback)';
    selMidiOut.appendChild(fallbackOpt);
    for (const o of outputs) {
      const opt = document.createElement('option');
      opt.value = o.id;
      opt.textContent = o.name;
      selMidiOut.appendChild(opt);
    }
    elBadge.textContent = available && outputs.length > 0 ? `MIDI: ${outputs.length} porta(s)` : 'Preview Interno';
  }
});

midiBus.init();

function quantizeMidiNote(norm01, baseNote = 48) {
  const degrees = SCALES[state.scale] || SCALES.chromatic;
  const totalSteps = degrees.length * 2;
  const idx = Math.max(0, Math.min(totalSteps - 1, Math.floor(norm01 * totalSteps)));
  return baseNote + Math.floor(idx / degrees.length) * 12 + degrees[idx % degrees.length];
}

function buildMatrixUI() {
  matrixRowsEl.replaceChildren();
  state.routes.forEach((route, idx) => {
    const row = document.createElement('div');
    row.className = 'matrix-row';

    const selSrc = document.createElement('select');
    selSrc.setAttribute('aria-label', `Fonte física ${idx + 1}`);
    for (const [val, label] of SOURCES) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      if (route.source === val) opt.selected = true;
      selSrc.appendChild(opt);
    }
    selSrc.addEventListener('change', () => { route.source = selSrc.value; });

    const arrow = document.createElement('span');
    arrow.textContent = '→';

    const selDst = document.createElement('select');
    selDst.setAttribute('aria-label', `Destino MIDI ${idx + 1}`);
    for (const [val, label] of DESTS) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      if (route.dest === val) opt.selected = true;
      selDst.appendChild(opt);
    }
    selDst.addEventListener('change', () => { route.dest = selDst.value; });

    row.append(selSrc, arrow, selDst);
    matrixRowsEl.appendChild(row);
  });
}

async function toggleAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext({ latencyHint: 'interactive' });
    await audioCtx.audioWorklet.addModule('./src/dsp/sayr-kinetix-processor.js');
    workletNode = new AudioWorkletNode(audioCtx, 'sayr-kinetix-processor', {
      numberOfOutputs: 1,
      outputChannelCount: [2]
    });
    workletNode.connect(audioCtx.destination);
    midiBus.sendNoteOn('drone', quantizeMidiNote(0.5, 48), 0.55);
    btnAudio.textContent = 'Pausar Áudio';
    return;
  }
  if (audioCtx.state === 'running') {
    await audioCtx.suspend();
    btnAudio.textContent = 'Retomar Áudio';
  } else {
    await audioCtx.resume();
    btnAudio.textContent = 'Pausar Áudio';
  }
}

function tick(nowMs) {
  const dt = (nowMs - lastFrameMs) / 1000;
  lastFrameMs = nowMs;

  const { metrics, points, zoneEvents } = engine.step(dt);
  canvasView.draw(points, metrics);

  const alpha = 1 - state.slew * 0.9;
  for (const key of Object.keys(metrics)) {
    state.smoothed[key] += (metrics[key] - state.smoothed[key]) * alpha;
  }

  for (const ev of zoneEvents) {
    const note = quantizeMidiNote(state.smoothed.x, 48 + ev.zone.noteOffset);
    if (ev.type === 'enter') midiBus.sendNoteOn(ev.zone.id, note, 0.78);
    else midiBus.sendNoteOff(ev.zone.id, note);
  }

  for (const route of state.routes) {
    const val = state.smoothed[route.source] ?? 0;
    if (route.dest === 'pitchBend') midiBus.sendPitchBend('drone', val * 2 - 1, nowMs);
    else if (route.dest === 'cc74') midiBus.sendSlide('drone', val, nowMs);
    else if (route.dest === 'pressure') midiBus.sendChannelPressure('drone', val, nowMs);
    else if (route.dest === 'cc1') midiBus.sendCC('drone', 1, val, nowMs);
    else if (route.dest === 'note' && metrics.collision > 0.25 && nowMs - lastCollisionNoteMs > 160) {
      lastCollisionNoteMs = nowMs;
      const n = quantizeMidiNote(state.smoothed.y, 52);
      midiBus.sendNoteOn('col', n, Math.min(1, metrics.collision + 0.25));
      setTimeout(() => midiBus.sendNoteOff('col', n), 140);
    }
  }

  requestAnimationFrame(tick);
}

btnAudio.addEventListener('click', toggleAudio);
selScene.addEventListener('change', () => engine.resetScene(selScene.value));
btnReset.addEventListener('click', () => engine.resetScene(selScene.value));
selMidiOut.addEventListener('change', () => midiBus.selectOutput(selMidiOut.value));
selScale.addEventListener('change', () => { state.scale = selScale.value; });

rngGrav.addEventListener('input', () => { engine.gravity = Number(rngGrav.value); valGrav.textContent = engine.gravity.toFixed(2); });
rngSlew.addEventListener('input', () => { state.slew = Number(rngSlew.value); valSlew.textContent = state.slew.toFixed(2); });
rngRate.addEventListener('input', () => { state.rateHz = Number(rngRate.value); valRate.textContent = `${state.rateHz} Hz`; midiBus.setThrottleHz(state.rateHz); });

btnExport.addEventListener('click', () => {
  const patch = {
    schema: 'sayrpack/v3',
    app: APP_SLUG,
    scene: engine.scene,
    gravity: engine.gravity,
    scale: state.scale,
    slew: state.slew,
    rateHz: state.rateHz,
    routes: state.routes
  };
  triggerBlobDownload(new Blob([JSON.stringify(patch, null, 2)], { type: 'application/json' }), 'sayr-kinetix-patch.sayrpack');
});

inpPatch.addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed.scene) { selScene.value = parsed.scene; engine.resetScene(parsed.scene); }
    if (typeof parsed.gravity === 'number') { engine.gravity = parsed.gravity; rngGrav.value = String(parsed.gravity); valGrav.textContent = parsed.gravity.toFixed(2); }
    if (parsed.scale && SCALES[parsed.scale]) { state.scale = parsed.scale; selScale.value = parsed.scale; }
    if (typeof parsed.slew === 'number') { state.slew = parsed.slew; rngSlew.value = String(parsed.slew); valSlew.textContent = parsed.slew.toFixed(2); }
    if (typeof parsed.rateHz === 'number') { state.rateHz = parsed.rateHz; rngRate.value = String(parsed.rateHz); valRate.textContent = `${parsed.rateHz} Hz`; midiBus.setThrottleHz(parsed.rateHz); }
    if (Array.isArray(parsed.routes) && parsed.routes.length > 0) { state.routes = parsed.routes.slice(0, 4); buildMatrixUI(); }
  } catch {
    elBadge.textContent = 'Patch inválido';
  }
  inpPatch.value = '';
});

buildMatrixUI();
requestAnimationFrame(tick);
console.info(`[${APP_SLUG}] standalone pronto.`);
