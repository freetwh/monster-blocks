'use strict';

// Reuse the same media element so a single tap can unlock later requests on mobile.
const sound = (() => {
  const voice = new Audio();
  const face = document.getElementById('actor');
  const toggle = document.getElementById('sound');
  let context;
  let muted = false;
  let generation = 0;
  const tones = new Set();
  let activeSpeech = null;

  function unlock() {
    if (muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    context ??= new AudioCtx();
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function stop() {
    generation++;
    voice.pause();
    for (const tone of tones) tone.stop();
    tones.clear();
    if (activeSpeech) {
      speechSynthesis.cancel();
      activeSpeech = null;
    }
    face.classList.remove('speaking');
  }

  function say(toy, request = false) {
    stop();
    if (muted || document.hidden) return;
    const token = generation;
    const src = assetPath('assets/voice/' + (request ? 'request-' : '') + toy.id + '.mp3');
    if (voice.getAttribute('src') !== src) voice.src = src;
    else voice.currentTime = 0;
    voice.onplaying = () => {
      if (token === generation) face.classList.add('speaking');
    };
    voice.onended = () => face.classList.remove('speaking');
    voice.play().catch(error => {
      // Browser autoplay policies may require a tap on the speech balloon first.
      if (token !== generation || error.name !== 'NotSupportedError' || !window.speechSynthesis) return;
      const read = new SpeechSynthesisUtterance(toy.name + (request ? ', please!' : '!'));
      read.lang = 'en-US';
      read.rate = .85;
      read.pitch = 1.25;
      read.onstart = () => face.classList.add('speaking');
      read.onend = read.onerror = () => {
        if (generation === token) face.classList.remove('speaking');
      };
      activeSpeech = read;
      speechSynthesis.speak(read);
    });
  }

  // Short synthetic pops, rubber squeaks, and whirring glides.
  function effect(from, to, length = .14, volume = .07, wave = 'sine') {
    if (muted || document.hidden || context?.state !== 'running') return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const t = context.currentTime;
    tones.add(osc);
    osc.onended = () => tones.delete(osc);
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, t + length);
    osc.connect(gain).connect(context.destination);
    osc.start();
    osc.stop(t + length);
  }

  function setup(onChange) {
    // User-initiated toy and replay taps start playback synchronously.
    document.addEventListener('pointerdown', unlock, {passive: true});
    document.addEventListener('keydown', unlock);
    toggle.onclick = () => {
      muted = !muted;
      toggle.setAttribute('aria-label', muted ? '打开声音' : '关闭声音');
      toggle.querySelector('use').setAttribute('href', muted ? '#mute' : '#volume');
      if (muted) stop();
      else unlock();
      onChange(muted);
    };
  }
  return {setup, say, stop, effect, get muted() { return muted; }};
})();
