/* Caso Fechado — efeitos sonoros sintetizados (WebAudio, sem arquivos) */
(function (root) {
  'use strict';
  const CF = (root.CF = root.CF || {});
  let ctx = null;
  const ac = () => {
    if (!ctx) {
      const A = root.AudioContext || root.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  function tone(freq, dur, { type = 'sine', vol = 0.12, delay = 0, slide = 0 } = {}) {
    const c = ac();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  CF.Sound = {
    enabled: true,
    play(name) {
      if (!this.enabled) return;
      try {
        switch (name) {
          case 'select': tone(660, 0.06, { type: 'triangle', vol: 0.06 }); break;
          case 'place': tone(420, 0.09, { type: 'triangle', vol: 0.12, slide: 1.4 }); break;
          case 'remove': tone(380, 0.08, { type: 'triangle', vol: 0.08, slide: 0.6 }); break;
          case 'note': tone(900, 0.04, { type: 'square', vol: 0.03 }); break;
          case 'error': tone(140, 0.22, { type: 'sawtooth', vol: 0.07, slide: 0.7 }); break;
          case 'hint': [523, 784].forEach((f, i) => tone(f, 0.18, { type: 'sine', vol: 0.09, delay: i * 0.09 })); break;
          case 'solved': [392, 494, 587, 784].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.1, delay: i * 0.1 })); break;
          case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.11, delay: i * 0.11 })); break;
          case 'wrong': [330, 247, 196].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', vol: 0.06, delay: i * 0.15 })); break;
          case 'stamp': tone(90, 0.25, { type: 'square', vol: 0.12, slide: 0.5 }); break;
        }
      } catch (e) { /* sem som */ }
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
