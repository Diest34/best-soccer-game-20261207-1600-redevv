// EMBER CUP — Dawn Derby. Synthesised sound, WebAudio only, no audio files.
// Every effect is a few oscillators or a noise burst through a gain envelope.
// Mute toggles everything; the audio context starts on the first user gesture.
export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo, when = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, when = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ac.createGain();
    const t0 = ac.currentTime + when;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    click() { tone(660, 0.07, 'triangle', 0.12, 520); },
    kick() { noise(0.09, 0.22, 700); tone(140, 0.1, 'sine', 0.22, 70); },
    pass() { noise(0.06, 0.14, 1100); tone(320, 0.08, 'triangle', 0.1, 420); },
    steal() { noise(0.08, 0.16, 900); },
    whistle() {
      tone(2300, 0.28, 'square', 0.07);
      tone(2300, 0.28, 'square', 0.07, undefined, 0.36);
      tone(2300, 0.55, 'square', 0.07, undefined, 0.72);
    },
    goal() {
      noise(1.4, 0.22, 1600);
      tone(523, 0.16, 'triangle', 0.16);
      tone(659, 0.16, 'triangle', 0.16, undefined, 0.12);
      tone(784, 0.3, 'triangle', 0.18, undefined, 0.24);
      tone(1047, 0.4, 'triangle', 0.14, undefined, 0.4);
    },
    fullTime() {
      tone(2300, 0.25, 'square', 0.07);
      tone(2300, 0.25, 'square', 0.07, undefined, 0.32);
      tone(2300, 0.7, 'square', 0.07, undefined, 0.64);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
