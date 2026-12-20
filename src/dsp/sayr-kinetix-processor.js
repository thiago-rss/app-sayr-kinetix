/**
 * sayr-kinetix-processor.js — Sintetizador interno expressivo de preview (MPE-ready).
 */

const MAX_VOICES = 4;

class SayrKinetixProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.voices = [];
    for (let i = 0; i < MAX_VOICES; i++) {
      this.voices.push({
        active: false, id: '', baseFreq: 220, bendRatio: 1.0,
        phase: 0, modPhase: 0, env: 0, targetEnv: 0, slide: 0.3, pressure: 0.5
      });
    }
    this.masterGain = 0.28;
    this.releaseCoeff = 0.0012;
    this.port.onmessage = (ev) => this.handleMessage(ev.data);
  }

  findOrAllocVoice(id) {
    let v = this.voices.find((x) => x.id === id);
    if (v) return v;
    v = this.voices.find((x) => !x.active && x.env < 0.002) || this.voices[0];
    v.id = id;
    return v;
  }

  handleMessage(msg) {
    if (!msg) return;
    if (msg.type === 'ping') { this.port.postMessage({ type: 'pong', sampleRate }); return; }
    if (msg.type === 'noteOn') {
      const v = this.findOrAllocVoice(msg.voiceId || 'main');
      v.active = true;
      v.baseFreq = 440 * Math.pow(2, ((msg.note ?? 60) - 69) / 12);
      v.targetEnv = Math.max(0.15, Math.min(1, msg.velocity ?? 0.7));
    } else if (msg.type === 'noteOff') {
      const v = this.voices.find((x) => x.id === (msg.voiceId || 'main'));
      if (v) { v.active = false; v.targetEnv = 0; }
    } else if (msg.type === 'pitchBend') {
      const v = this.findOrAllocVoice(msg.voiceId || 'main');
      v.bendRatio = Math.pow(2, ((msg.value ?? 0) * 12) / 12);
    } else if (msg.type === 'cc' && msg.cc === 74) {
      const v = this.findOrAllocVoice(msg.voiceId || 'main');
      v.slide = Math.max(0, Math.min(1, msg.value ?? 0.3));
    } else if (msg.type === 'setRelease') {
      const sec = Math.max(0.06, Math.min(3.0, Number(msg.seconds) || 0.45));
      this.releaseCoeff = Math.min(0.02, 1 - Math.exp(-4.6 / (sec * sampleRate)));
    } else if (msg.type === 'pressure') {
      const v = this.findOrAllocVoice(msg.voiceId || 'main');
      v.pressure = Math.max(0.1, Math.min(1, msg.value ?? 0.5));
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outL = output[0];
    const outR = output[1] || outL;
    const twoPiOverSr = (2 * Math.PI) / sampleRate;

    for (let i = 0; i < outL.length; i++) {
      let sumL = 0;
      let sumR = 0;
      for (let idx = 0; idx < MAX_VOICES; idx++) {
        const v = this.voices[idx];
        v.env += (v.targetEnv - v.env) * (v.targetEnv > v.env ? 0.008 : this.releaseCoeff);
        if (v.env < 1e-4) continue;
        const freq = v.baseFreq * v.bendRatio;
        v.phase += freq * twoPiOverSr;
        if (v.phase > 6.28318530718) v.phase -= 6.28318530718;
        v.modPhase += freq * 2.0 * twoPiOverSr;
        if (v.modPhase > 6.28318530718) v.modPhase -= 6.28318530718;
        const sig = Math.sin(v.phase + Math.sin(v.modPhase) * (0.2 + v.slide * 2.4)) * v.env * (0.4 + v.pressure * 0.6);
        const pan = (idx / (MAX_VOICES - 1)) * 0.8 - 0.4;
        sumL += sig * (0.5 - pan * 0.5);
        sumR += sig * (0.5 + pan * 0.5);
      }
      outL[i] = Math.tanh(sumL * this.masterGain);
      outR[i] = Math.tanh(sumR * this.masterGain);
    }
    return true;
  }
}

registerProcessor('sayr-kinetix-processor', SayrKinetixProcessor);
