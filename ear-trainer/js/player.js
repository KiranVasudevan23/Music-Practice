// Plays notes through the speakers using the browser's built-in Web Audio.
(function (root) {
  let ctx, output;
  let playing = [];       // sounds that can still be heard
  let timers = [];        // screen updates waiting for their moment
  const cache = new Map(); // finished notes, so each is only built once

  function create() {
    if (!ctx) {
      // On newer iPhones, this lets the app be heard in silent mode.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      ctx = new AudioContext();
      output = ctx.createDynamicsCompressor(); // stops big chords from distorting
      output.threshold.value = -10;
      output.connect(ctx.destination);
    }
  }
  function setup() {
    create();
    if (ctx.state !== 'running') ctx.resume();
  }

  function noteBuffer(instrument, midi) {
    const key = instrument + midi;
    if (!cache.has(key)) {
      const samples = Synth[instrument](midi, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      cache.set(key, buffer);
    }
    return cache.get(key);
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    for (const { source, gain, fade = 0.02 } of playing) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, fade);
      source.stop(ctx.currentTime + fade * 7.5);
    }
    playing = [];
  }

  // steps: [{ notes: [60, 64, 67], length: seconds, tag: 'any label' }], played in order.
  // onStep(tag) is called as each step starts, and onStep(null) at the end.
  function play(instrument, steps, onStep = () => {}) {
    setup();
    stop();
    for (const step of steps) step.notes.forEach(midi => noteBuffer(instrument, midi));
    const start = ctx.currentTime + 0.06;
    let offset = 0;
    for (const { notes, length, tag } of steps) {
      // Chords get a little quieter per note so they match single notes.
      const level = 1 / Math.sqrt(notes.length);
      notes.forEach((midi, i) => {
        const strum = instrument === 'guitar' ? i * 0.018 : 0;
        const at = start + offset + strum;
        const source = ctx.createBufferSource();
        source.buffer = noteBuffer(instrument, midi);
        const gain = ctx.createGain();
        gain.gain.value = level;
        gain.gain.setValueAtTime(level, at);
        gain.gain.setTargetAtTime(0, start + offset + length, 0.05);
        source.connect(gain).connect(output);
        source.start(at);
        source.stop(start + offset + length + 0.4);
        playing.push({ source, gain });
      });
      timers.push(setTimeout(onStep, (offset + 0.06) * 1000, tag));
      offset += length;
    }
    timers.push(setTimeout(onStep, (offset + 0.06) * 1000, null));
  }

  // ---- Chords that ring until the next one (used by Sing along) ----
  const RING = 6; // seconds, for piano and guitar. Strings never fade.
  const held = new Map();
  let preparing = 0;

  function heldBuffer(instrument, midi) {
    const key = `${instrument} ${midi}`;
    if (!held.has(key)) {
      const samples = Synth[instrument](midi, ctx.sampleRate, RING, true);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      held.set(key, buffer);
    }
    return held.get(key);
  }

  // Builds the notes a song needs, a little at a time, so the first tap is instant.
  // Forgets all other notes, to save memory.
  function prepare(instrument, notes) {
    const wanted = new Set(notes.map(midi => `${instrument} ${midi}`));
    for (const key of held.keys()) if (!wanted.has(key)) held.delete(key);
    const queue = [...new Set(notes)], turn = ++preparing;
    if (queue.length) create();
    (function next() {
      if (turn !== preparing || !queue.length) return;
      heldBuffer(instrument, queue.shift());
      setTimeout(next, 10);
    })();
  }

  function hold(instrument, notes) {
    setup();
    const buffers = notes.map(midi => heldBuffer(instrument, midi));
    stop();
    const start = ctx.currentTime + 0.02;
    const isStrings = instrument === 'strings';
    buffers.forEach((buffer, i) => {
      const at = start + (instrument === 'guitar' ? i * 0.02 : 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = isStrings;
      const swell = ctx.createGain(), gain = ctx.createGain();
      gain.gain.value = 1 / Math.sqrt(notes.length);
      if (isStrings) {
        swell.gain.setValueAtTime(0, at);
        swell.gain.linearRampToValueAtTime(1, at + 0.18);
      }
      source.connect(swell).connect(gain).connect(output);
      source.start(at);
      playing.push({ source, gain, fade: isStrings ? 0.1 : 0.05 });
    });
  }

  root.Player = { play, stop, hold, prepare };
})(this);
