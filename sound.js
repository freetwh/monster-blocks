'use strict';

// Reuse the same media element so a single tap can unlock later requests on mobile.
const sound = (() => {
  const voice = new Audio();
  const face = document.getElementById('actor');
  const toggle = document.getElementById('sound');
  let context;
  let muted = false;
  let cancelVoice;
  let unlocked = false;
  let interacted = false;
  const clips = new Map();
  const loading = new Map();
  let pending = new Set();
  const pathFor = id => assetPath('assets/voice/' + id + '.mp3');
  const tones = new Set();

  // Keep the short MP3s compressed. The same mobile player can then use each
  // local URL without another network request, even when revisiting a tray.
  function load(id) {
    pending.delete(id);
    if (clips.has(id)) return Promise.resolve(clips.get(id));
    if (loading.has(id)) return loading.get(id);
    const path = pathFor(id);
    if (path.startsWith('data:') || location.protocol === 'file:') {
      clips.set(id, path);
      return Promise.resolve(path);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    // Use the same request mode as the same-origin preload links. WebKit
    // otherwise fetches both opening clips twice.
    const task = fetch(path, {mode: 'no-cors', credentials: 'include', signal: controller.signal})
      .then(response => {
        if (!response.ok) throw new Error('Voice unavailable');
        return response.blob();
      })
      .then(blob => {
        const url = URL.createObjectURL(blob);
        clips.set(id, url);
        return url;
      })
      .catch(() => null) // A later tap can retry a failed download.
      .finally(() => {
        clearTimeout(timeout);
        loading.delete(id);
        // A reload may cancel fetches before pagehide. Only continue preloading
        // if this page gets another frame.
        requestAnimationFrame(pump);
      });
    loading.set(id, task);
    return task;
  }

  // Limit background traffic. A clip needed now can skip the queue.
  function pump() {
    while (pending.size && loading.size < 3) {
      load(pending.values().next().value);
    }
  }

  function preload(ids) {
    // Prioritize the visible tray if the child flips pages mid-download.
    pending = new Set([...ids, ...pending].filter(id => !clips.has(id) && !loading.has(id)));
    pump();
  }

  function unlock() {
    interacted = true;
    if (muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    context ??= new AudioCtx();
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function stop() {
    cancelVoice?.();
    for (const tone of tones) tone.stop();
    tones.clear();
  }

  // Manual taps replace the current voice. Automatic transitions wait on the
  // returned promise, including a short breath after a natural ending.
  function say(toy, request = false, onStart) {
    stop();
    if (muted || document.hidden) return Promise.resolve();
    const id = (request ? 'request-' : '') + toy.id;
    return new Promise(resolve => {
      let timer, speech, started = false;
      const active = () => cancelVoice === cancel;
      function finish(ended = false) {
        if (!active()) return;
        cancelVoice = null;
        clearTimeout(timer);
        voice.onended = voice.onerror = null;
        if (!voice.paused) voice.pause();
        if (speech && !ended) speechSynthesis.cancel();
        face.classList.remove('speaking');
        if (ended) setTimeout(resolve, 160);
        else resolve();
      }
      const cancel = () => finish();
      cancelVoice = cancel;
      function playing() {
        if (!active() || started) return;
        started = true;
        clearTimeout(timer);
        timer = setTimeout(cancel, 6000);
        face.classList.add('speaking');
        onStart?.();
      }
      function fallback() {
        if (!active() || speech) return;
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return cancel();
        clearTimeout(timer);
        timer = setTimeout(cancel, 3000);
        speech = new SpeechSynthesisUtterance(toy.name + (request ? ', please!' : '!'));
        speech.lang = 'en-US';
        speech.rate = .85;
        speech.pitch = 1.25;
        speech.onstart = playing;
        speech.onend = () => finish(true);
        speech.onerror = cancel;
        speechSynthesis.speak(speech);
      }
      function play(src) {
        if (!active()) return;
        if (!src) return fallback();
        // Cached recordings need no network grace period if the player stalls.
        if (clips.has(id)) {
          clearTimeout(timer);
          timer = setTimeout(cancel, 1800);
        }
        if (voice.getAttribute('src') !== src) voice.src = src;
        else voice.currentTime = 0;
        voice.onended = () => { if (voice.ended) finish(true); };
        voice.onerror = () => { if (voice.error) fallback(); };
        voice.play().then(() => {
          if (!active()) return;
          unlocked = true;
          playing();
        }, error => {
          if (speech) return;
          if (error.name === 'NotSupportedError') fallback();
          else cancel(); // Autoplay blocked or explicitly interrupted.
        });
      }
      // Even a stalled connection or a missing media event must release the turn.
      timer = setTimeout(cancel, 4500);
      if (clips.has(id)) play(clips.get(id));
      else if (interacted && !unlocked) {
        // iOS needs play() inside the first user gesture, even on a cold cache.
        play(pathFor(id));
      } else load(id).then(play);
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
  return {setup, say, stop, effect, preload, prepare: load, get muted() { return muted; }};
})();
