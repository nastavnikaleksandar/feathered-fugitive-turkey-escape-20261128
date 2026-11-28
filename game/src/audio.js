// audio.js - all sound is synthesised at runtime with the Web Audio API (no samples, no files).
// One job: own the AudioContext and voice every effect and the gentle looping tune.
import { makeRng } from './rng.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  const rng = makeRng(0xbeefcafe);

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.0;
      musicGain.connect(master);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  // A short pitched blip with an exponential decay envelope.
  function blip(freq, dur, type, gain, slideTo) {
    if (!ensure() || muted) return;
    const t = now();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.3, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // A filtered noise burst for rustles, thuds and whooshes.
  function noise(dur, gain, filterFreq, type) {
    if (!ensure() || muted) return;
    const t = now();
    const frames = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (rng() * 2 - 1) * (1 - i / frames);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const g = ctx.createGain();
    g.gain.value = gain || 0.3;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  const SFX = {
    dash() { noise(0.22, 0.25, 1600, 'highpass'); blip(320, 0.16, 'triangle', 0.12, 520); },
    corn() { blip(880, 0.09, 'square', 0.16); blip(1320, 0.12, 'square', 0.12); },
    golden() { blip(660, 0.1, 'square', 0.16); blip(990, 0.1, 'square', 0.14); blip(1480, 0.18, 'square', 0.12); },
    hit() { noise(0.28, 0.4, 500, 'lowpass'); blip(140, 0.3, 'sawtooth', 0.22, 60); },
    spotted() { blip(520, 0.1, 'square', 0.18); blip(700, 0.12, 'square', 0.16); },
    hide() { noise(0.3, 0.22, 2400, 'bandpass'); },
    unhide() { noise(0.2, 0.18, 1800, 'bandpass'); },
    caught() { blip(400, 0.2, 'sawtooth', 0.2, 200); blip(220, 0.5, 'sawtooth', 0.22, 70); },
    escaped() { blip(523, 0.14, 'triangle', 0.2); blip(659, 0.14, 'triangle', 0.2); blip(784, 0.16, 'triangle', 0.2); blip(1047, 0.3, 'triangle', 0.2); },
    click() { blip(600, 0.06, 'square', 0.14); },
    stage() { blip(392, 0.12, 'triangle', 0.16); blip(523, 0.16, 'triangle', 0.16); },
    tick() { blip(1200, 0.03, 'square', 0.06); },
  };

  function play(name) {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    const fn = SFX[name];
    if (fn) fn();
  }

  // A slow, warm four-note arpeggio in a minor key; original and quiet.
  const MELODY = [220, 262, 330, 294, 220, 196, 262, 330];
  const BASS = [110, 110, 98, 98];
  function scheduleMusic() {
    if (!ctx || muted) return;
    const t = now();
    const note = MELODY[musicStep % MELODY.length];
    const bass = BASS[Math.floor(musicStep / 2) % BASS.length];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = note;
    osc.connect(g);
    g.connect(musicGain);
    osc.start(t);
    osc.stop(t + 0.65);
    if (musicStep % 2 === 0) {
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.06, t + 0.05);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      const b = ctx.createOscillator();
      b.type = 'sine';
      b.frequency.value = bass;
      b.connect(bg);
      bg.connect(musicGain);
      b.start(t);
      b.stop(t + 0.95);
    }
    musicStep += 1;
  }

  function startMusic() {
    if (!ensure() || musicTimer) return;
    musicGain.gain.cancelScheduledValues(now());
    musicGain.gain.linearRampToValueAtTime(muted ? 0 : 1, now() + 0.6);
    musicTimer = setInterval(scheduleMusic, 480);
  }

  function setMuted(value) {
    muted = value;
    if (musicGain) musicGain.gain.linearRampToValueAtTime(muted ? 0 : 1, now() + 0.2);
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function dispose() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    if (ctx) ctx.close();
    ctx = null;
  }

  return { play, startMusic, toggleMute, setMuted, isMuted, dispose, ensure };
}